#!/usr/bin/env python3
"""Q-04：账户规模与成交冲击（描述性，只针对基准 B1、B2、B3；按 LIQUIDITY_REGISTRY.json）。

额外成本率 = c × σ_d × sqrt(N / V)
- N：该笔成交额（USD）
- V：执行日之前 30 个交易日的日成交额中位数（USD），只用过去数据
- σ_d：执行日前一日的 30 日已实现波动率 / 100 / √365

输出：research/results/liquidity_<时间戳>.json
用法：python3 research/engine/run_liquidity.py
"""
import datetime as dt
import json
import os
import sys

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from backtest import metrics, run_schedule, run_target  # noqa: E402
from data import ROOT, load_series, price_series  # noqa: E402
from run_baselines import COST, SEGMENTS, first_trading_day_of_month, git_rev  # noqa: E402

CAPITALS = [100_000, 500_000, 1_000_000]
C_VALUES = [0.5, 1.0, 2.0]
PRIMARY = 1.0
VOL_CSV = os.path.join(ROOT, "research", "data", "coinbase_btcusd_daily.csv")
RES = os.path.join(ROOT, "research", "results")


def build_liquidity(price):
    vol = pd.read_csv(VOL_CSV, index_col=0, parse_dates=True)
    usd = (vol["btc_volume"] * vol["close"]).reindex(price.index)
    # 执行日之前 30 日中位数（严格只用过去）
    v_med = usd.rolling(30, min_periods=10).median().shift(1)
    rv = load_series("rv_30d").reindex(price.index).shift(1)  # 前一日已知
    sigma_d = rv / 100.0 / np.sqrt(365.0)
    return v_med, sigma_d


def make_cost_fn(c, v_med, sigma_d, acc):
    def fn(i, notional):
        v = v_med.iloc[i]
        s = sigma_d.iloc[i]
        if notional <= 0:
            return 0.0
        # A2：不再静默返回 0；输入缺失即报错，防止再次出现静默零冲击
        if not (np.isfinite(v) and np.isfinite(s) and v > 0):
            raise ValueError(f"liquidity input missing at index {i}: V={v}, sigma={s}")
        rate = c * s * np.sqrt(notional / v)
        acc["impact_usd"] += rate * notional
        acc["trades"] += 1
        acc["ratio"].append(notional / v)
        return rate
    return fn


def run_strategy(name, price, cap, cost_fn, fom):
    cal = price.index
    if name == "B1_一次性买入":
        return run_target(price, pd.Series(1.0, index=cal), cap, cost_rate=COST, extra_cost_fn=cost_fn)
    n = 36 if name == "B2_36月定投" else 12
    b = pd.Series(0.0, index=cal)
    for d in fom[:n]:
        b.loc[d] = cap / n
    return run_schedule(price, b, cap, cost_rate=COST, extra_cost_fn=cost_fn)


def main():
    price_all = price_series()
    v_med, sigma_d = build_liquidity(price_all)
    # 修正 A1：从第一个可计算 V 的日期开始，所有策略使用同一起点
    # 修正 A2：起点须同时满足 V 与 σ_d 均可计算（A1 只检查了 V，导致 σ_d 缺失时冲击被静默记为 0）
    start = max(v_med.first_valid_index(), sigma_d.first_valid_index())
    price = price_all[price_all.index >= start]
    v_med = v_med.loc[price.index]
    sigma_d = sigma_d.loc[price.index]
    fom_idx = first_trading_day_of_month(price.index)
    out = {}
    for c in [0.0] + C_VALUES:
        out[str(c)] = {}
        for name in ["B1_一次性买入", "B2_36月定投", "B3_12月分批"]:
            out[str(c)][name] = {}
            for cap in CAPITALS:
                acc = {"impact_usd": 0.0, "trades": 0, "ratio": []}
                fn = None if c == 0.0 else make_cost_fn(c, v_med, sigma_d, acc)
                res = run_strategy(name, price, cap, fn, fom_idx)
                eq = res["equity"]
                ratio = np.array(acc["ratio"]) if acc["ratio"] else np.array([])
                out[str(c)][name][str(cap)] = {
                    "full": metrics(eq),
                    "segments": {k: metrics(eq, *v) for k, v in SEGMENTS.items()},
                    "impact_total_usd": round(acc["impact_usd"], 2),
                    "impact_share_of_capital": round(acc["impact_usd"] / cap, 4),
                    "trades": res["trades"],
                    "participation_ratio_quantiles": (
                        {q: float(np.quantile(ratio, q)) for q in [0.5, 0.9, 0.99]} if ratio.size else None),
                }
    stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    doc = {
        "run_id": "liquidity_" + stamp,
        "registry": "research/LIQUIDITY_REGISTRY.json",
        "primary_c": PRIMARY,
        "code_version_git": git_rev(),
        "note_zh": "c=0 为无冲击基线（与 E-001 相同的基础成本）。描述性结果，不参与判定。起点依据 LIQUIDITY_REGISTRY 修正 A1、A2。",
        "start_date": str(price.index[0].date()),
        "results": out,
    }
    os.makedirs(RES, exist_ok=True)
    path = os.path.join(RES, "liquidity_" + stamp + ".json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(doc, f, ensure_ascii=False, indent=2)
    print("written", path)
    for cap in CAPITALS:
        for name in ["B1_一次性买入", "B2_36月定投"]:
            base = out["0.0"][name][str(cap)]["full"]
            p = out["1.0"][name][str(cap)]
            print(f"{name:12} {cap:>9,} 无冲击 CAGR {base['cagr']*100:6.2f}% Calmar {base['calmar']:.3f} | c=1 CAGR {p['full']['cagr']*100:6.2f}% Calmar {p['full']['calmar']:.3f} 冲击总额 {p['impact_total_usd']:,.0f}")


if __name__ == "__main__":
    main()
