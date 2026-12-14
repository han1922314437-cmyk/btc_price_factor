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


def drawdown_series(series: Sequence[Tuple[str, float]], ma: int = 30, window: int = 365) -> List[Tuple[str, float]]:
    """算力回撤：ma 日均值相对过去 window 个观测内最大值的回撤（%）。

    口径（config: hashrate_drawdown）：MA30(hashrate) / max(hashrate, last 365) - 1。
    窗口不足时不输出该日（不补 0）。
    """
    vals = [v for _, v in series]
    out = []
    for i in range(window - 1, len(series)):
        seg_ma = vals[i - ma + 1: i + 1] if i - ma + 1 >= 0 else None
        if seg_ma is None or len(seg_ma) < ma:
            continue
        peak = max(vals[i - window + 1: i + 1])
        if peak == 0:
            continue
        mean = sum(seg_ma) / ma
        out.append((series[i][0], round((mean / peak - 1) * 100, 4)))
    return out


def etf_flow_usd_20d(btc_flows: Sequence[Tuple[str, float]], prices: dict, n: int = 20):
    """现货 BTC ETF 近 n 个美国交易日净流量（百万美元）。

    - BTC 流量按当日收盘价换算为美元（近似）。
    - 周六、周日不计入交易日；美国节假日未过滤（节假日无流量时窗口会偏短，见局限性）。
    - 某日缺少价格则跳过该日（不补 0）。窗口必须是连续的 n 个交易日，否则不输出。
    """
    import datetime as _dt
    usd = []
    for d, btc in btc_flows:
        if btc is None:
            continue
        if _dt.date.fromisoformat(d).weekday() >= 5:
            continue
        px = prices.get(d)
        if px is None:
            continue
        usd.append((d, btc * px))
    out = []
    for i in range(n - 1, len(usd)):
        window = usd[i - n + 1: i + 1]
        if len(window) < n:
            continue
        out.append((usd[i][0], round(sum(v for _, v in window) / 1e6, 2)))
    return out


def etf_flow_sum_last_n(daily_usd_m, n: int = 20):
    """对已是美元（百万）的每日净流量，滚动求和最近 n 个有效交易日。

    输入为 [(date, usd_m)]，应已剔除节假日行。输出 [(date, 近 n 日之和)]，
    只在窗口满 n 个交易日后输出。
    """
    out = []
    for i in range(n - 1, len(daily_usd_m)):
        window = daily_usd_m[i - n + 1: i + 1]
        out.append((daily_usd_m[i][0], round(sum(v for _, v in window), 2)))
    return out


def funding_7d_series(settlements, n: int = 21):
    """结算费率序列 [(date, rate_pct)] → 近 n 次结算（约 7 日）的滚动平均，按日期取当日最后一次。"""
    out = {}
    for i in range(n - 1, len(settlements)):
        window = settlements[i - n + 1: i + 1]
        avg = sum(v for _, v in window) / n
        out[settlements[i][0]] = round(avg, 6)
    return sorted(out.items())


def coinbase_premium_series(cb_close: dict, okx_close: dict):
    """(Coinbase 收盘 / OKX USDT 收盘 - 1) × 100，仅取两边都有的日期。"""
    out = []
    for d in sorted(set(cb_close) & set(okx_close)):
        ref = okx_close[d]
        if ref:
            out.append((d, round((cb_close[d] / ref - 1) * 100, 4)))
    return out


def liquidation_daily_usd_m(events: dict, today: str):
    """events: {key: {"date": YYYY-MM-DD, "usd": 金额(美元), "side": long|short}}。
    返回 [(date, 总强平 usd_m)]，只含已完成的日期（排除 today），按日期升序。"""
    totals = {}
    for ev in events.values():
        if ev["date"] >= today:
            continue
        totals[ev["date"]] = totals.get(ev["date"], 0.0) + ev["usd"]
    return [(d, round(v / 1e6, 2)) for d, v in sorted(totals.items())]


def spot_cvd_series(rows, today: str):
    """rows: [(date, sell, buy)] → 每日净主动买入（buy - sell）的累计值 CVD。
    排除当日未完成的日期。"""
    out = []
    cum = 0.0
    for d, sell, buy in rows:
        if d >= today:
            continue
        cum += buy - sell
        out.append((d, round(cum, 4)))
    return out
