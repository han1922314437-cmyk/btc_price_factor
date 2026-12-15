#!/usr/bin/env python3
"""Q-07：按周期段描述性统计（不做检验、不改变任何判定）。

对 B1 与六个已登记假设的正向定义，在四个周期段（协议 §3.4）内分别计算 CAGR、最大回撤、Calmar。
段内的权益从段起点开始重新按 100,000 USD 计（只用于比较段内表现，不作为可交易结果）。

用法：python3 research/engine/segment_report.py
"""
import datetime as dt
import json
import os
import sys

import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from backtest import metrics, run_target  # noqa: E402
from data import ROOT, price_series  # noqa: E402
from run_baselines import COST, SEGMENTS, build_runs, git_rev  # noqa: E402
from run_hypotheses import REG_PATH, signal  # noqa: E402

CAPITAL = 100_000
RES = os.path.join(ROOT, "research", "results")


def main():
    with open(REG_PATH, encoding="utf-8") as f:
        reg = json.load(f)
    price = price_series()
    cal = price.index
    series = {"B1_一次性买入": build_runs(price)[("B1_一次性买入", CAPITAL)]["equity"]}
    for h in reg["hypotheses"]:
        pos, _ = signal(h["id"], price, cal)
        series[h["id"] + "_正向"] = run_target(price, pos, CAPITAL, cost_rate=COST)["equity"]

    table = {}
    for name, eq in series.items():
        table[name] = {}
        for seg, (s, e) in SEGMENTS.items():
            sub = eq[(eq.index >= pd.Timestamp(s)) & (eq.index <= pd.Timestamp(e))]
            # 段内从段起点重新计：把段内权益归一化到 CAPITAL
            norm = sub / sub.iloc[0] * CAPITAL
            m = metrics(norm)
            table[name][seg] = None if m is None else {
                "start": m["start"], "end": m["end"], "cagr": m["cagr"],
                "max_drawdown": m["max_drawdown"], "calmar": m["calmar"],
            }

    stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    out = {
        "run_id": "segment_report_" + stamp,
        "purpose_zh": "Q-07 按周期段的描述性统计。段内从段起点重新计，不做检验，不改变判定。",
        "code_version_git": git_rev(),
        "segments": SEGMENTS,
        "table": table,
    }
    os.makedirs(RES, exist_ok=True)
    path = os.path.join(RES, "segment_report_" + stamp + ".json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=2)
    print("written", path)
    for name, segs in table.items():
        row = []
        for seg, m in segs.items():
            row.append(f"{seg[:4]} CAGR {m['cagr']*100:6.1f}% MDD {m['max_drawdown']*100:6.1f}%" if m else f"{seg[:4]} 无数据")
        print(f"{name:16}", " | ".join(row))


if __name__ == "__main__":
    main()
