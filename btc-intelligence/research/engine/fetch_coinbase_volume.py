#!/usr/bin/env python3
"""Q-04 数据获取：Coinbase Exchange 公开日线 K 线（含成交量），保存到 research/data/。

- 只调用公开的行情接口，无需 key。
- 每次最多 300 根，按时间分页。
- 输出：research/data/coinbase_btcusd_daily.csv（UTC 日期、开高低收、BTC 成交量）及元数据 JSON（含 sha256）。
- 与 public/data/series/price.json 的收盘价逐日比对，报告不一致的日期数（用于交叉核对，Q-06 的一部分）。

用法（本机）：python3 research/engine/fetch_coinbase_volume.py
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
OUT_DIR = os.path.join(ROOT, "research", "data")
CSV = os.path.join(OUT_DIR, "coinbase_btcusd_daily.csv")
META = os.path.join(OUT_DIR, "coinbase_btcusd_daily.meta.json")
PRICE = os.path.join(ROOT, "public", "data", "series", "price.json")
URL = "https://api.exchange.coinbase.com/products/BTC-USD/candles"
START = dt.datetime(2015, 7, 20, tzinfo=dt.timezone.utc)
STEP = dt.timedelta(days=300)
UA = {"User-Agent": "btc-intelligence-research/1.0"}


def fetch_all():
    rows = {}
    end_limit = dt.datetime.now(dt.timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    cur = START
    while cur < end_limit:
        nxt = min(cur + STEP, end_limit)
        params = {
            "granularity": 86400,
            "start": cur.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "end": nxt.strftime("%Y-%m-%dT%H:%M:%SZ"),
        }
        for attempt in range(4):
            r = requests.get(URL, params=params, headers=UA, timeout=30)
            if r.status_code == 200:
                break
            if r.status_code == 429:
                time.sleep(2 + attempt * 3)
                continue
            raise RuntimeError(f"HTTP {r.status_code} for {params}")
        else:
            raise RuntimeError(f"重试耗尽：{params}")
        for t, low, high, op, cl, vol in r.json():
            day = dt.datetime.fromtimestamp(t, dt.timezone.utc).strftime("%Y-%m-%d")
            rows[day] = (low, high, op, cl, vol)
        cur = nxt
        time.sleep(0.4)  # 礼貌间隔
    return rows


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        h.update(f.read())
    return h.hexdigest()


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    rows = fetch_all()
    df = pd.DataFrame.from_dict(rows, orient="index", columns=["low", "high", "open", "close", "btc_volume"])
    df.index.name = "date_utc"
    df = df.sort_index()
    df.to_csv(CSV)

    with open(PRICE, encoding="utf-8") as f:
        pts = json.load(f)["points"]
    p = pd.Series({d: float(v) for d, v in pts})
    common = df.index.intersection(p.index)
    diff = (df.loc[common, "close"] - p.loc[common]).abs()
    mismatch = int((diff > 0.01).sum())

    meta = {
        "source": "Coinbase Exchange 公开日线 K 线（BTC-USD, granularity 86400）",
        "fetched_at_utc": dt.datetime.now(dt.timezone.utc).isoformat(),
        "n_days": int(len(df)),
        "first_day": df.index[0],
        "last_day": df.index[-1],
        "csv_sha256": sha256(CSV),
        "crosscheck_vs_price_json": {
            "common_days": int(len(common)),
            "close_mismatch_days_gt_0.01": mismatch,
            "max_abs_diff_usd": float(diff.max()) if len(diff) else None,
        },
        "note_zh": "成交量为 Coinbase 单一交易所的 BTC 成交量，不等于全市场。条款状态：待核对。",
    }
    with open(META, "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=2)
    print("written", CSV)
    print(json.dumps(meta["crosscheck_vs_price_json"], ensure_ascii=False))
    print("days", meta["n_days"], meta["first_day"], "->", meta["last_day"])


if __name__ == "__main__":
    main()
