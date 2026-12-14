#!/usr/bin/env python3
"""只读探测：确认 BGeometrics（bitcoin-data.com）端点的 HTTP 状态、样本条数、
起止日期、返回字段名与最新值。不写任何数据文件。

Key 从环境变量 BGEOMETRICS_TOKEN 读取（不要写进代码或粘贴到聊天里）。
用法（本机）：
  export BGEOMETRICS_TOKEN=你的免费Key
  python3 scripts/probe_bgeometrics.py
"""
import json
import os
import urllib.error
import urllib.request

BASE = "https://bitcoin-data.com/v1/"
UA = {"User-Agent": "btc-intelligence-probe/1.0"}

# 名称 -> (端点路径, 预期字段名或 None 表示先打印字段再判断)
ENDPOINTS = {
    "mvrv": ("mvrv", "mvrv"),
    "sopr": ("sopr", "sopr"),
    "puell": ("puell-multiple", "puellMultiple"),
    "sth_mvrv": ("sth-mvrv", "sthMvrv"),
    "lth_supply": ("long-term-hodler-supply-btc", None),
    "lth_net_30d": ("lth-net-position-change-30d-btc", None),
    "hashrate": ("hashrate", None),
}


def probe(name, path, field):
    url = BASE + path
    token = os.environ.get("BGEOMETRICS_TOKEN", "").strip()
    if token:  # 文档支持 URL 参数 ?token=（本机使用，不写入输出）
        url += "?token=" + token
    headers = dict(UA)
    try:
        req = urllib.request.Request(url, headers=headers)
        with urllib.request.urlopen(req, timeout=45) as r:
            status, body = r.status, r.read()
    except urllib.error.HTTPError as e:
        print(f"{name:12} HTTP {e.code}  {BASE + path}  （{e.reason}）")
        return
    except Exception as e:  # noqa: BLE001
        print(f"{name:12} 请求失败  {BASE + path}  （{e}）")
        return
    try:
        rows = json.loads(body)
    except ValueError:
        print(f"{name:12} HTTP {status} 但不是 JSON  {url}")
        return
    if not isinstance(rows, list) or not rows:
        print(f"{name:12} HTTP {status} 但无数据  {url}")
        return
    keys = sorted({k for r in rows if isinstance(r, dict) for k in r.keys()})
    value_keys = [k for k in keys if k not in ("d", "unixTs")]
    field = field or (value_keys[0] if value_keys else None)
    rows = [r for r in rows if isinstance(r, dict) and r.get(field) is not None]
    if not rows:
        print(f"{name:12} HTTP {status} 字段：{keys}（未找到数值字段）")
        return
    rows.sort(key=lambda r: r["d"])
    print(f"{name:12} HTTP {status}  {len(rows)} 条  {rows[0]['d']} → {rows[-1]['d']}  "
          f"最新值 {rows[-1][field]}  字段 {field}  全部字段 {keys}")


if __name__ == "__main__":
    if not os.environ.get("BGEOMETRICS_TOKEN"):
        print("提示：未设置 BGEOMETRICS_TOKEN，将以匿名方式请求（条款要求使用免费 Key）。")
    for n, (p, f) in ENDPOINTS.items():
        probe(n, p, f)
