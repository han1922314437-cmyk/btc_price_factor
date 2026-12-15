"""研究数据加载（只读）。

只读取 public/data/series 下的公开序列；不读取 local 目录（本机私有数据不进入第一批研究）。
所有因子按协议 1.3 的可用时间滞后，并按 as-of 规则对齐到价格日历（不插值）。
"""
import json
import os

import pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
SERIES_DIR = os.path.join(ROOT, "public", "data", "series")
LAGS_PATH = os.path.join(HERE, "data_lags.json")


def load_series(name):
    """返回 pandas.Series（索引为日期，值为 float），缺失已剔除。"""
    path = os.path.join(SERIES_DIR, name + ".json")
    with open(path, encoding="utf-8") as f:
        pts = json.load(f)["points"]
    rows = [(p[0], float(p[1])) for p in pts if p and p[1] is not None]
    s = pd.Series({d: v for d, v in rows}, dtype="float64")
    s.index = pd.to_datetime(s.index)
    return s.sort_index()


def load_lags():
    with open(LAGS_PATH, encoding="utf-8") as f:
        return json.load(f)


def price_series():
    return load_series("price")


def aligned_factor(name, calendar):
    """把因子对齐到价格日历：按滞后天数平移发布日期，再取 as-of 最近已公布值。

    calendar: 价格日期索引（DatetimeIndex）。
    返回 Series，索引同 calendar；超过 max_stale_days 的位置为 NaN。
    """
    lags = load_lags()[name]
    s = load_series(lags["series"])
    s = s.copy()
    s.index = s.index + pd.Timedelta(days=lags["lag_days"])  # 可用日 = 公布日 + 滞后
    s = s.sort_index()
    aligned = s.reindex(s.index.union(calendar)).sort_index().ffill()
    out = aligned.reindex(calendar)
    stale = pd.Series(s.index.searchsorted(calendar, side="right") - 1, index=calendar)
    last_avail = s.index.take(stale.clip(lower=0).values)
    age = (calendar - pd.DatetimeIndex(last_avail)).days
    out[pd.Series(age, index=calendar) > lags["max_stale_days"]] = float("nan")
    return out
