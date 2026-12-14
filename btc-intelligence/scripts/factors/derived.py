"""派生指标：只输出我们计算的结果，不输出供应商的原始序列。

输入是供应商序列（内存中使用），输出是派生数值或分类。缺数据时返回 None，不补 0。
"""
from typing import List, Optional, Sequence, Tuple


def latest_value(series: Sequence[Tuple[str, float]]) -> Optional[float]:
    return series[-1][1] if series else None


def change_percent(series: Sequence[Tuple[str, float]], lookback: int = 30) -> Optional[float]:
    """最新值相对 lookback 个观测之前的变化率（%）。历史不足返回 None。"""
    if len(series) <= lookback:
        return None
    past = series[-1 - lookback][1]
    if past == 0:
        return None
    return round((series[-1][1] / past - 1) * 100, 2)


def percentile_rank(series: Sequence[Tuple[str, float]], window: int = 365) -> Optional[float]:
    """最新值在最近 window 个观测中的分位（0-100%，含等于）。不足 window 返回 None。"""
    vals = [v for _, v in series[-window:]]
    if len(vals) < window:
        return None
    latest = vals[-1]
    return round(sum(1 for v in vals if v <= latest) / len(vals) * 100, 1)


def position_vs_reference(value: Optional[float], reference: float) -> Optional[str]:
    """最新值相对参考线的位置（分类结果，不带投资判断）。"""
    if value is None:
        return None
    if value > reference:
        return "高于参考线"
    if value < reference:
        return "低于参考线"
    return "等于参考线"
