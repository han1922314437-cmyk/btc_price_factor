"""Keep the last verified Alternative.me response for the local dashboard."""
import json
import os
from pathlib import Path
import tempfile
import time

CACHE = Path(__file__).resolve().parent.parent / "public/data/local/sentiment.json"
URL = "https://api.alternative.me/fng/?limit=1"


def refresh():
    import requests
    previous = 0
    if CACHE.exists():
        try:
            previous = int(json.loads(CACHE.read_text())["data"][0]["timestamp"])
        except (KeyError, ValueError, IndexError, TypeError):
            pass
    now = time.time()
    if 0 <= now - previous < 86400:
        return
    response = requests.get(URL, timeout=10)
    response.raise_for_status()
    payload = response.json()
    row = payload["data"][0]
    if (payload.get("metadata", {}).get("error") or not 0 <= int(row["value"]) <= 100
            or not 0 < int(row["timestamp"]) <= now
            or previous <= now and int(row["timestamp"]) < previous
            or row["value_classification"] not in
            ("Extreme Fear", "Fear", "Neutral", "Greed", "Extreme Greed")):
        raise ValueError("Invalid Alternative.me reading")
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile("w", dir=CACHE.parent, delete=False) as f:
        json.dump(payload, f)
    os.replace(f.name, CACHE)


if __name__ == "__main__":
    refresh()
