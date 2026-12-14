"""Coinbase Exchange BTC-USD 日线解析。

接口返回 [time, low, high, open, close, volume] 的列表，时间为 UTC 秒，
通常按时间倒序，单次最多 300 根。本模块只负责解析与校验，分页由调用方完成。
"""
from typing import Dict, List

from .errors import ProviderError


def parse_daily_candles(rows: List[list]) -> List[Dict[str, float]]:
    if not isinstance(rows, list):
        raise ProviderError("Coinbase 返回格式不是列表")
    out = []
    for r in rows:
        if not isinstance(r, list) or len(r) < 6:
            raise ProviderError("Coinbase K 线字段不足")
        ts, low, high, open_, close, volume = r[:6]
        if not all(isinstance(x, (int, float)) for x in (ts, low, high, open_, close, volume)):
            raise ProviderError("Coinbase K 线含非数值")
        if high < low:
            raise ProviderError("Coinbase K 线高低价异常")
        out.append({"ts": int(ts), "low": float(low), "high": float(high),
                    "open": float(open_), "close": float(close), "volume": float(volume)})
    out.sort(key=lambda x: x["ts"])
    ts_list = [x["ts"] for x in out]
    if len(set(ts_list)) != len(ts_list):
        raise ProviderError("Coinbase K 线时间重复")
    return out
