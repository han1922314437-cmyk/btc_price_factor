#!/usr/bin/env python3
"""Q-01 参数与窗口敏感性（开发/验证版本）。依据 research/SENSITIVITY_REGISTRY.json（运行前登记）。

- 只在开发集与验证集上计算指标；测试集不被读取、不被报告。
- 对每个假设的每个窗口，计算正向与反向（placebo）定义在开发集、验证集上的 Calmar 与 CAGR、MDD。
- 按登记规则：在开发集上选 Calmar 最大的窗口，并报告其验证集相对 B1 的 Calmar 差值（方向）。
- 结果只写入 research/results/sensitivity_<时间戳>.json，不改变 HYPOTHESIS_REGISTRY 或 TEST_LOCK。

用法：python3 research/engine/run_sensitivity.py
"""
import datetime as dt
import json
import os
import sys

import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from backtest import metrics, run_target  # noqa: E402
from data import ROOT, aligned_factor, price_series  # noqa: E402
from run_baselines import COST, SPLITS, build_runs, git_rev, sha256_file  # noqa: E402

REG_PATH = os.path.join(ROOT, "research", "SENSITIVITY_REGISTRY.json")
RES_DIR = os.path.join(ROOT, "research", "results")
CAPITAL = 100_000
ALLOWED = ["开发集", "验证集"]  # 测试集不在此列


def signals(hid, w, price, cal):
    """返回 (正向, 反向) 信号，取值 1/0，缺失为 NaN。"""
    if hid in ("H01", "H02"):
        name = "real_yield_10y" if hid == "H01" else "usd_broad"
        x = aligned_factor(name, cal)
        d = x - x.shift(w)
        f = (d < 0).astype(float).where(d.notna())
    elif hid == "H03":
        x = aligned_factor("fed_net_liquidity", cal)
        d = x - x.shift(w)
        f = (d > 0).astype(float).where(d.notna())
    elif hid == "H04":
        x = aligned_factor("us_m2_yoy", cal)
        d = x - x.shift(w)
        f = (d > 0).astype(float).where(d.notna())
    elif hid == "H06":
        sma = price.rolling(w, min_periods=w).mean()
        f = (price > sma).astype(float).where(sma.notna())
    else:
        raise ValueError(hid)
    return f, 1.0 - f


def sample_metrics(eq, name):
    s, e = SPLITS[name]
    m = metrics(eq, s, e)
    if not m:
        return None
    return {"cagr": m["cagr"], "max_drawdown": m["max_drawdown"], "calmar": m["calmar"]}


def main():
    with open(REG_PATH, encoding="utf-8") as f:
        reg = json.load(f)
    reg_hash = sha256_file(REG_PATH)
    price = price_series()
    cal = price.index
    base = build_runs(price)[("B1_一次性买入", CAPITAL)]["equity"]
    b1 = {n: sample_metrics(base, n) for n in ALLOWED}

    out = {"hypotheses": {}}
    for hid, spec in reg["grid"].items():
        rows = []
        for w in spec["windows_days"]:
            pos, neg = signals(hid, w, price, cal)
            eq_pos = run_target(price, pos, CAPITAL, cost_rate=COST)["equity"]
            eq_neg = run_target(price, neg, CAPITAL, cost_rate=COST)["equity"]
            row = {"window_days": w, "is_default": w == spec["default_window"]}
            for n in ALLOWED:
                row[f"H_{n}"] = sample_metrics(eq_pos, n)
                row[f"placebo_{n}"] = sample_metrics(eq_neg, n)
                h = row[f"H_{n}"]
                row[f"calmar_diff_vs_B1_{n}"] = (h["calmar"] - b1[n]["calmar"]) if h else None
            rows.append(row)
        dev_sorted = sorted(rows, key=lambda r: (r["H_开发集"] or {}).get("calmar", float("-inf")), reverse=True)
        selected = dev_sorted[0]
        out["hypotheses"][hid] = {
            "factor": spec["factor"],
            "default_window": spec["default_window"],
            "grid": rows,
            "dev_selected_window": selected["window_days"],
            "dev_selected_validation_calmar_diff_vs_B1": selected["calmar_diff_vs_B1_验证集"],
            "dev_selected_validation_direction_positive": bool(
                selected["calmar_diff_vs_B1_验证集"] is not None and selected["calmar_diff_vs_B1_验证集"] > 0),
        }

    stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    doc = {
        "run_id": "sensitivity_" + stamp,
        "registry": "research/SENSITIVITY_REGISTRY.json",
        "registry_sha256": reg_hash,
        "code_version_git": git_rev(),
        "samples_reported": ALLOWED,
        "test_set_reported": False,
        "b1_reference": b1,
        "verdict_zh": "描述性，不产生通过/未通过/证据不足判定。",
        "results": out,
    }
    os.makedirs(RES_DIR, exist_ok=True)
    path = os.path.join(RES_DIR, "sensitivity_" + stamp + ".json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(doc, f, ensure_ascii=False, indent=2)
    print("written", path)
    print("B1 dev/val calmar:", {k: round(v["calmar"], 3) for k, v in b1.items()})
    for hid, h in out["hypotheses"].items():
        print(hid, "dev-selected window", h["dev_selected_window"], "val diff", None if h["dev_selected_validation_calmar_diff_vs_B1"] is None else round(h["dev_selected_validation_calmar_diff_vs_B1"], 3))


if __name__ == "__main__":
    main()
