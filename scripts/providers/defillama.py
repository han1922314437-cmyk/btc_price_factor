"""DefiLlama 稳定币总流通市值（stablecoincharts/all）解析。"""
from datetime import datetime, timezone
from typing import List, Tuple

from .errors import ProviderError


def parse_stablecoin_total(rows: list) -> List[Tuple[str, float]]:
    if not isinstance(rows, list):
        raise ProviderError("DefiLlama 返回格式不是列表")
    out = []
    for r in rows:
        try:
            ts = int(r["date"])
            value = float(r["totalCirculatingUSD"]["peggedUSD"])
        except (KeyError, TypeError, ValueError):
            raise ProviderError("DefiLlama 记录字段异常")
        day = datetime.fromtimestamp(ts, tz=timezone.utc).strftime("%Y-%m-%d")
        out.append((day, value))
    out.sort(key=lambda x: x[0])
    days = [d for d, _ in out]
    if len(set(days)) != len(days):
        raise ProviderError("DefiLlama 日期重复")
    return out
