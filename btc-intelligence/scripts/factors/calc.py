"""纯计算函数。不做网络请求，不读写文件。

约定：
- 输入序列按时间升序排列，元素为 float 或 None。
- 预热不足返回 None，不补零。
- 百分比结果以“百分数”返回（例如 -60.0 表示 -60%）。
"""
import math
from typing import List, Optional, Sequence


def _valid(x) -> bool:
    return x is not None and isinstance(x, (int, float)) and math.isfinite(x)


def yoy_percent(current: Optional[float], year_ago: Optional[float]) -> Optional[float]:
    """同比增速（%）：(current / year_ago - 1) * 100。"""
    if not (_valid(current) and _valid(year_ago)) or year_ago == 0:
        return None
    return (current / year_ago - 1.0) * 100.0


def fed_net_liquidity(walcl: float, tga: float, rrp: float) -> Optional[float]:
    """美联储净流动性 = 总资产 - TGA - 隔夜逆回购。输入须已统一为同一美元单位。"""
    if not (_valid(walcl) and _valid(tga) and _valid(rrp)):
        return None
    return walcl - tga - rrp


def mvrv(market_cap: float, realized_cap: float) -> Optional[float]:
    if not (_valid(market_cap) and _valid(realized_cap)) or realized_cap == 0:
        return None
    return market_cap / realized_cap


def nupl_from_mvrv(mvrv_value: Optional[float]) -> Optional[float]:
    """NUPL = 1 - 1/MVRV（手册第3.1节统一口径）。"""
    if not _valid(mvrv_value) or mvrv_value == 0:
        return None
    return 1.0 - 1.0 / mvrv_value


def realized_price_from_mvrv(price: float, mvrv_value: Optional[float]) -> Optional[float]:
    """Realized Price = Price / MVRV（手册第3.1节统一口径）。"""
    if not (_valid(price) and _valid(mvrv_value)) or mvrv_value == 0:
        return None
    return price / mvrv_value


def sopr(spent_value: float, created_value: float) -> Optional[float]:
    if not (_valid(spent_value) and _valid(created_value)) or created_value == 0:
        return None
    return spent_value / created_value


def drawdown_percent(current: float, peak: float) -> Optional[float]:
    """回撤（%）：(current / peak - 1) * 100。用于 ATH 回撤与算力回撤。"""
    if not (_valid(current) and _valid(peak)) or peak == 0:
        return None
    return (current / peak - 1.0) * 100.0


def simple_ma(values: Sequence[Optional[float]], n: int) -> Optional[float]:
    """最近 n 个值的算术均值；不足 n 个或含缺失值则返回 None。"""
    if len(values) < n:
        return None
    window = values[-n:]
    if not all(_valid(v) for v in window):
        return None
    return sum(window) / n


def rsi_wilder(closes: Sequence[float], n: int = 14) -> Optional[float]:
    """Wilder 平滑 RSI。需要至少 n+1 个收盘价。"""
    if len(closes) < n + 1 or not all(_valid(c) for c in closes):
        return None
    gains, losses = [], []
    for prev, cur in zip(closes[:-1], closes[1:]):
        change = cur - prev
        gains.append(max(change, 0.0))
        losses.append(max(-change, 0.0))
    avg_gain = sum(gains[:n]) / n
    avg_loss = sum(losses[:n]) / n
    for g, l in zip(gains[n:], losses[n:]):
        avg_gain = (avg_gain * (n - 1) + g) / n
        avg_loss = (avg_loss * (n - 1) + l) / n
    if avg_loss == 0:
        return 100.0 if avg_gain > 0 else 50.0
    rs = avg_gain / avg_loss
    return 100.0 - 100.0 / (1.0 + rs)


def realized_vol_annual_percent(closes: Sequence[float], window: int = 30) -> Optional[float]:
    """window 个对数收益率的样本标准差 * sqrt(365) * 100（BTC 全年交易）。需要 window+1 个收盘价。"""
    if len(closes) < window + 1 or not all(_valid(c) and c > 0 for c in closes[-(window + 1):]):
        return None
    tail = closes[-(window + 1):]
    rets = [math.log(b / a) for a, b in zip(tail[:-1], tail[1:])]
    mean = sum(rets) / len(rets)
    var = sum((r - mean) ** 2 for r in rets) / (len(rets) - 1)
    return math.sqrt(var) * math.sqrt(365.0) * 100.0


def mayer_multiple(close: float, ma200d: Optional[float]) -> Optional[float]:
    if not (_valid(close) and _valid(ma200d)) or ma200d == 0:
        return None
    return close / ma200d


def growth_percent(current: float, past: Optional[float]) -> Optional[float]:
    """通用增长率（%），用于稳定币 30 日增长。"""
    if not (_valid(current) and _valid(past)) or past == 0:
        return None
    return (current / past - 1.0) * 100.0


def cvd_daily_net(taker_buy: float, total: float) -> Optional[float]:
    """每日净差 = 2 * 主动买入 - 总成交量（等价于买入减卖出）。"""
    if not (_valid(taker_buy) and _valid(total)):
        return None
    return 2.0 * taker_buy - total


def cvd_cumulative(daily_nets: Sequence[Optional[float]]) -> Optional[float]:
    if not daily_nets or not all(_valid(x) for x in daily_nets):
        return None
    return sum(daily_nets)


def rolling_sum(values: Sequence[Optional[float]], n: int) -> Optional[float]:
    """最近 n 个已完成观测的和；不足 n 个或含缺失值则返回 None（不把缺失当 0）。"""
    if len(values) < n:
        return None
    window = values[-n:]
    if not all(_valid(v) for v in window):
        return None
    return float(sum(window))


def coinbase_premium_percent(coinbase_price: float, reference_price: float) -> Optional[float]:
    """相对溢价（%）：(coinbase / reference - 1) * 100。reference 的口径见决策记录。"""
    if not (_valid(coinbase_price) and _valid(reference_price)) or reference_price == 0:
        return None
    return (coinbase_price / reference_price - 1.0) * 100.0
