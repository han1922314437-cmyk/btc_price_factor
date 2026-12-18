"""Build the private OKX BTC-USDT daily CVD series from official trade ZIPs."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
import json
from pathlib import Path
import subprocess

FIRST_ARCHIVE = date(2021, 9, 1)
EPOCH = date(1970, 1, 1)
DAY = timedelta(days=1)
BASE = "https://static.okx.com/cdn/okex/traderecords/trades/daily"
# Reduce the decompressed CSV as a stream. Public files are named by UTC+8 day.
AGGREGATE = r'''
BEGIN { FS="," }
NR == 1 && /^instrument_name,trade_id,side,price,size,created_time/ { next }
{
    side=toupper($3);
    if ($1!="BTC-USDT" || (side!="BUY" && side!="SELL") || $5+0<=0 || $6+0<1.6e12) {
        bad++; next
    }
    day=int($6/86400000);
    count[day]++;
    net[day]+=(side=="BUY" ? 1 : -1)*$5
}
END {
    if (bad) exit 9;
    for (day in count) printf "%d %.10f %d\n", day, net[day], count[day]
}
'''

def dates(start, end):
    for offset in range((end-start).days+1):
        yield start+offset*DAY

def atomic_json(destination, data):
    temp = destination.with_suffix(".tmp")
    temp.write_text(json.dumps(data, ensure_ascii=False))
    temp.replace(destination)

def download(archive_day, cache):
    name = archive_day.isoformat()
    reduced = cache / f"{name}.json"
    if reduced.exists():
        return
    archive = cache / f"{name}.zip"
    try:
        url = f"{BASE}/{archive_day:%Y%m%d}/BTC-USDT-trades-{name}.zip"
        subprocess.run(["curl", "-fsSL", "--retry", "2", "--max-time", "95", url,
                        "-o", str(archive)], check=True, capture_output=True)
        with subprocess.Popen(["unzip", "-p", str(archive)], stdout=subprocess.PIPE) as source:
            result = subprocess.run(["awk", AGGREGATE], stdin=source.stdout,
                                    capture_output=True, text=True)
            source.stdout.close()
            if source.wait() or result.returncode:
                raise ValueError("ZIP or CSV failed validation")
        aggregates = [
            (int(index), float(net), int(count))
            for index, net, count in (line.split() for line in result.stdout.splitlines())
        ]
        expected = (archive_day-EPOCH).days
        if {index for index, _, _ in aggregates} != {expected-1, expected}:
            raise ValueError("archive does not cover both expected UTC dates")
        atomic_json(reduced, aggregates)
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        print(f"{name}: {error}", flush=True)
    finally:
        archive.unlink(missing_ok=True)

def publish(cache, through, output):
    by_archive = {}
    for path in cache.glob("*.json"):
        try:
            by_archive[date.fromisoformat(path.stem)] = {
                index: net for index, net, _ in json.loads(path.read_text())
            }
        except (OSError, ValueError):
            continue
    if not by_archive:
        raise ValueError("No validated archives to publish")
    cumulative = 0.0
    points = []
    for utc_day in dates(FIRST_ARCHIVE, min(through, max(by_archive)-DAY)):
        index = (utc_day-EPOCH).days
        left = by_archive.get(utc_day, {}).get(index)
        right = by_archive.get(utc_day+DAY, {}).get(index)
        value = None
        if left is None or right is None:
            cumulative = 0.0
        else:
            cumulative += left+right
            value = round(cumulative, 4)
        points.append([utc_day.isoformat(), value])
    valid = [point for point in points if point[1] is not None]
    if not valid:
        raise ValueError("No complete UTC trading day found")
    output.parent.mkdir(parents=True, exist_ok=True)
    atomic_json(output, {
        "id": "spot_cvd_history", "unit": "btc", "private": True,
        "source": "OKX BTC-USDT spot trades UTC", "points": points,
    })
    print(f"{valid[0][0]} to {valid[-1][0]}: {len(valid)} valid, {len(points)-len(valid)} missing")

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--through", type=date.fromisoformat, required=True)
    parser.add_argument("--cache", type=Path, default=Path("/private/tmp/btc-okx-daily"))
    parser.add_argument("--output", type=Path,
                        default=Path("public/data/local/series/spot_cvd_history.json"))
    parser.add_argument("--workers", type=int, default=12)
    parser.add_argument("--summarize-only", action="store_true")
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    if not args.summarize_only:
        with ThreadPoolExecutor(max_workers=args.workers) as pool:
            for count, _ in enumerate(pool.map(lambda d: download(d, args.cache),
                                               dates(FIRST_ARCHIVE, args.through+DAY)), 1):
                if count % 75 == 0:
                    print(f"{count} archives checked", flush=True)
    publish(args.cache, args.through, args.output)

if __name__ == "__main__":
    main()
