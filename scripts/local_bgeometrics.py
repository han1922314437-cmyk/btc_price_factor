#!/usr/bin/env python3
"""仅本机：抓取 BGeometrics 四个链上指标，写入 public/data/local/（不公开）。

- 输出目录已在 .gitignore 中，不会进入仓库、数据分支或 GitHub Pages。
- 在 GitHub Actions（GITHUB_ACTIONS 环境变量存在）中直接拒绝运行，防止误发布。
- 在授权确认前，这些数值只供本机研究查看。

用法（在本机）：python3 scripts/local_bgeometrics.py
"""
import json
import os
import sys
import datetime as dt

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from providers.bgeometrics import fetch_series  # noqa: E402
from providers.errors import ProviderError  # noqa: E402

PUBLIC = os.path.join(os.path.dirname(HERE), "public")
OUT = os.path.join(PUBLIC, "data", "local")
UNITS = {"mvrv": "ratio", "sopr": "ratio", "puell": "ratio", "sth_mvrv": "ratio"}
NOTICE = "仅本机私有数据：第三方原始数值，未获授权，禁止发布或提交到仓库。"


def write_atomic(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False)
    os.replace(tmp, path)


def main():
    if os.environ.get("GITHUB_ACTIONS"):
        print("拒绝运行：本脚本只允许在本机使用，不得在 GitHub Actions 中运行。", file=sys.stderr)
        return 2
    now = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    latest = {}
    for fid in UNITS:
        try:
            pts = fetch_series(fid)
        except ProviderError as e:
            print(f"  ! {fid}: {e}（跳过，保留旧的本机文件）")
            continue
        if not pts:
            print(f"  ! {fid}: 无有效数据")
            continue
        d, v = pts[-1]
        latest[fid] = {"value": round(v, 6), "observation_at": d, "fetched_at": now}
        write_atomic(os.path.join(OUT, "series", fid + ".json"),
                     {"id": fid, "unit": UNITS[fid], "private": True, "points": pts})
        print(f"  {fid:9} {v:.4f}  ({d}, {len(pts)} 条)")
    if latest:
        write_atomic(os.path.join(OUT, "bgeometrics.json"),
                     {"private": True, "notice": NOTICE, "fetched_at": now, "factors": latest})
    print(f"\n已写入本机私有目录：{OUT}（{len(latest)}/{len(UNITS)} 项）")
    return 0 if latest else 1


if __name__ == "__main__":
    sys.exit(main())
