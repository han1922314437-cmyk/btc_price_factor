#!/usr/bin/env python3
"""只读探测：确认 BGeometrics（bitcoin-data.com）四个链上端点的 HTTP 状态、
样本条数、起止日期与字段名。不写任何数据文件，不影响页面。

用法：python3 scripts/probe_bgeometrics.py
"""
import json
import urllib.request
import urllib.error

ENDPOINTS = {
    "mvrv": ("mvrv", "mvrv"),
    "sopr": ("sopr", "sopr"),
    "puell": ("puell-multiple", "puellMultiple"),
    "sth_mvrv": ("sth-mvrv", "sthMvrv"),
}
UA = {"User-Agent": "btc-intelligence-probe/1.0"}


def probe(name, path, field):
    url = f"https://bitcoin-data.com/v1/{path}"
    try:
        req = urllib.request.Request(url, headers=UA)
        with urllib.request.urlopen(req, timeout=45) as r:
            status = r.status
            body = r.read()
    except urllib.error.HTTPError as e:
        print(f"{name:9} HTTP {e.code}  {url}  （{e.reason}）")
        return
    except Exception as e:  # noqa: BLE001
        print(f"{name:9} 请求失败  {url}  （{e}）")
        return
    try:
        rows = json.loads(body)
    except ValueError:
        print(f"{name:9} HTTP {status} 但不是 JSON  {url}")
        return
    rows = [r for r in rows if r.get(field) is not None]
    if not rows:
        print(f"{name:9} HTTP {status} 但无字段 {field}  {url}")
        return
    rows.sort(key=lambda r: r["d"])
    print(f"{name:9} HTTP {status}  {len(rows)} 条  {rows[0]['d']} → {rows[-1]['d']}  "
          f"最新值 {rows[-1][field]}  字段 {field}")


if __name__ == "__main__":
    for n, (p, f) in ENDPOINTS.items():
        probe(n, p, f)
