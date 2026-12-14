"""mempool.space 全网算力（每日均值）抓取与解析。

状态：仅用于本机私有研究。API 数据使用条款尚未确认（条款页面不可读，
软件为 AGPL-3.0，不等同于数据使用许可）。确认前不得公开发布原始或派生数值。

接口：GET https://mempool.space/api/v1/mining/hashrate/:timePeriod
返回 {"hashrates":[{"timestamp": unix秒, "avgHashrate": H/s}, ...]}
"""
import datetime as dt
from typing import List, Tuple

import requests

from .errors import ProviderError

URL = "https://mempool.space/api/v1/mining/hashrate/{period}"
TIMEOUT = 30
UA = {"User-Agent": "btc-intelligence/1.0 (research dashboard)"}


def parse_hashrate(payload: dict) -> List[Tuple[str, float]]:
    """解析为 [(YYYY-MM-DD, H/s)]，按日期升序；拒绝非法结构，不补 0。"""
    if not isinstance(payload, dict) or not isinstance(payload.get("hashrates"), list):
        raise ProviderError("mempool.space 返回格式异常")
    out = []
    for r in payload["hashrates"]:
        try:
            ts = int(r["timestamp"])
            v = float(r["avgHashrate"])
        except (KeyError, TypeError, ValueError):
            raise ProviderError("mempool.space 记录字段异常")
        if v <= 0:
            continue
        day = dt.datetime.fromtimestamp(ts, dt.timezone.utc).strftime("%Y-%m-%d")
        out.append((day, v))
    out.sort(key=lambda x: x[0])
    days = [d for d, _ in out]
    if len(set(days)) != len(days):
        raise ProviderError("mempool.space 日期重复")
    return out


def fetch_hashrate(period: str = "3y") -> List[Tuple[str, float]]:
    """抓取算力序列。period 取 3y 以保证派生回撤有足够的 365 日窗口。"""
    try:
        r = requests.get(URL.format(period=period), headers=UA, timeout=TIMEOUT)
    except requests.RequestException as e:
        raise ProviderError(f"mempool.space 请求失败：{e}")
    if r.status_code == 429:
        raise ProviderError("mempool.space 限流（HTTP 429），本次跳过")
    if r.status_code != 200:
        raise ProviderError(f"mempool.space HTTP {r.status_code}")
    try:
        payload = r.json()
    except ValueError:
        raise ProviderError("mempool.space 返回不是 JSON")
    return parse_hashrate(payload)
