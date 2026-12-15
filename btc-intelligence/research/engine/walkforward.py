#!/usr/bin/env python3
"""Q-02 滚动前推（按 research/WALKFORWARD_REGISTRY.json 运行，只运行一次）。

每年 1 月 1 日，仅用截至当日的历史选择窗口（最大化全样本 Calmar），把选定窗口用于当年。
样本外区间 2018-01-01 至 2026-12-13。与 E-003 测试集重叠，结果仅作描述性检验。
同一注册表版本只运行一次：结果锁定在 research/results/WALKFORWARD_LOCK.json。

用法：python3 research/engine/walkforward.py
"""
import datetime as dt
import hashlib
import json
import os
import sys

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from backtest import metrics, run_target  # noqa: E402
from data import ROOT, aligned_factor, price_series  # noqa: E402
from run_baselines import COST, git_rev, sha256_file  # noqa: E402

REG = os.path.join(ROOT, "research", "WALKFORWARD_REGISTRY.json")
RES = os.path.join(ROOT, "research", "results")
LOCK = os.path.join(RES, "WALKFORWARD_LOCK.json")
CAPITAL = 100_000
OOS_START = pd.Timestamp("2018-01-01")
OOS_END = pd.Timestamp("2026-12-13")
REPS = 2000
BLOCK = 30
SEED = 20261215

FACTOR_OF = {
    "H01": ("real_yield_10y", "H01_real_yield", "lt"),
    "H02": ("usd_broad", "H02_usd_broad", "lt"),
    "H03": ("fed_net_liquidity", "H03_fed_net_liquidity", "gt"),
    "H04": ("us_m2_yoy", "H04_us_m2_yoy", "gt"),
    "H05": ("stablecoin_growth", "H05_stablecoin_growth", "level_gt0"),
    "H06": (None, "H06_price_vs_sma", "price_gt_sma"),
}


def signal_w(hid, w, price, cal):
    name, _, mode = FACTOR_OF[hid]
    if mode == "price_gt_sma":
        sma = price.rolling(w, min_periods=w).mean()
        return (price > sma).astype(float).where(sma.notna())
    x = aligned_factor(name, cal)
    if mode == "level_gt0":
        return (x > 0).astype(float).where(x.notna())
    d = x - x.shift(w)
    if mode == "lt":
        return (d < 0).astype(float).where(d.notna())
    return (d > 0).astype(float).where(d.notna())


def calmar(eq):
    if len(eq) < 2:
        return float("nan")
    days = (eq.index[-1] - eq.index[0]).days
    cagr = (eq.iloc[-1] / eq.iloc[0]) ** (365.25 / days) - 1.0
    mdd = float((eq / eq.cummax() - 1.0).min())
    return cagr / abs(mdd) if mdd < 0 else float("nan")


def arr_calmar(path):
    days = len(path) - 1
    cagr = path[-1] ** (365.25 / days) - 1.0 if days > 0 and path[-1] > 0 else float("nan")
    mdd = float((path / np.maximum.accumulate(path) - 1.0).min())
    return cagr / abs(mdd) if mdd < 0 else float("nan")


def boot_ci(rh, rb):
    rng = np.random.default_rng(SEED)
    n = len(rh)
    nb = int(np.ceil(n / BLOCK))
    base = np.arange(BLOCK)
    diffs = []
    for _ in range(REPS):
        st = rng.integers(0, max(n - BLOCK, 1), size=nb)
        idx = np.minimum((st[:, None] + base[None, :]).ravel()[:n], n - 1)
        ph = np.concatenate([[1.0], np.cumprod(1.0 + rh[idx])])
        pb = np.concatenate([[1.0], np.cumprod(1.0 + rb[idx])])
        diffs.append(arr_calmar(ph) - arr_calmar(pb))
    a = np.array(diffs)
    a = a[np.isfinite(a)]
    return float(np.percentile(a, 2.5)), float(np.percentile(a, 97.5))


