"""Backfill the OKX BTC-USDT perpetual OI-to-market-cap ratio at UTC midnight."""
import argparse
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
from statistics import median
from tempfile import NamedTemporaryFile

DAY_MS = 86_400_000
DAY = timedelta(days=1)
SCOPE = "OKX:BTC-USDT-SWAP"
ROOT = Path(__file__).resolve().parent.parent / "public/data/local"
FACTOR = "oi_market_cap_ratio"


def build(archive, cap_data, reference):
    # Coinalyze's denominator is the OI at the beginning of the liquidation window.
    interest = {
        row["end_ms"] - DAY_MS: row["denominator"]
        for row in archive
        if row.get("coverage") == SCOPE and row.get("source") == "Coinalyze daily"
        and row.get("denominator", 0) > 0
    }
    # Coin Metrics' 1d observations are labeled by the UTC day ending at the snapshot.
    caps = {
        int((datetime.fromisoformat(row["time"][:10]).replace(tzinfo=timezone.utc) + DAY).timestamp() * 1000):
        float(row["CapMrktCurUSD"])
        for row in cap_data if row.get("asset") == "btc" and row.get("CapMrktCurUSD")
    }
    fetched = datetime.now(timezone.utc).isoformat()
    rows = {}
    for end in sorted(interest.keys() & caps.keys()):
        cap = caps[end]
        if cap <= 0:
            continue
        oi = interest[end]
        rows[end] = {
            "end_ms": end, "observation_at": datetime.fromtimestamp(end / 1000, timezone.utc).isoformat(),
            "source": "Coinalyze / Coin Metrics", "coverage": SCOPE, "unit": "USD",
            "oi_time_basis": "utc_midnight", "numerator": oi, "denominator": cap,
            "value": 100 * oi / cap, "fetched_at": fetched,
        }
    differences = [
        abs(rows[r["end_ms"]]["value"] / r["value"] - 1)
        for r in reference
        if r.get("coverage") == SCOPE and r.get("value", 0) and r["end_ms"] in rows
    ]
    if len(differences) < 30 or median(differences) > 0.005:
        raise ValueError("Overlap could not confirm time alignment with OKX / CoinGecko")
    print(f"{len(differences)} overlap days, median relative difference {median(differences):.4%}")
    return list(rows.values())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("caps", type=Path, help="Coin Metrics community asset-metrics JSON with CapMrktCurUSD")
    args = parser.parse_args()
    cap_data = json.loads(args.caps.read_text())
    if cap_data.get("next_page_url"):
        raise ValueError("Coin Metrics response is paginated; combine all requested pages first")
    archive = json.loads((ROOT / "leverage-daily.json").read_text())
    reference = json.loads((ROOT / "leverage.json").read_text())[FACTOR]
    rows = build(archive, cap_data["data"], reference)
    target = ROOT / "oi-market-cap-history.json"
    with NamedTemporaryFile("w", dir=target.parent, delete=False) as file:
        json.dump(rows, file, allow_nan=False)
    Path(file.name).replace(target)
    print(len(rows), rows[0]["observation_at"], rows[-1]["observation_at"])


if __name__ == "__main__":
    main()
