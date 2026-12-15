#!/usr/bin/env python3
"""用户自定义最大回撤 D 下的固定规则策略（依据 research/DRAWDOWN_STRATEGY_REGISTRY.json，运行前登记）。

- 只在开发集与验证集上报告指标；测试集不在结果中出现。
- 输出 research/results/drawdown_strategies_<时间戳>.json，供交互页面读取。
- 规则固定；D 只是网格上的取值。

用法：python3 research/engine/run_drawdown_strategies.py
"""
import datetime as dt
import json
import os
import sys

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from backtest import metrics, run_schedule, run_target  # noqa: E402
from data import ROOT, price_series  # noqa: E402
from run_baselines import COST, SPLITS, build_runs, first_trading_day_of_month, git_rev, sha256_file  # noqa: E402

REG_PATH = os.path.join(ROOT, "research", "DRAWDOWN_STRATEGY_REGISTRY.json")
RES_DIR = os.path.join(ROOT, "research", "results")
CAPITALS = [100_000, 500_000, 1_000_000]
REPORT = ["开发集", "验证集"]  # 测试集不报告


def drawdown(price):
    peak = price.cummax()
    return 1.0 - price / peak  # 仅使用 t 日及之前的数据


def target_R1(price, D, dd):
    return (1.0 - dd / D).clip(lower=0.0, upper=1.0)


def target_R3(price, D, dd):
    sma = price.rolling(200, min_periods=200).mean()
    t = ((price > sma) & (dd < D)).astype(float)
    return t.where(sma.notna())


def target_R4(price, D, dd):
    state = 1.0
    out = np.empty(len(price))
    for i, d in enumerate(dd.values):
        if d >= D:
            state = 0.0
        elif state == 0.0 and d <= D / 2.0:
            state = 1.0
        out[i] = state
    return pd.Series(out, index=price.index)


def buys_R2(price, D, dd, capital):
    fom = first_trading_day_of_month(price.index)[:36]
    dd_prev = dd.shift(1)  # 用前一日回撤决定当月是否投入（t 日决定，t+1 日成交的一致性）
    b = pd.Series(0.0, index=price.index)
    for d in fom:
        ok = dd_prev.loc[d]
        if pd.notna(ok) and ok <= D:
            b.loc[d] = capital / 36.0
    return b


def sample_metrics(eq, name):
    s, e = SPLITS[name]
    m = metrics(eq, s, e)
    if not m:
        return None
    return {"cagr": m["cagr"], "max_drawdown": m["max_drawdown"], "calmar": m["calmar"],
            "end_value_usd_100k": None}


def main():
    with open(REG_PATH, encoding="utf-8") as f:
        reg = json.load(f)
    reg_hash = sha256_file(REG_PATH)
    price = price_series()
    dd = drawdown(price)
    grid = reg["user_input"]["grid_for_page"]
    base_runs = build_runs(price)
    benchmarks = {
        "B1_一次性买入": base_runs[("B1_一次性买入", 100_000)]["equity"],
        "B2_36月定投": base_runs[("B2_36月定投", 100_000)]["equity"],
    }
    out = {"benchmarks": {}, "grid": {}}
    for bname, eq in benchmarks.items():
        out["benchmarks"][bname] = {n: sample_metrics(eq, n) for n in REPORT}

    for D in grid:
        key = f"{D:.2f}"
        out["grid"][key] = {}
        tR1 = target_R1(price, D, dd)
        tR3 = target_R3(price, D, dd)
        tR4 = target_R4(price, D, dd)
        runs = {
            "R1": run_target(price, tR1, 100_000, cost_rate=COST)["equity"],
            "R3": run_target(price, tR3, 100_000, cost_rate=COST)["equity"],
            "R4": run_target(price, tR4, 100_000, cost_rate=COST)["equity"],
            "R2": run_schedule(price, buys_R2(price, D, dd, 100_000), 100_000, cost_rate=COST)["equity"],
        }
        for sid, eq in runs.items():
            row = {}
            for n in REPORT:
                m = sample_metrics(eq, n)
                if m:
                    # 资金线性放大：金额 = 100k 结果 × 资金 / 100k（模型无规模冲击）
                    s, e = SPLITS[n]
                    seg = eq[(eq.index >= pd.Timestamp(s)) & (eq.index <= pd.Timestamp(e))]
                    ratio = seg.iloc[-1] / seg.iloc[0]
                    m["end_value_multiplier_in_sample"] = float(ratio)
                    m.pop("end_value_usd_100k", None)
                row[n] = m
            row["mdd_within_D_in_dev_and_val"] = bool(all(
                row[n] is not None and abs(row[n]["max_drawdown"]) <= D + 1e-9 for n in REPORT))
            out["grid"][key][sid] = row

    stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    doc = {
        "run_id": "drawdown_strategies_" + stamp,
        "registry": "research/DRAWDOWN_STRATEGY_REGISTRY.json",
        "registry_sha256": reg_hash,
        "code_version_git": git_rev(),
        "samples_reported": REPORT,
        "test_set_reported": False,
        "capitals_usd": CAPITALS,
        "note_zh": "历史回测描述，不是投资建议；收益率与回撤不随资金规模变化，金额 = 初始资金 × 区间倍数。",
        "results": out,
    }
    os.makedirs(RES_DIR, exist_ok=True)
    path = os.path.join(RES_DIR, "drawdown_strategies_" + stamp + ".json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(doc, f, ensure_ascii=False, indent=2)
    print("written", path)


if __name__ == "__main__":
    main()
