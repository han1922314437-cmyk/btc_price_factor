#!/usr/bin/env python3
"""R1–R4 稳健性（开发集与验证集，描述性）。依据 research/ROBUSTNESS_R_REGISTRY.json（运行前登记）。

- 只使用开发集与验证集；测试集不读取、不输出。
- 规则函数来自 run_drawdown_strategies.py，块自助法来自 run_hypotheses.py，不另写实现。
- 输出 research/results/robustness_R_<时间戳>.json。

用法：python3 research/engine/run_robustness_R.py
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
from run_baselines import SPLITS, git_rev, sha256_file  # noqa: E402
import run_drawdown_strategies as rd  # noqa: E402
import run_hypotheses as rh  # noqa: E402

REG = os.path.join(ROOT, "research", "ROBUSTNESS_R_REGISTRY.json")
RES = os.path.join(ROOT, "research", "results")
CAP = 100_000
SAMPLES = {"开发集": SPLITS["开发集"], "验证集": SPLITS["验证集"]}
GRID = [0.30, 0.35, 0.40, 0.45, 0.50, 0.55, 0.60, 0.65, 0.70, 0.75, 0.80, 0.85, 0.90, 0.95]
COSTS = [0.001, 0.002, 0.003]
BANDS = [0.0, 0.01, 0.03]


def run_all(price, dd, D, cost, band):
    """返回 {策略: 权益序列} 与 B1 权益序列（同一成本与交易带）。"""
    out = {
        "R1": run_target(price, rd.target_R1(price, D, dd), CAP, cost_rate=cost, min_trade_band=band)["equity"],
        "R3": run_target(price, rd.target_R3(price, D, dd), CAP, cost_rate=cost, min_trade_band=band)["equity"],
        "R4": run_target(price, rd.target_R4(price, D, dd), CAP, cost_rate=cost, min_trade_band=band)["equity"],
        "R2": run_schedule(price, rd.buys_R2(price, D, dd, CAP), CAP, cost_rate=cost)["equity"],
    }
    ones = pd.Series(1.0, index=price.index)
    b1 = run_target(price, ones, CAP, cost_rate=cost, min_trade_band=band)["equity"]
    return out, b1


def calmar_diff(eq_s, eq_b, sname):
    s, e = SAMPLES[sname]
    a = metrics(eq_s, s, e)
    b = metrics(eq_b, s, e)
    return a["calmar"] - b["calmar"], a["calmar"], b["calmar"]


def main():
    with open(REG, encoding="utf-8") as f:
        reg = json.load(f)
    reg_hash = sha256_file(REG)
    price = price_series()
    dd = rd.drawdown(price)
    out = {"analysis_A": {}, "analysis_B": {}, "analysis_C": {}}

    # A：基准设定（成本 0.10%，交易带 1%）下的块自助法区间
    rng = np.random.default_rng(20261215)
    for D in GRID:
        key = f"{D:.2f}"
        eqs, b1 = run_all(price, dd, D, 0.001, 0.01)
        out["analysis_A"][key] = {}
        for sid, eq in eqs.items():
            out["analysis_A"][key][sid] = {}
            for sname, (s, e) in SAMPLES.items():
                diff, c_s, c_b = calmar_diff(eq, b1, sname)
                diffs = rh.block_bootstrap_diff(eq, b1, s, e, rng)
                diffs = diffs[np.isfinite(diffs)]
                lo, hi = np.percentile(diffs, [2.5, 97.5]) if len(diffs) else (np.nan, np.nan)
                out["analysis_A"][key][sid][sname] = {
                    "calmar_strategy": c_s, "calmar_B1": c_b, "calmar_diff": diff,
                    "bootstrap_ci95": [float(lo), float(hi)],
                    "p_diff_gt_0": float((diffs > 0).mean()) if len(diffs) else None,
                }

    # B：交易成本敏感性（交易带 1%）
    for cost in COSTS:
        ck = f"{cost * 100:.2f}%"
        out["analysis_B"][ck] = {}
        for D in GRID:
            key = f"{D:.2f}"
            eqs, b1 = run_all(price, dd, D, cost, 0.01)
            out["analysis_B"][ck][key] = {
                sid: {sname: calmar_diff(eq, b1, sname)[0] for sname in SAMPLES} for sid, eq in eqs.items()
            }

    # C：交易带敏感性（成本 0.10%）
    for band in BANDS:
        bk = f"{band * 100:.1f}%"
        out["analysis_C"][bk] = {}
        for D in GRID:
            key = f"{D:.2f}"
            eqs, b1 = run_all(price, dd, D, 0.001, band)
            out["analysis_C"][bk][key] = {
                sid: {sname: calmar_diff(eq, b1, sname)[0] for sname in SAMPLES} for sid, eq in eqs.items()
            }

    stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    doc = {
        "run_id": "robustness_R_" + stamp,
        "registry": "research/ROBUSTNESS_R_REGISTRY.json",
        "registry_sha256": reg_hash,
        "code_version_git": git_rev(),
        "samples_reported": list(SAMPLES.keys()),
        "test_set_reported": False,
        "note_zh": "描述性结果，不是独立检验；不产生通过或未通过判定。",
        "results": out,
    }
    os.makedirs(RES, exist_ok=True)
    path = os.path.join(RES, "robustness_R_" + stamp + ".json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(doc, f, ensure_ascii=False, indent=2)
    print("written", path)


if __name__ == "__main__":
    main()
