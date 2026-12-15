#!/usr/bin/env python3
"""运行基准策略（RESEARCH_PROTOCOL.md §4）。

B0 现金持有；B1 无条件一次性买入；B2 36 个月定投；B3 前 12 个月分批买入。
账户规模：100,000 / 500,000 / 1,000,000 USD。
输出：research/results/baselines_<UTC时间戳>.json，包含数据快照哈希与代码版本。

用法：python3 research/engine/run_baselines.py
"""
import datetime as dt
import hashlib
import json
import os
import subprocess
import sys

import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from backtest import metrics, run_schedule, run_target  # noqa: E402
from data import ROOT, price_series  # noqa: E402

CAPITALS = [100_000, 500_000, 1_000_000]
COST = 0.001
SPLITS = {
    "开发集": ("2015-07-20", "2019-12-31"),
    "验证集": ("2020-01-01", "2022-12-31"),
    "测试集": ("2023-01-01", "2026-12-13"),
}
SEGMENTS = {
    "周期0_减半前": ("2015-07-20", "2016-07-08"),
    "周期1_2016减半后": ("2016-07-09", "2020-05-10"),
    "周期2_2020减半后": ("2020-05-11", "2024-04-19"),
    "周期3_2024减半后": ("2024-04-20", "2026-12-13"),
}


def git_rev():
    try:
        return subprocess.check_output(["git", "-C", ROOT, "rev-parse", "--short", "HEAD"],
                                       stderr=subprocess.DEVNULL).decode().strip()
    except Exception:  # noqa: BLE001
        return "unknown"


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        h.update(f.read())
    return h.hexdigest()


def first_trading_day_of_month(index):
    s = pd.Series(index, index=index)
    key = pd.Series(index.to_period("M"), index=index)
    return s[key != key.shift(1)].index


def build_runs(price):
    cal = price.index
    fom = first_trading_day_of_month(cal)
    runs = {}
    for cap in CAPITALS:
        # B0 现金持有
        runs[("B0_现金持有", cap)] = run_target(price, pd.Series(0.0, index=cal), cap, cost_rate=COST)
        # B1 无条件一次性买入（信号从第 1 日起为 100%，t+1 成交）
        runs[("B1_一次性买入", cap)] = run_target(price, pd.Series(1.0, index=cal), cap, cost_rate=COST)
        # B2 36 个月定投
        b2 = pd.Series(0.0, index=cal)
        for d in fom[:36]:
            b2.loc[d] = cap / 36
        runs[("B2_36月定投", cap)] = run_schedule(price, b2, cap, cost_rate=COST)
        # B3 前 12 个月分批买入
        b3 = pd.Series(0.0, index=cal)
        for d in fom[:12]:
            b3.loc[d] = cap / 12
        runs[("B3_12月分批", cap)] = run_schedule(price, b3, cap, cost_rate=COST)
    return runs


def summarize(res, cap):
    eq = res["equity"]
    out = {
        "full": metrics(eq),
        "trades": res["trades"],
        "cost_total_usd": round(res["cost_total"], 2),
        "avg_btc_fraction": float(res["btc_frac"].mean()),
        "splits": {k: metrics(eq, *v) for k, v in SPLITS.items()},
        "segments": {k: metrics(eq, *v) for k, v in SEGMENTS.items()},
    }
    return out


def main():
    price = price_series()
    price_path = os.path.join(ROOT, "public", "data", "series", "price.json")
    runs = build_runs(price)
    results = {}
    for (name, cap), res in runs.items():
        results.setdefault(name, {})[str(cap)] = summarize(res, cap)

    stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    out = {
        "run_id": "baselines_" + stamp,
        "protocol": "RESEARCH_PROTOCOL.md v1.0",
        "code_version_git": git_rev(),
        "data": {
            "file": "public/data/series/price.json",
            "sha256": sha256_file(price_path),
            "first_date": str(price.index[0].date()),
            "last_date": str(price.index[-1].date()),
            "n_days": int(len(price)),
        },
        "assumptions": {
            "execution": "t+1 收盘成交（定投/分批按计划日收盘成交）",
            "cost_rate_per_side": COST,
            "min_trade_band": 0.01,
            "leverage": "无",
            "interest_on_cash": "无",
        },
        "trial_count_in_this_run": len(runs),
        "results": results,
    }
    out_dir = os.path.join(ROOT, "research", "results")
    os.makedirs(out_dir, exist_ok=True)
    path = os.path.join(out_dir, "baselines_" + stamp + ".json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=2)
    print("written", path)
    for name in results:
        m = results[name]["100000"]["full"]
        print(f"{name:14} 100k 期末 {m['end_value_usd']:>14,.0f}  CAGR {m['cagr']*100:6.2f}%  MDD {m['max_drawdown']*100:7.2f}%")


if __name__ == "__main__":
    main()
