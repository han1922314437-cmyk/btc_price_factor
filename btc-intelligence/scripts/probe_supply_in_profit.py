#!/usr/bin/env python3
"""只读探测：查找 BGeometrics 中“处于盈利状态的供应量占比”端点。

- 只请求 3 个候选路径，总请求数不超过 3 次（免费档每天 15 次、每小时 10 次）。
- 只打印 HTTP 状态、条数、日期范围、字段名与最新值；不写任何数据文件，不打印 key。
- 仅限本机运行。不要放进 GitHub Actions 或 Vercel。

用法（本机）：
  export BGEOMETRICS_TOKEN=你的免费Key   # 已设置则跳过
  python3 scripts/probe_supply_in_profit.py
"""
import json
import os
import urllib.error
import urllib.request

BASE = "https://bitcoin-data.com/v1/"
UA = {"User-Agent": "btc-intelligence-probe/1.0"}

# 候选路径（名称猜测，待确认）。上限 3 个，避免超出额度。
CANDIDATES = [
    "supply-in-profit-btc",
    "supply-in-profit",
    "supply-profit-percent",
]


def probe(path):
    token = os.environ.get("BGEOMETRICS_TOKEN", "").strip()
    if not token:
        print("未设置 BGEOMETRICS_TOKEN，已停止。请先在终端 export 你的免费 Key。")
        raise SystemExit(2)
    url = BASE + path + "?token=" + token  # key 只放在请求里，输出中不打印
    shown = BASE + path                    # 输出只显示不含 key 的地址
    try:
        req = urllib.request.Request(url, headers=UA)
        with urllib.request.urlopen(req, timeout=45) as r:
            status, body = r.status, r.read()
    except urllib.error.HTTPError as e:
        print(f"{path:28} HTTP {e.code}  {shown}（{e.reason}）")
        return
    except Exception as e:  # noqa: BLE001
        print(f"{path:28} 请求失败  {shown}（{e}）")
        return

    try:
        rows = json.loads(body)
    except ValueError:
        print(f"{path:28} HTTP {status} 但不是 JSON  {shown}")
        return
    if not isinstance(rows, list) or not rows:
        print(f"{path:28} HTTP {status} 但无数据  {shown}")
        return

    keys = sorted({k for r in rows if isinstance(r, dict) for k in r.keys()})
    value_keys = [k for k in keys if k not in ("d", "unixTs")]
    dated = [r for r in rows if isinstance(r, dict) and r.get("d")]
    dates = sorted(r["d"] for r in dated)
    print(f"{path:28} HTTP {status}  条数 {len(rows)}  "
          f"日期 {dates[0] if dates else '—'} 至 {dates[-1] if dates else '—'}")
    print(f"{'':28} 字段：{keys}")
    if value_keys and dated:
        f = value_keys[0]
        latest = max(dated, key=lambda r: r["d"])
        print(f"{'':28} 数值字段候选：{f}，最新 {latest['d']} = {latest.get(f)}")


def main():
    for path in CANDIDATES:
        probe(path)
    print("\n请把以上输出（不含 key）复制给我。")


if __name__ == "__main__":
    main()
