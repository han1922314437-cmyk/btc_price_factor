"""Refresh public daily outputs separately from the Git checkout and local-only data."""
import datetime as dt
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import threading
import time

ROOT = Path(__file__).resolve().parent
BASE = ROOT.parent / "public" / "data"
CACHE = ROOT / ".daily"


def current():
    link = CACHE / "current"
    return link.resolve() if link.is_dir() else BASE


def read(folder, name):
    file = folder / name
    return json.loads(file.read_text()) if file.exists() else {}


def due(folder):
    now = dt.datetime.now(dt.timezone.utc)
    day = (now.date() - dt.timedelta(days=1)).isoformat()
    manifest = read(folder, "manifest.json")
    quote = read(folder, "latest.json").get("btc_price") or {}
    return (quote.get("observation_at", "") < day or
            manifest.get("generated_at", "")[:10] != now.date().isoformat() or
            bool(manifest.get("errors")))


def python_for_update():
    python = ROOT / ".venv/bin/python"
    if not python.exists():
        subprocess.run([sys.executable, "-m", "venv", str(ROOT / ".venv")], check=True)
    if subprocess.run([str(python), "-c", "import requests"], stderr=subprocess.DEVNULL).returncode:
        subprocess.run([str(python), "-m", "pip", "install", "--disable-pip-version-check",
                        "requests>=2.31,<3"], check=True, timeout=150)
    return str(python)


def refresh():
    import fcntl
    CACHE.mkdir(exist_ok=True)
    with (CACHE / "lock").open("w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        old = current()
        if not due(old):
            return
        python = python_for_update()
        print("后台更新日线与研究指标…", flush=True)
        with tempfile.TemporaryDirectory(dir=CACHE) as tmp:
            data = Path(tmp) / "data"
            data.mkdir()
            for name in ("latest.json", "manifest.json"):
                if (old / name).exists():
                    shutil.copy2(old / name, data / name)
            if (old / "series").exists():
                shutil.copytree(old / "series", data / "series")
            subprocess.run([python, str(ROOT.parent / "scripts/update_data.py"),
                            "--public", tmp], check=True, timeout=1200)
            previous = read(old, "latest.json").get("btc_price") or {}
            new = read(data, "latest.json").get("btc_price") or {}
            if new.get("observation_at", "") < previous.get("observation_at", ""):
                raise ValueError("日线日期倒退，保留已有数据")
            if new:
                rows = read(data, "series/price.json")["points"]
                if rows[-1] != [new["observation_at"], new["value"]]:
                    raise ValueError("日线与最新读数不匹配")
            # Readers see the previous complete snapshot until the link switches.
            dest = CACHE / ("snapshot-" + str(time.time_ns()))
            data.rename(dest)
            link = CACHE / "next"
            if link.is_symlink():
                link.unlink()
            link.symlink_to(dest.name)
            os.replace(link, CACHE / "current")
            for folder in CACHE.glob("snapshot-*"):
                if folder not in (dest, old):
                    shutil.rmtree(folder)


def next_check(folder):
    """Retry missing closes after five minutes; check again just after UTC rollover."""
    now = dt.datetime.now(dt.timezone.utc)
    yesterday = (now.date() - dt.timedelta(days=1)).isoformat()
    quote = read(folder, "latest.json").get("btc_price") or {}
    if (quote.get("observation_at") or "") < yesterday:
        return 300
    tomorrow = (now + dt.timedelta(days=1)).replace(hour=0, minute=2, second=0)
    return min(3600, (tomorrow - now).total_seconds())


def loop():
    while True:
        try:
            subprocess.run([python_for_update(), str(ROOT / "sentiment_cache.py")],
                           check=True, timeout=30)
        except Exception as exc:
            print(f"情绪指数更新失败，保留上次读数。{exc}", flush=True)
        try:
            refresh()
        except BlockingIOError:
            pass
        except Exception as exc:
            print(f"日线更新未完成，保留上次数据。{exc}", flush=True)
        try:
            subprocess.run([python_for_update(), str(ROOT / "coinmetrics_price.py")],
                           check=True, timeout=60)
        except Exception as exc:
            print(f"首页实现价格未更新，保留上次数据。{exc}", flush=True)
        try:
            subprocess.run([python_for_update(), str(ROOT / "bottom_history.py")], check=True, timeout=200)
        except Exception as exc:
            print(f"底部分析未更新，保留上次数据。{exc}", flush=True)
        try:
            subprocess.run([python_for_update(), str(ROOT / "recovery.py")], check=True, timeout=420)
        except Exception as exc:
            print(f"复苏研究刷新失败，保留上次数据。{exc}", flush=True)
        try:
            delay = next_check(current())
        except (ValueError, OSError):
            delay = 300
        time.sleep(delay)


def start():
    threading.Thread(target=loop, daemon=True).start()
