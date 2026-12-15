#!/usr/bin/env python3
"""Q-05 数据获取：Coinbase Exchange 公开 1 小时 K 线，汇总为 UTC 日内最高价。

- 只调用公开行情接口，无需 key；每次最多 300 根，按时间分页。
- 原始小时线保存在 research/data/local_raw/（已 .gitignore，只保留本机）。
- 输出：research/data/coinbase_btcusd_daily_high.csv（UTC 日期、日内高点、当日小时数、小时收盘与日线收盘的核对）。
- 完整性：每个 UTC 日应有 24 根小时线；不足 24 根的日子单独标记，不做插补。

用法（本机）：python3 research/engine/fetch_coinbase_hourly_high.py
"""
import datetime as dt
import hashlib
import json
import os
import time

import pandas as pd
import requests

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
DATA = os.path.join(ROOT, "research", "data")
RAW = os.path.join(DATA, "local_raw")
RAW_CSV = os.path.join(RAW, "coinbase_btcusd_hourly.csv")
OUT_CSV = os.path.join(DATA, "coinbase_btcusd_daily_high.csv")
META = os.path.join(DATA, "coinbase_btcusd_daily_high.meta.json")
DAILY = os.path.join(DATA, "coinbase_btcusd_daily.csv")
URL = "https://api.exchange.coinbase.com/products/BTC-USD/candles"
START = dt.datetime(2015, 7, 20, tzinfo=dt.timezone.utc)
STEP = dt.timedelta(hours=300)
UA = {"User-Agent": "btc-intelligence-research/1.0"}


def fetch_all():
    rows = {}
    end_limit = dt.datetime.now(dt.timezone.utc).replace(minute=0, second=0, microsecond=0)
    cur = START
    while cur < end_limit:
        nxt = min(cur + STEP, end_limit)
        params = {
            "granularity": 3600,
            "start": cur.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "end": nxt.strftime("%Y-%m-%dT%H:%M:%SZ"),
        }
        for attempt in range(5):
            r = requests.get(URL, params=params, headers=UA, timeout=30)
            if r.status_code == 200:
                break
            if r.status_code == 429:
                time.sleep(3 + attempt * 4)
                continue
            raise RuntimeError(f"HTTP {r.status_code} for {params}")
        else:
            raise RuntimeError(f"重试耗尽：{params}")
        for t, low, high, op, cl, vol in r.json():
            rows[t] = (low, high, op, cl, vol)
        cur = nxt
        time.sleep(0.4)
    return rows


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        h.update(f.read())
    return h.hexdigest()


def main():
    os.makedirs(RAW, exist_ok=True)
    rows = fetch_all()
    hourly = pd.DataFrame.from_dict(rows, orient="index", columns=["low", "high", "open", "close", "btc_volume"])
    hourly.index = pd.to_datetime(hourly.index, unit="s", utc=True)
    hourly = hourly.sort_index()
    hourly.index.name = "time_utc"
    hourly.to_csv(RAW_CSV)

    day = hourly.index.tz_convert("UTC").tz_localize(None).normalize()
    g = hourly.groupby(day)
    daily = pd.DataFrame({
        "intraday_high": g["high"].max(),
        "intraday_low": g["low"].min(),
        "hours_present": g.size(),
        "last_hour_close": g["close"].last(),
    })
    daily.index.name = "date_utc"
    daily.index = daily.index.strftime("%Y-%m-%d")
    daily["incomplete_day"] = daily["hours_present"] < 24

    # 与日线数据核对（最后一小时收盘与日线收盘口径不同，只作参考）
    dd = pd.read_csv(DAILY, index_col=0)
    common = daily.index.intersection(dd.index)
    rel = ((daily.loc[common, "last_hour_close"] - dd.loc[common, "close"]) / dd.loc[common, "close"]).abs()
    # 日内高点不应低于日线开盘/收盘
    viol = int((daily.loc[common, "intraday_high"] < dd.loc[common, ["open", "close"]].max(axis=1) - 1e-6).sum())

    daily.to_csv(OUT_CSV)
    meta = {
        "source": "Coinbase Exchange 公开小时 K 线（BTC-USD, granularity 3600），汇总为 UTC 日内高点",
        "fetched_at_utc": dt.datetime.now(dt.timezone.utc).isoformat(),
        "n_hours": int(len(hourly)),
        "n_days": int(len(daily)),
        "first_day": daily.index[0],
        "last_day": daily.index[-1],
        "incomplete_days": int(daily["incomplete_day"].sum()),
        "raw_hourly_csv_local_only": os.path.relpath(RAW_CSV, ROOT),
        "daily_high_csv_sha256": sha256(OUT_CSV),
        "crosscheck": {
            "common_days_with_daily_candle": int(len(common)),
            "last_hour_close_vs_daily_close_median_rel_pct": round(float(rel.median()) * 100, 4),
            "intraday_high_below_daily_open_or_close_days": viol,
        },
        "note_zh": "Coinbase 单一交易所口径，不等于全市场日内高点；条款状态：待核对。原始小时线只保存在 local_raw/，不提交。",
    }
    with open(META, "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=2)
    print("written", OUT_CSV)
    print(json.dumps(meta["crosscheck"], ensure_ascii=False))
    print("days", meta["n_days"], "incomplete", meta["incomplete_days"], meta["first_day"], "->", meta["last_day"])


if __name__ == "__main__":
    main()
