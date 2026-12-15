#!/usr/bin/env python3
"""运行已预注册的假设（HYPOTHESIS_REGISTRY.json）。

流程（协议 §3、§6、§8）：
1. 读取注册表，计算其哈希；注册表哈希写入结果文件，确保运行的是登记时的定义。
2. 对每个假设：正向信号与反向（placebo）信号，在全样本连续回测（100,000 USD）。
3. 开发集、验证集结果可以多次查看；测试集只允许运行一次。
   测试集结果由 research/results/TEST_LOCK.json 锁定：若锁已存在，本脚本拒绝再次输出测试集结果。
4. 测试集上对 Calmar_H − Calmar_B1 做块自助法（块长 30，2000 次，种子固定）。
5. 按注册表中的通过规则判定：通过 / 证据不足 / 未通过。

用法：python3 research/engine/run_hypotheses.py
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
from run_baselines import COST, SEGMENTS, SPLITS, build_runs, git_rev, sha256_file  # noqa: E402

REG_PATH = os.path.join(ROOT, "research", "HYPOTHESIS_REGISTRY.json")
RES_DIR = os.path.join(ROOT, "research", "results")
LOCK_PATH = os.path.join(RES_DIR, "TEST_LOCK.json")
CAPITAL = 100_000
BOOT_REPS = 2000
BLOCK = 30
SEED = 20261215


def signal(hid, price, cal):
    """返回 (正向信号, 反向信号)，取值 1 / 0 / NaN，索引为 cal。"""
    def diff_sig(name, window, sign_pos):
        x = aligned_factor(name, cal)
        d = x - x.shift(window)
        pos = (d < 0) if sign_pos == "lt" else (d > 0)
        pos = pos.astype(float).where(d.notna())
        return pos

    if hid == "H01":
        f = diff_sig("real_yield_10y", 60, "lt")
    elif hid == "H02":
        f = diff_sig("usd_broad", 60, "lt")
    elif hid == "H03":
        x = aligned_factor("fed_net_liquidity", cal)
        d = x - x.shift(28)
        f = (d > 0).astype(float).where(d.notna())
    elif hid == "H04":
        x = aligned_factor("us_m2_yoy", cal)
        d = x - x.shift(90)
        f = (d > 0).astype(float).where(d.notna())
    elif hid == "H05":
        x = aligned_factor("stablecoin_growth", cal)
        f = (x > 0).astype(float).where(x.notna())
    elif hid == "H06":
        sma = price.rolling(200, min_periods=200).mean()
        f = (price > sma).astype(float).where(sma.notna())
    else:
        raise ValueError(hid)
    pos_sig = f
    neg_sig = 1.0 - f
    return pos_sig, neg_sig


def window_equity(eq, start, end):
    e = eq[(eq.index >= pd.Timestamp(start)) & (eq.index <= pd.Timestamp(end))]
    return e / e.iloc[0]


def calmar_from_equity(e):
    days = (e.index[-1] - e.index[0]).days
    if days <= 0:
        return float("nan")
    cagr = e.iloc[-1] ** (365.25 / days) - 1.0
    mdd = float((e / e.cummax() - 1.0).min())
    return cagr / abs(mdd) if mdd < 0 else float("nan")


def block_bootstrap_diff(eq_h, eq_b, start, end, rng):
    """对测试窗口内的日收益做块自助法，返回 Calmar 差值的分布（H − B1）。"""
    eh = window_equity(eq_h, start, end)
    eb = window_equity(eq_b, start, end)
    rh = eh.pct_change().fillna(0.0).values
    rb = eb.pct_change().fillna(0.0).values
    n = len(rh)
    n_blocks = int(np.ceil(n / BLOCK))
    diffs = []
    idx_base = np.arange(BLOCK)
    for _ in range(BOOT_REPS):
        starts = rng.integers(0, max(n - BLOCK, 1), size=n_blocks)
        idx = (starts[:, None] + idx_base[None, :]).ravel()[:n]
        idx = np.minimum(idx, n - 1)
        sh = np.concatenate([[1.0], np.cumprod(1.0 + rh[idx])])
        sb = np.concatenate([[1.0], np.cumprod(1.0 + rb[idx])])
        ch = _calmar_arr(sh)
        cb = _calmar_arr(sb)
        diffs.append(ch - cb)
    diffs = np.array(diffs)
    return diffs


def _calmar_arr(path):
    days = len(path) - 1
    if days <= 0 or path[-1] <= 0:
        return float("nan")
    cagr = path[-1] ** (365.25 / days) - 1.0
    peak = np.maximum.accumulate(path)
    mdd = float((path / peak - 1.0).min())
    return cagr / abs(mdd) if mdd < 0 else float("nan")


def registry_hash():
    return sha256_file(REG_PATH)


def main():
    with open(REG_PATH, encoding="utf-8") as f:
        reg = json.load(f)
    reg_hash = registry_hash()
    price = price_series()
    cal = price.index
    base = build_runs(price)[("B1_一次性买入", CAPITAL)]["equity"]

    test_start, test_end = SPLITS["测试集"]
    if os.path.exists(LOCK_PATH):
        with open(LOCK_PATH, encoding="utf-8") as f:
            lock = json.load(f)
        if lock.get("registry_sha256") == reg_hash:
            print("测试集已在本注册表版本上运行过（TEST_LOCK.json）。为防止反复调参，本次只输出开发集与验证集。")
            run_test = False
        else:
            print("注册表已变化，测试集锁不适用：请先为新假设建立新注册表版本。已停止。")
            raise SystemExit(3)
    else:
        run_test = True
    dev_only = "--dev-only" in sys.argv  # 调试用：不运行测试集，不写锁
    if dev_only:
        run_test = False

    rng = np.random.default_rng(SEED)
    out_hyp = []
    for h in reg["hypotheses"]:
        hid = h["id"]
        pos, neg = signal(hid, price, cal)
        r_pos = run_target(price, pos, CAPITAL, cost_rate=COST)["equity"]
        r_neg = run_target(price, neg, CAPITAL, cost_rate=COST)["equity"]
        entry = {"id": hid, "title_zh": h["title_zh"], "splits": {}, "placebo_splits": {}}
        for name, (s, e) in SPLITS.items():
            if name == "测试集" and not run_test:
                entry["splits"][name] = "已锁定（测试集本注册表版本已运行）"
                continue
            m_h = metrics(r_pos, s, e)
            m_b = metrics(base, s, e)
            m_p = metrics(r_neg, s, e)
            entry["splits"][name] = {
                "H": m_h, "B1": m_b,
                "calmar_diff_H_minus_B1": (m_h["calmar"] - m_b["calmar"]) if m_h and m_b else None,
            }
            entry["placebo_splits"][name] = {"calmar": m_p["calmar"] if m_p else None}
        if run_test:
            diffs = block_bootstrap_diff(r_pos, base, test_start, test_end, rng)
            diffs = diffs[np.isfinite(diffs)]
            lo, hi = np.percentile(diffs, [2.5, 97.5]) if len(diffs) else (float("nan"), float("nan"))
            entry["test_bootstrap_calmar_diff_95ci"] = [float(lo), float(hi)]
            t = entry["splits"]["测试集"]
            val = entry["splits"]["验证集"]
            pass_a = lo > 0
            pass_b = bool(val["calmar_diff_H_minus_B1"] is not None and val["calmar_diff_H_minus_B1"] > 0)
            if pass_a and pass_b:
                verdict = "通过（在本协议下）"
            elif (not pass_a) and (not pass_b):
                verdict = "未通过"
            else:
                verdict = "证据不足"
            entry["verdict"] = verdict
            entry["verdict_detail"] = {"test_ci_lower_gt_0": bool(pass_a), "validation_direction_positive": pass_b}
        out_hyp.append(entry)

    stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    out = {
        "run_id": "hypotheses_" + stamp,
        "protocol": "RESEARCH_PROTOCOL.md v1.0",
        "registry_sha256": reg_hash,
        "code_version_git": git_rev(),
        "test_set_run_in_this_file": bool(run_test),
        "trial_count_in_this_run": 2 * len(reg["hypotheses"]),
        "cost_rate_per_side": COST,
        "capital_usd": CAPITAL,
        "hypotheses": out_hyp,
    }
    os.makedirs(RES_DIR, exist_ok=True)
    path = os.path.join(RES_DIR, "hypotheses_" + stamp + ".json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=2)
    if run_test and not dev_only:
        with open(LOCK_PATH, "w", encoding="utf-8") as f:
            json.dump({"registry_sha256": reg_hash, "locked_at": stamp, "result_file": os.path.basename(path)},
                      f, ensure_ascii=False, indent=2)
    print("written", path)
    for e in out_hyp:
        v = e.get("verdict", "（测试集已锁定）")
        print(e["id"], v)


if __name__ == "__main__":
    main()
