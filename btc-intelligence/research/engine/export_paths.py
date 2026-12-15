#!/usr/bin/env python3
"""导出真实回测的每日路径（账户净值、BTC 仓位、回撤），供页面联动图使用。

- 直接复用 run_drawdown_strategies.py 中的规则函数与 run_baselines.py 的基准，保证与结果文件完全一致。
- 时间范围：开发集起点至验证集终点（2015-07-20 至 2022-12-31）。测试集不导出。
- 每个 D 输出一个文件：public/data/paths/d{NN}.json，包含 R1–R4（当前 D）与 B1、B2。
- 导出后会用 metrics() 重新计算开发/验证的 CAGR 与 MDD，并与 drawdown_strategies_*.json 逐项核对；不一致则报错退出。

用法：python3 research/engine/export_paths.py
"""
import glob
import json
import math
import os
import sys

import numpy as np
import pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from backtest import metrics, run_schedule, run_target  # noqa: E402
from data import ROOT, price_series  # noqa: E402
from run_baselines import COST, SPLITS, build_runs, sha256_file  # noqa: E402
import run_drawdown_strategies as rd  # noqa: E402

RES = os.path.join(ROOT, "research", "results")
OUT = os.path.join(ROOT, "public", "data", "paths")
START, END = SPLITS["开发集"][0], SPLITS["验证集"][1]
CAP = 100_000
TOL = 1e-9


def latest_results():
    files = sorted(glob.glob(os.path.join(RES, "drawdown_strategies_*.json")))
    with open(files[-1], encoding="utf-8") as f:
        return json.load(f), os.path.basename(files[-1])


def r(x, nd):
    return None if x is None or (isinstance(x, float) and math.isnan(x)) else round(float(x), nd)


def main():
    res, res_name = latest_results()
    with open(os.path.join(ROOT, "research", "DRAWDOWN_STRATEGY_REGISTRY.json"), encoding="utf-8") as f:
        reg = json.load(f)
    price = price_series()
    dd = rd.drawdown(price)
    base = build_runs(price)
    b1 = base[("B1_一次性买入", CAP)]
    b2 = base[("B2_36月定投", CAP)]

    os.makedirs(OUT, exist_ok=True)
    window = (pd.Timestamp(START), pd.Timestamp(END))
    dates = price.index[(price.index >= window[0]) & (price.index <= window[1])]
    dates_str = [d.strftime("%Y-%m-%d") for d in dates]
    sl = lambda s: s.loc[dates]  # noqa: E731

    summary = {"generated_from": res_name, "registry_sha256": sha256_file(os.path.join(ROOT, "research", "DRAWDOWN_STRATEGY_REGISTRY.json")),
               "window": [START, END], "run_type": "真实回测导出（未重新定义规则）", "files": {}}
    mismatches = []

    def pack(name, eq, frac):
        eq_s, fr_s = sl(eq), sl(frac)
        dd_s = 1.0 - eq_s / eq_s.cummax()  # 账户回撤（正数，按账户净值计算）
        return {
            "eq": [r(v / CAP, 5) for v in eq_s.values],
            "frac": [r(v, 4) for v in fr_s.values],
            "dd": [r(v, 4) for v in dd_s.values],
        }

    for D in reg["user_input"]["grid_for_page"]:
        key = f"{D:.2f}"
        tR1 = rd.target_R1(price, D, dd)
        tR3 = rd.target_R3(price, D, dd)
        tR4 = rd.target_R4(price, D, dd)
        runs = {
            "R1": run_target(price, tR1, CAP, cost_rate=COST),
            "R2": run_schedule(price, rd.buys_R2(price, D, dd, CAP), CAP, cost_rate=COST),
            "R3": run_target(price, tR3, CAP, cost_rate=COST),
            "R4": run_target(price, tR4, CAP, cost_rate=COST),
        }
        series = {sid: pack(sid, v["equity"], v["btc_frac"]) for sid, v in runs.items()}
        series["B1"] = pack("B1", b1["equity"], b1["btc_frac"])
        series["B2"] = pack("B2", b2["equity"], b2["btc_frac"])

        # 核对：导出路径重新算出的 CAGR / MDD 必须与结果文件一致
        ref = res["results"]["grid"][key]
        for sid in ["R1", "R2", "R3", "R4"]:
            for sname, (s, e) in [("开发集", SPLITS["开发集"]), ("验证集", SPLITS["验证集"])]:
                m = metrics(runs[sid]["equity"], s, e)
                want = ref[sid][sname]
                if abs(m["cagr"] - want["cagr"]) > TOL or abs(m["max_drawdown"] - want["max_drawdown"]) > TOL:
                    mismatches.append((key, sid, sname))
        out = {"D": D, "dates": dates_str, "series": series, "source": res_name}
        path = os.path.join(OUT, f"d{int(round(D * 100)):02d}.json")
        with open(path, "w", encoding="utf-8") as f:
            json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
        summary["files"][os.path.basename(path)] = os.path.getsize(path)

    if mismatches:
        raise SystemExit("导出路径与结果文件不一致：" + str(mismatches[:5]))
    with open(os.path.join(OUT, "index.json"), "w", encoding="utf-8") as f:
        json.dump(summary, f, ensure_ascii=False, indent=2)
    print("exported", len(summary["files"]), "files; verified against", res_name)


if __name__ == "__main__":
    main()
