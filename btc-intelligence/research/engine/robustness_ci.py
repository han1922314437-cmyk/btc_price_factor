#!/usr/bin/env python3
"""Q-03：置信区间与块长敏感性（事后稳健性分析，不改变任何判定）。

- 对已登记的六个假设（正向定义），在测试集窗口上：
  * 块自助法的 Calmar、CAGR、最大回撤、期末价值差（H − B1）的 95% 区间；
  * 块长 10 / 30 / 60 的敏感性。
- 本脚本不读取或修改 TEST_LOCK.json，不改写 E-003 的判定。
- 结果只用于描述稳健性；按协议，它不是新的测试集检验，不能用来重新判定假设。

用法：python3 research/engine/robustness_ci.py
"""
import datetime as dt
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from backtest import run_target  # noqa: E402
from data import ROOT, price_series  # noqa: E402
from run_baselines import COST, SPLITS, build_runs, git_rev  # noqa: E402
from run_hypotheses import REG_PATH, signal, window_equity, _calmar_arr  # noqa: E402

CAPITAL = 100_000
REPS = 2000
SEED = 20261215
BLOCKS = [10, 30, 60]
RES_DIR = os.path.join(ROOT, "research", "results")


def _metrics_arr(path):
    days = len(path) - 1
    cagr = path[-1] ** (365.25 / days) - 1.0 if days > 0 and path[-1] > 0 else float("nan")
    peak = np.maximum.accumulate(path)
    mdd = float((path / peak - 1.0).min())
    calmar = cagr / abs(mdd) if mdd < 0 else float("nan")
    return cagr, mdd, calmar, float(path[-1])


def boot(rh, rb, block, rng):
    n = len(rh)
    n_blocks = int(np.ceil(n / block))
    base = np.arange(block)
    out = {"calmar": [], "cagr": [], "mdd": [], "end": []}
    for _ in range(REPS):
        starts = rng.integers(0, max(n - block, 1), size=n_blocks)
        idx = np.minimum((starts[:, None] + base[None, :]).ravel()[:n], n - 1)
        ph = np.concatenate([[1.0], np.cumprod(1.0 + rh[idx])])
        pb = np.concatenate([[1.0], np.cumprod(1.0 + rb[idx])])
        ch = _metrics_arr(ph)
        cb = _metrics_arr(pb)
        out["calmar"].append(ch[2] - cb[2])
        out["cagr"].append(ch[0] - cb[0])
        out["mdd"].append(ch[1] - cb[1])
        out["end"].append(ch[3] - cb[3])
    res = {}
    for k, v in out.items():
        a = np.array(v)
        a = a[np.isfinite(a)]
        lo, hi = np.percentile(a, [2.5, 97.5]) if len(a) else (float("nan"), float("nan"))
        res[k] = {"ci95": [float(lo), float(hi)], "share_gt0": float((a > 0).mean()) if len(a) else None}
    return res


def main():
    with open(REG_PATH, encoding="utf-8") as f:
        reg = json.load(f)
    price = price_series()
    cal = price.index
    base = build_runs(price)[("B1_一次性买入", CAPITAL)]["equity"]
    s, e = SPLITS["测试集"]
    eb = window_equity(base, s, e)
    rb = eb.pct_change().fillna(0.0).values

    results = []
    for h in reg["hypotheses"]:
        pos, _ = signal(h["id"], price, cal)
        eq = run_target(price, pos, CAPITAL, cost_rate=COST)["equity"]
        eh = window_equity(eq, s, e)
        rh = eh.pct_change().fillna(0.0).values
        entry = {"id": h["id"], "blocks": {}}
        for b in BLOCKS:
            rng = np.random.default_rng(SEED)  # 每个块长使用相同种子，便于比较
            entry["blocks"][str(b)] = boot(rh, rb, b, rng)
        results.append(entry)

    stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    out = {
        "run_id": "robustness_ci_" + stamp,
        "purpose_zh": "Q-03 事后稳健性分析：块长与区间敏感性。不改变 E-003 判定，不作为新的测试集检验。",
        "code_version_git": git_rev(),
        "test_window": [s, e],
        "reps": REPS,
        "seed": SEED,
        "blocks": BLOCKS,
        "results": results,
    }
    os.makedirs(RES_DIR, exist_ok=True)
    path = os.path.join(RES_DIR, "robustness_ci_" + stamp + ".json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=2)
    print("written", path)
    for r in results:
        for b in BLOCKS:
            c = r["blocks"][str(b)]["calmar"]
            print(r["id"], "block", b, "calmar diff CI", [round(x, 3) for x in c["ci95"]], "P(>0)", round(c["share_gt0"], 3))


if __name__ == "__main__":
    main()
