"""历史序列生成。输出 [[日期, 数值], ...]，仅包含已有真实数值的日期。

缺失值直接跳过，不插值，不补零。预热不足的日期不输出。
"""
import bisect
import datetime as dt
from typing import Dict, List, Optional, Sequence, Tuple

from . import calc

Point = List  # [date_str, value]


def _day(ts: int) -> str:
    return dt.datetime.fromtimestamp(ts, dt.timezone.utc).strftime("%Y-%m-%d")


def price_series(daily: Sequence[dict]) -> List[Point]:
    return [[_day(c["ts"]), round(c["close"], 2)] for c in daily]


def daily_price_factors(daily: Sequence[dict]) -> Dict[str, List[Point]]:
    """由日线派生的技术面序列。O(n^2)，但 n 约 4000 天，可接受。"""
    closes = [c["close"] for c in daily]
    highs = [c["high"] for c in daily]
    days = [_day(c["ts"]) for c in daily]
    out: Dict[str, List[Point]] = {
        "ath_drawdown": [], "ma_200d": [], "mayer_multiple": [], "rsi_14": [], "rv_30d": [],
    }
    peak: Optional[float] = None
    for i in range(len(closes)):
        peak = highs[i] if peak is None else max(peak, highs[i])
        dd = calc.drawdown_percent(closes[i], peak)
        if dd is not None:
            out["ath_drawdown"].append([days[i], round(dd, 4)])
        ma = calc.simple_ma(closes[: i + 1], 200)
        if ma:
            ratio = round(closes[i] / ma, 6)
            out["ma_200d"].append([days[i], ratio])
            out["mayer_multiple"].append([days[i], ratio])
        rsi = calc.rsi_wilder(closes[: i + 1], 14)
        if rsi is not None:
            out["rsi_14"].append([days[i], round(rsi, 4)])
        rv = calc.realized_vol_annual_percent(closes[: i + 1], 30)
        if rv is not None:
            out["rv_30d"].append([days[i], round(rv, 4)])
    return out


def ma_200w_series(daily: Sequence[dict]) -> List[Point]:
    """仅在周日（UTC）输出：当日收盘 / 最近 200 个周日收盘均值。"""
    sundays = [(_day(c["ts"]), c["close"]) for c in daily
               if dt.datetime.fromtimestamp(c["ts"], dt.timezone.utc).weekday() == 6]
    out: List[Point] = []
    for j in range(len(sundays)):
        ma = calc.simple_ma([v for _, v in sundays[: j + 1]], 200)
        if ma:
            out.append([sundays[j][0], round(sundays[j][1] / ma, 6)])
    return out


def _asof(series: List[Tuple[str, Optional[float]]], day: str) -> Optional[float]:
    """取不晚于 day 的最近一个非空观测。"""
    dates = [d for d, _ in series]
    idx = bisect.bisect_right(dates, day) - 1
    while idx >= 0:
        if series[idx][1] is not None:
            return series[idx][1]
        idx -= 1
    return None


def fred_series(fred: Dict[str, List[Tuple[str, Optional[float]]]]) -> Dict[str, List[Point]]:
    out: Dict[str, List[Point]] = {"us_m2_yoy": [], "fed_net_liquidity": [],
                                   "real_yield_10y": [], "usd_broad": []}
    m2 = dict(fred["M2SL"])
    for day, v in fred["M2SL"]:
        if v is None:
            continue
        y, m, d = day.split("-")
        prev = m2.get(f"{int(y) - 1}-{m}-{d}")
        yoy = calc.yoy_percent(v, prev)
        if yoy is not None:
            out["us_m2_yoy"].append([day, round(yoy, 4)])
    for day, walcl in fred["WALCL"]:
        if walcl is None:
            continue
        tga = _asof(fred["WTREGEN"], day)
        rrp = _asof(fred["RRPONTSYD"], day)
        net = calc.fed_net_liquidity(walcl, tga, rrp)
        if net is not None:
            out["fed_net_liquidity"].append([day, round(net, 3)])
    for day, v in fred["DFII10"]:
        if v is not None:
            out["real_yield_10y"].append([day, v])
    for day, v in fred["DTWEXBGS"]:
        if v is not None:
            out["usd_broad"].append([day, v])
    return out


def stablecoin_series(stable: Sequence[Tuple[str, float]]) -> List[Point]:
    lookup = dict(stable)
    out: List[Point] = []
    for day, v in stable:
        past_day = (dt.datetime.strptime(day, "%Y-%m-%d") - dt.timedelta(days=30)).strftime("%Y-%m-%d")
        g = calc.growth_percent(v, lookup.get(past_day))
        if g is not None:
            out.append([day, round(g, 4)])
    return out
