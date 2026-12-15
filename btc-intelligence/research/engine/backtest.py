"""统一回测引擎（现货、无杠杆、双边成本、t+1 成交）。

约定（见 RESEARCH_PROTOCOL.md §2）：
- 信号在 t 日收盘后计算；仓位在 t+1 日收盘价成交。
- 仓位目标为 0–1 之间的 BTC 市值占比（相对当日总权益）。
- 每次买入或卖出按成交名义金额收取 cost_rate（默认 0.10%）。
- 仓位变化小于 min_trade_band（默认 1%）时不交易。
- 现金不计利息。
"""
import math

import numpy as np
import pandas as pd

DEFAULT_COST = 0.001
DEFAULT_BAND = 0.01


def run_target(price, target, capital, cost_rate=DEFAULT_COST, min_trade_band=DEFAULT_BAND, extra_cost_fn=None):
    """按目标仓位序列回测。

    price: pandas.Series，日线收盘价（索引为日期，已排序，连续交易日）。
    target: pandas.Series，与 price 同索引，t 日值表示“t 日收盘后决定的目标仓位”；
            NaN 表示当日信号无效，则沿用上一日的仓位（不交易）。
    capital: 初始总资金（USD，全部为现金）。
    返回 dict：equity（逐日权益）、btc_frac（逐日实际 BTC 占比）、trades、cost_total。
    """
    price = price.astype(float)
    dates = price.index
    n = len(dates)
    cash = float(capital)
    btc = 0.0
    eq = np.empty(n)
    frac = np.empty(n)
    trades = 0
    cost_total = 0.0
    pos = 0.0  # 当前实际仓位（占权益比例）
    tgt_prev = 0.0  # 上一个有效目标仓位（用于 NaN 时沿用）

    for i in range(n):
        p = float(price.iloc[i])
        # 1) 先用 t-1 日的信号在 t 日收盘成交（t+1 成交规则）
        if i >= 1:
            t_sig = target.iloc[i - 1]
            if not (t_sig is None or (isinstance(t_sig, float) and math.isnan(t_sig))):
                tgt_prev = float(min(max(t_sig, 0.0), 1.0))
            equity_before = cash + btc * p
            cur_frac = (btc * p / equity_before) if equity_before > 0 else 0.0
            if abs(tgt_prev - cur_frac) >= min_trade_band:
                desired_btc_value = tgt_prev * equity_before
                delta_value = desired_btc_value - btc * p  # >0 买入，<0 卖出
                rate = cost_rate + (extra_cost_fn(i, abs(delta_value)) if extra_cost_fn else 0.0)
                cost = abs(delta_value) * rate
                # 成本从现金中扣除；买入时用剩余现金买 BTC
                if delta_value > 0:
                    spend = delta_value + cost
                    spend = min(spend, cash)
                    buy_value = spend - cost if spend > cost else 0.0
                    if buy_value > 0:
                        btc += buy_value / p
                        cash -= spend
                        cost_total += cost
                        trades += 1
                else:
                    sell_value = -delta_value
                    btc -= sell_value / p
                    cash += sell_value - cost
                    cost_total += cost
                    trades += 1
        equity = cash + btc * p
        eq[i] = equity
        frac[i] = (btc * p / equity) if equity > 0 else 0.0

    return {
        "equity": pd.Series(eq, index=dates),
        "btc_frac": pd.Series(frac, index=dates),
        "trades": trades,
        "cost_total": cost_total,
    }


def run_schedule(price, buys, capital, cost_rate=DEFAULT_COST, extra_cost_fn=None):
    """按现金买入计划回测（用于定投、分批建仓等）。

    buys: pandas.Series，索引为日期，值为当日计划投入的 USD 现金。
          计划在该日收盘成交（与信号同日，但计划本身为预先固定的日程，不依赖价格信息）。
    cash 不足时按剩余现金投入。
    """
    price = price.astype(float)
    dates = price.index
    cash = float(capital)
    btc = 0.0
    eq = np.empty(len(dates))
    frac = np.empty(len(dates))
    trades = 0
    cost_total = 0.0
    for i, d in enumerate(dates):
        p = float(price.iloc[i])
        amt = float(buys.get(d, 0.0)) if buys is not None else 0.0
        if amt > 0 and cash > 0:
            spend = min(amt, cash)
            cost = spend * (cost_rate + (extra_cost_fn(i, spend) if extra_cost_fn else 0.0))
            buy_value = spend - cost
            btc += buy_value / p
            cash -= spend
            cost_total += cost
            trades += 1
        equity = cash + btc * p
        eq[i] = equity
        frac[i] = (btc * p / equity) if equity > 0 else 0.0
    return {
        "equity": pd.Series(eq, index=dates),
        "btc_frac": pd.Series(frac, index=dates),
        "trades": trades,
        "cost_total": cost_total,
    }


def metrics(equity, start=None, end=None):
    """在给定子区间内计算指标。权益序列必须是连续的（不在子区间内重置资金）。"""
    e = equity
    if start is not None:
        e = e[e.index >= pd.Timestamp(start)]
    if end is not None:
        e = e[e.index <= pd.Timestamp(end)]
    if len(e) < 2:
        return None
    days = (e.index[-1] - e.index[0]).days
    total_ret = e.iloc[-1] / e.iloc[0] - 1.0
    cagr = (e.iloc[-1] / e.iloc[0]) ** (365.25 / days) - 1.0 if days > 0 else float("nan")
    roll_max = e.cummax()
    mdd = float((e / roll_max - 1.0).min())
    r = e.pct_change().dropna()
    vol = float(r.std(ddof=1) * math.sqrt(365.0)) if len(r) > 1 else float("nan")
    sharpe = float(r.mean() / r.std(ddof=1) * math.sqrt(365.0)) if len(r) > 1 and r.std(ddof=1) > 0 else float("nan")
    calmar = cagr / abs(mdd) if mdd < 0 else float("nan")
    return {
        "start": str(e.index[0].date()),
        "end": str(e.index[-1].date()),
        "days": days,
        "end_value_usd": float(e.iloc[-1]),
        "total_return": float(total_ret),
        "cagr": float(cagr),
        "max_drawdown": mdd,
        "calmar": float(calmar),
        "vol_annual": vol,
        "sharpe_rf0": sharpe,
    }
