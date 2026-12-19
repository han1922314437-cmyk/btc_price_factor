"""Local homepage only. Never mix Coin Metrics prices with Coinbase in the ratio."""
from datetime import date, datetime, timezone, timedelta
from decimal import Decimal
import json
import os
from pathlib import Path
import tempfile

TARGET = Path(__file__).resolve().parent.parent / "public/data/local/series/home_realized_price.json"
URL = "https://community-api.coinmetrics.io/v4/timeseries/asset-metrics"


def derive(rows, today):
    points = {}
    for row in rows:
        day = date.fromisoformat(row["time"][:10])
        if day >= today or row["asset"] != "btc":
            continue
        if not row.get("PriceUSD") or not row.get("CapMVRVCur"):
            continue
        price, ratio = Decimal(row["PriceUSD"]), Decimal(row["CapMVRVCur"])
        if price.is_finite() and ratio.is_finite() and price > 0 and ratio > 0:
            points[day.isoformat()] = float(price / ratio)
    return sorted(points.items())


def seed_weekly():
    seed_prices("home_weekly_seed.json", 200, 7)


def seed_prices(filename, count, step):
    """Cache only the requested pre-Coinbase observations."""
    import requests
    target = TARGET.with_name(filename)
    if target.exists():
        return
    end = date(2015, 7, 19)
    days = [(end - timedelta(days=i * step)).isoformat() for i in reversed(range(count))]
    response = requests.get(URL, params=dict(assets="btc", metrics="PriceUSD",
        start_time=days[0], end_time=days[-1], frequency="1d", page_size=2000), timeout=25)
    response.raise_for_status()
    rows = {r["time"][:10]: Decimal(r["PriceUSD"]) for r in response.json()["data"]
            if r["asset"] == "btc" and r.get("PriceUSD")}
    if not all(d in rows and rows[d].is_finite() and rows[d] > 0 for d in days):
        raise ValueError("Coin Metrics 历史价格不完整")
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(mode="w", dir=target.parent, delete=False) as f:
        json.dump(dict(private=True, source="Coin Metrics Community PriceUSD",
                       points=[[d, float(rows[d])] for d in days]), f, allow_nan=False)
    os.replace(f.name, target)


def refresh():
    import requests
    today = datetime.now(timezone.utc).date()
    prior = json.loads(TARGET.read_text())["points"] if TARGET.exists() else []
    if prior and prior[-1][0] >= (today - timedelta(days=1)).isoformat():
        return
    response = requests.get(URL, params=dict(assets="btc", metrics="CapMVRVCur,PriceUSD",
        start_time="2015-01-01", frequency="1d", page_size=10000), timeout=25)
    response.raise_for_status()
    points = derive(response.json()["data"], today)
    if not points or points[0][0] > "2015-07-20" or not dict(prior).keys() <= dict(points).keys():
        raise ValueError("Coin Metrics 历史覆盖不足，保留上次数据")
    TARGET.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(mode="w", dir=TARGET.parent, delete=False) as f:
        json.dump(dict(private=True, source="Coin Metrics Community", formula="PriceUSD / CapMVRVCur",
                       unit="usd", points=points), f, allow_nan=False)
    os.replace(f.name, TARGET)
    print(len(points), points[0], points[-1])


if __name__ == "__main__":
    refresh()
    seed_weekly()
    seed_prices("home_daily_seed.json", 199, 1)
