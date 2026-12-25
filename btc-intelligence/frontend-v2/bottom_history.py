"""Build the bottom study locally. Archive data never enters the static export."""
import csv
import json
import os
import tempfile
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from statistics import mean
from coinmetrics_price import URL, TARGET

CACHE = Path(__file__).resolve().parent / ".daily/bottom"
OUTPUT = TARGET.with_name("bottom_history.json")
ARCHIVES = {
    "loss": "mgebele/eth_daily_price_change_pred/HEAD/data/Glassnode_data/Glassnode_Data_Tier2/126_BTC_Daily/supply_loss_sum.csv",
    "mid": "hazemkya/BitDictor/HEAD/data/Json_data/sopr-btc-24h.json",
    "extra": "sbendre06/Supervised-Learning-BTC-Price-Direction/HEAD/Pricing Models/Past Data Analysis/ Data/SOPR.csv",
    "late": "ethanhunthere/novrix/HEAD/public/data/onchain/supply-loss.json",
    "lateS": "ethanhunthere/novrix/HEAD/public/data/onchain/sopr.json",
}
DAY = timedelta(days=1)


def atomic(path, content):
    path.parent.mkdir(exist_ok=True, parents=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        f.write(content)
    os.replace(f.name, path)


def history():
    import requests
    for key, url in ARCHIVES.items():
        if not (CACHE / key).exists():
            r = requests.get("https://raw.githubusercontent.com/" + url, timeout=30)
            r.raise_for_status()
            atomic(CACHE / key, r.content)
    today = datetime.now(timezone.utc).date()
    path = CACHE / "live"
    rows = json.loads(path.read_bytes())["data"] if path.exists() else []
    if not rows or rows[-1]["time"][:10] < str(today - DAY):
        try:
            r = requests.get(URL, params=dict(assets="btc", metrics="PriceUSD,CapMVRVCur,SplyCur",
                                              frequency="1d", page_size=10000), timeout=30)
            r.raise_for_status()
            new = r.json()["data"]
            if len(new) >= len(rows) and new and new[-1]["time"][:10] >= str(today - DAY):
                atomic(path, r.content)
                rows = new
        except requests.RequestException:
            if not rows:
                raise
    return {r["time"][:10]: r for r in rows if r.get("PriceUSD") and r["time"][:10] < str(today)}


def local(name):
    path = TARGET.with_name(name + ".json")
    return dict(json.loads(path.read_text())["points"]) if path.exists() else {}


def read_csv(key):
    with (CACHE / key).open() as f:
        rows = csv.reader(f)
        next(rows)
        return {t[:10]: float(v) for t, v in rows if v}


def late(key):
    return {r["time"][:10]: r["value"] for r in json.loads((CACHE / key).read_text())["data"]
            if r.get("value") is not None}


def calculate(cm, loss, sopr, fallback=None):
    import bitview
    used = {"sopr7": [], "loss": []}
    start = date.fromisoformat(min(cm))
    days = (date.fromisoformat(max(cm)) - start).days + 1
    data, events = [], []
    previous, triggered = None, False
    for i in range(days):
        day = start + i * DAY
        key = str(day)
        row = cm.get(key, {})
        price = float(row["PriceUSD"]) if row.get("PriceUSD") else None
        m = float(row["CapMVRVCur"]) if row.get("CapMVRVCur") else None
        window = [sopr.get(str(day - j * DAY)) for j in range(7)]
        avg = mean(window) if None not in window else None
        share = loss.get(key)
        if fallback and (share is None or avg is None):
            alt_loss, alt_avg = bitview.bottom_values(fallback, key)
            if share is None and alt_loss is not None:
                share = alt_loss
                used["loss"].append(key)
            if avg is None and alt_avg is not None:
                avg = alt_avg
                used["sopr7"].append(key)
        flags = -1
        if None not in (share, avg, m, price):
            flags = int(share >= 50) + 2 * (avg < .98) + 4 * (m < .8)
        if share is not None and avg is not None and share >= 50 and avg < .98:
            if previous is None or i - previous > 30:
                triggered = False
            previous = i
            if flags == 7 and not triggered:
                events.append(i)
                triggered = True
        data.append([price, share, avg, m, flags])
    return dict(start=str(start), data=data, events=events, bitview=used)


def supplement_loss(cm, loss):
    import requests
    path = CACHE / "recent_loss"
    rows = json.loads(path.read_bytes()) if path.exists() else []
    if max(loss, default="") < max(cm) and max((r["d"] for r in rows), default="") < max(cm):
        try:
            response = requests.get("https://bitcoin-data.com/v1/supply-loss", timeout=15)
            response.raise_for_status()
            new = response.json()
            if isinstance(new, list) and new and all(isinstance(r, dict) and "d" in r and "supplyLossBtc" in r for r in new):
                rows = list({r["d"]: r for r in rows + new}.values())
                atomic(path, json.dumps(rows).encode())
        except (requests.RequestException, ValueError):
            pass
    for row in rows:
        day = row["d"]
        total = float(cm.get(day, {}).get("SplyCur") or 0)
        value = row.get("supplyLossBtc")
        if total > 0 and isinstance(value, (int, float)) and 0 <= value <= total:
            loss.setdefault(day, 100 * value / total)

    archive = CACHE / "720b5cdcb426d29ec4f75e26b8fc101f990f9f53"
    if not archive.exists():
        response = requests.get("https://raw.githubusercontent.com/bgeometrics/bgeometrics.github.io/"
                                + archive.name + "/files/profit_loss.csv", timeout=20)
        response.raise_for_status()
        atomic(archive, response.content)
    estimated = set()
    with archive.open() as f:
        for row in csv.DictReader(f):
            day = row["d"]
            if day in loss or day not in cm or not row["profit_loss"]:
                continue
            profit = float(row["profit_loss"])
            if 0 <= profit <= 100:
                loss[day] = round(100 - profit, 2)
                estimated.add(day)
    return estimated


def supplement_sopr(sopr):
    """Use only published daily readings, retaining the local series on overlap."""
    import requests
    from math import isfinite

    path = CACHE / "recent_sopr"
    cache = json.loads(path.read_bytes()) if path.exists() else []
    today = datetime.now(timezone.utc).date()
    if not path.exists() or datetime.fromtimestamp(path.stat().st_mtime, timezone.utc).date() < today:
        try:
            response = requests.get("https://bitcoin-data.com/v1/sopr", timeout=15)
            response.raise_for_status()
            readings = response.json()
            if isinstance(readings, list) and readings:
                merged = {row["d"]: row for row in cache}
                for row in readings:
                    day, value = date.fromisoformat(row["d"]), float(row["sopr"])
                    if day < today and isfinite(value) and value > 0:
                        merged[str(day)] = {"d": str(day), "sopr": value}
                cache = list(merged.values())
                atomic(path, json.dumps(cache).encode())
        except (requests.RequestException, ValueError, KeyError, TypeError) as exc:
            print("SOPR 更新失败，保留已发布数据", exc)
    for row in cache:
        day, value = row["d"], float(row["sopr"])
        if day < str(today) and isfinite(value) and value > 0:
            sopr.setdefault(day, value)


def refresh():
    cm = history()
    supply = late("late")
    supply.update(read_csv("loss"))
    loss = {t: 100 * v / float(cm[t]["SplyCur"]) for t, v in supply.items()
            if cm.get(t, {}).get("SplyCur")}
    sopr = late("lateS")
    sopr.update(read_csv("extra"))
    sopr.update({r["t"][:10]: r["v"] for r in json.loads((CACHE / "mid").read_text()) if r["v"]})
    for series, name in [(loss, "supply_in_loss"), (sopr, "sopr")]:
        for t, v in local(name).items():
            if v is not None and (t > "2026-05-23" or t not in series):
                series[t] = v
    supplement_sopr(sopr)
    estimated = supplement_loss(cm, loss)
    import bitview
    result = calculate(cm, loss, sopr, bitview.load())
    for day in estimated:
        i = (date.fromisoformat(day) - date.fromisoformat(result["start"])).days
        result["data"][i].append("estimate")
    if len(result["data"]) < 4000:
        raise ValueError("历史覆盖不足")
    atomic(OUTPUT, json.dumps(result, allow_nan=False, separators=(",", ":")).encode())
    print(result["start"], max(cm), [str(date.fromisoformat(result["start"]) + DAY*i)
                                     for i in result["events"]])


if __name__ == "__main__":
    refresh()
