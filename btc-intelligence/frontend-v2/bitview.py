"""Private, date-aligned fallback. Primary observations always take precedence."""
import json
import math
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from statistics import mean

import daily

PATH = daily.BASE / "local/series/bitview.json"
START = date(2021, 2, 20)
DAY = timedelta(days=1)
FIELDS = {
    "adjusted_sopr_24h": "Multiple",
    "sopr_24h": "Multiple",
    "supply_in_profit": "Bitcoin",
    "sth_mvrv": "Multiple",
    "lth_supply": "Bitcoin",
    "supply_in_profit_share": "Percent",
    "supply_in_loss_share": "Percent",
}


def decode(key, payload, start, end):
    n = (end-start).days
    values = payload["data"]
    if (payload["index"] != "day1" or payload["type"] != FIELDS.get(key, "Date")
            or payload["end"]-payload["start"] != n or len(values) != n):
        raise ValueError("Unexpected Bitview range or unit")
    out = {}
    for i, value in enumerate(values):
        day = str(start+i*DAY)
        if key == "date":
            if value != day:
                raise ValueError("Misaligned UTC dates")
        elif value is not None:
            if (type(value) not in (float, int) or not math.isfinite(value) or value < 0
                    or (FIELDS[key] == "Percent" and value > 100)
                    or (FIELDS[key] == "Multiple" and value == 0)):
                raise ValueError("Invalid observation")
            out[day] = value
    return out


def update(cache, today, fetch):
    yesterday = str(today-DAY)
    series = {k: dict(cache.get(k, {})) for k in FIELDS}
    pending = [k for k in FIELDS if yesterday not in series[k]]
    if not pending:
        return series
    # Repeat a month of observations to recover delayed publications.
    start = max(START, min(date.fromisoformat(max(series[k], default=str(START)))
                           for k in pending)-31*DAY)

    def get(key):
        try:
            doc = fetch(key, start, today)
            return doc["start"], decode(key, doc, start, today)
        except (OSError, ValueError, KeyError, TypeError) as exc:
            print("Bitview", key, type(exc).__name__, flush=True)
            return None, {}

    index, _ = get("date")
    if index is not None:
        with ThreadPoolExecutor(4) as pool:
            for key, (pos, data) in zip(pending, pool.map(get, pending)):
                if pos == index:
                    series[key].update(data)
    return series


def exhaustion(shares, closes):
    root = str(daily.ROOT.parent)
    if root not in sys.path:
        sys.path.insert(0, root)
    from scripts.factors.derived import seller_exhaustion_series

    # A percentage is already normalized to 100. Use the primary 31-close calculation.
    return dict(seller_exhaustion_series(shares.items(), dict.fromkeys(shares, 100), closes))


def load():
    import fcntl
    import requests
    from bottom_history import atomic

    def fetch(key, start, end):
        for attempt in range(2):
            try:
                resp = requests.get(f"https://bitview.space/api/series/{key}/day1",
                                    params={"start": str(start), "end": str(end)}, timeout=9)
                resp.raise_for_status()
                return resp.json()
            except requests.RequestException as exc:
                if attempt or (exc.response is not None and exc.response.status_code < 500):
                    raise

    PATH.parent.mkdir(parents=True, exist_ok=True)
    with PATH.with_suffix(".lock").open("w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        now = datetime.now(timezone.utc)
        try:
            cache = json.loads(PATH.read_bytes())
        except (OSError, ValueError):
            cache = {}
        if FIELDS.keys() <= cache.keys() and "seller_exhaustion" in cache and now.timestamp()-cache.get("checked", 0) < 3600 and cache.get("day")==str(now.date()):
            return cache
        series = update(cache, now.date(), fetch)
        closes = daily.read(daily.current(), "series/price.json").get("points", [])
        series["seller_exhaustion"] = exhaustion(series["supply_in_profit_share"], closes)
        series.update(day=str(now.date()), checked=now.timestamp(), source="https://bitview.space/")
        atomic(PATH, json.dumps(series, allow_nan=False).encode())
        return series


def bottom_values(data, day):
    end = date.fromisoformat(day)
    readings = [data.get("sopr_24h", {}).get(str(end-i*DAY)) for i in range(7)]
    return data.get("supply_in_loss_share", {}).get(day), mean(readings) if None not in readings else None


def fill_recovery(row, day, data, lag):
    used = []
    if row[5] is None and data.get("adjusted_sopr_24h", {}).get(day) is not None:
        row[5] = data["adjusted_sopr_24h"][day]
        used.append(5)
    if row[8] is None:
        profit = data.get("supply_in_profit", {})
        prior = str(date.fromisoformat(day)-lag*DAY)
        if profit.get(day) is not None and profit.get(prior) is not None:
            row[8] = profit[day]-profit[prior]
            used.append(8)
    return used