def main():
    reg_hash = sha256_file(REG)
    if os.path.exists(LOCK):
        with open(LOCK, encoding="utf-8") as f:
            lock = json.load(f)
        if lock.get("registry_sha256") == reg_hash:
            print("滚动前推已在本注册表版本上运行过（WALKFORWARD_LOCK.json）。已停止。")
            raise SystemExit(0)
        print("注册表已变化，锁不适用。已停止。")
        raise SystemExit(3)

    with open(REG, encoding="utf-8") as f:
        reg = json.load(f)
    grids = reg["rules"]["window_grid_days"]
    price = price_series()
    cal = price.index
    oos_mask = (cal >= OOS_START) & (cal <= OOS_END)

    picks = {}
    oos_target = {}
    for hid, key in [(h, FACTOR_OF[h][1]) for h in FACTOR_OF]:
        grid = grids[key]
        sig_all = {w: signal_w(hid, w, price, cal) for w in grid}
        choices = {}
        for year in range(2018, 2027):
            train_end = pd.Timestamp(f"{year - 1}-12-31")
            scores = {}
            for w in sorted(grid):
                eq = run_target(price, sig_all[w], CAPITAL, cost_rate=COST)["equity"]
                scores[w] = calmar(eq[eq.index <= train_end])
            best = max(sorted(grid), key=lambda w: (scores[w] if np.isfinite(scores[w]) else -np.inf, -w))
            choices[year] = {"window": best, "train_calmar": {str(k): (None if not np.isfinite(v) else v) for k, v in scores.items()}}
        picks[hid] = choices
        # 样本外目标仓位：每年使用当年选定窗口的信号（只用过去数据）
        tgt = pd.Series(np.nan, index=cal)
        for year, c in choices.items():
            yr = (cal.year == year)
            tgt[yr] = sig_all[c["window"]][yr] if c["window"] in sig_all else signal_w(hid, c["window"], price, cal)[yr]
        oos_target[hid] = tgt

    p_oos = price[oos_mask]
    b1 = run_target(p_oos, pd.Series(1.0, index=p_oos.index), CAPITAL, cost_rate=COST)["equity"]
    b1_c = calmar(b1)
    rb = b1.pct_change().fillna(0.0).values
    results = {}
    for hid in FACTOR_OF:
        tgt = oos_target[hid][oos_mask]
        eq = run_target(p_oos, tgt, CAPITAL, cost_rate=COST)["equity"]
        rh = eq.pct_change().fillna(0.0).values
        lo, hi = boot_ci(rh, rb)
        m = metrics(eq)
        results[hid] = {
            "oos_calmar_wf": calmar(eq),
            "oos_calmar_b1": b1_c,
            "calmar_diff": calmar(eq) - b1_c,
            "block30_ci95_calmar_diff": [lo, hi],
            "oos_metrics_wf": m,
            "window_choices": {str(y): c["window"] for y, c in picks[hid].items()},
            "verdict": "描述性：CI 下界 > 0" if lo > 0 else "描述性：CI 跨零或为负",
        }

    stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    out = {
        "run_id": "walkforward_" + stamp,
        "registry_sha256": reg_hash,
        "code_version_git": git_rev(),
        "contamination_note_zh": reg["contamination_declaration_zh"],
        "oos_period": ["2018-01-01", "2026-12-13"],
        "trial_count": sum(len(grids[FACTOR_OF[h][1]]) for h in FACTOR_OF) * 9 + 2 * len(FACTOR_OF),
        "picks_detail": picks,
        "results": results,
    }
    os.makedirs(RES, exist_ok=True)
    path = os.path.join(RES, "walkforward_" + stamp + ".json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=2)
    with open(LOCK, "w", encoding="utf-8") as f:
        json.dump({"registry_sha256": reg_hash, "locked_at": stamp, "result_file": os.path.basename(path)},
                  f, ensure_ascii=False, indent=2)
    print("written", path)
    print(f"B1 OOS Calmar {b1_c:.3f}")
    for hid, r in results.items():
        print(hid, "WF Calmar", round(r["oos_calmar_wf"], 3), "diff", round(r["calmar_diff"], 3),
              "CI", [round(x, 3) for x in r["block30_ci95_calmar_diff"]], "windows", list(r["window_choices"].values()))


if __name__ == "__main__":
    main()
