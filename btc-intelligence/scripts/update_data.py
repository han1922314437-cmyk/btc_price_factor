"""每日更新入口（手册第 9 节）。

- 按来源独立采集：某个来源失败，只影响依赖它的指标，其余指标照常更新。
- 失败的指标保留上一次成功的值，状态标为 stale；从未成功过的标为 unavailable。
- 失败不写 0、不写空值覆盖历史。
- 先写临时文件再替换，避免半写入。
- 时间记录为 UTC；页面按 UTC+8 显示。

用法：
  python3 scripts/update_data.py [--public public] [--dry-run]

退出码：0 = 至少一个来源成功（即使部分失败）；1 = 所有来源都失败，未写入任何内容。
"""
import argparse
import datetime as dt
import json
import os
import sys
import time

import requests

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from factors import calc  # noqa: E402
from factors import history as hist  # noqa: E402
from providers.coinbase import parse_daily_candles  # noqa: E402
from providers.defillama import parse_stablecoin_total  # noqa: E402
from providers.errors import ProviderError  # noqa: E402
from providers.fred import parse_fred_csv  # noqa: E402

TIMEOUT = 60  # FRED 从 GitHub 运行器访问较慢，30 秒常超时
UA = "btc-intelligence/1.0 (research dashboard)"
FRED_URL = "https://fred.stlouisfed.org/graph/fredgraph.csv?id={sid}&cosd={cosd}"
CB_URL = "https://api.exchange.coinbase.com/products/BTC-USD/candles"
DEFILLAMA_URL = "https://stablecoins.llama.fi/stablecoincharts/all"
FRED_IDS = ["M2SL", "WALCL", "WTREGEN", "RRPONTSYD", "DFII10", "DTWEXBGS"]
UNAVAILABLE_REASON = "尚未接入：数据源未通过条款或实测确认"
PENDING = [
    "mvrv", "realized_price", "duration_below_rp", "sth_mvrv", "supply_in_loss", "seller_exhaustion", "sopr", "lth_supply", "hash_ribbons", "hashrate", "puell",
    "funding_7d", "open_interest", "coinbase_premium", "spot_cvd",
    "exchange_netflow", "liquidations", "etf_flow_20d",
]
# 每个指标依赖的来源：coinbase / fred:<序列> / defillama
DEPENDS = {
    "us_m2_yoy": ["fred:M2SL"],
    "fed_net_liquidity": ["fred:WALCL", "fred:WTREGEN", "fred:RRPONTSYD"],
    "real_yield_10y": ["fred:DFII10"],
    "usd_broad": ["fred:DTWEXBGS"],
    "stablecoin_growth": ["defillama"],
    "ath_drawdown": ["coinbase"], "ma_200d": ["coinbase"], "mayer_multiple": ["coinbase"],
    "rsi_14": ["coinbase"], "rv_30d": ["coinbase"], "ma_200w": ["coinbase"],
}
SERIES_UNITS = {
    "price": "usd", "ath_drawdown": "percent", "ma_200d": "ratio", "mayer_multiple": "ratio",
    "rsi_14": "index", "rv_30d": "percent", "ma_200w": "ratio", "us_m2_yoy": "percent",
    "fed_net_liquidity": "usd_millions", "real_yield_10y": "percent", "usd_broad": "index_points",
    "stablecoin_growth": "percent",
}


def utc_now():
    return dt.datetime.now(dt.timezone.utc)


def iso_now():
    return utc_now().isoformat(timespec="seconds")


def get(url, params=None, retries=4):
    last = None
    for attempt in range(retries):
        try:
            r = requests.get(url, params=params, timeout=TIMEOUT, headers={"User-Agent": UA})
            if r.status_code == 429:
                time.sleep(int(r.headers.get("Retry-After", "5")))
                continue
            if r.status_code == 403:
                raise ProviderError("403 拒绝访问，不重试")
            r.raise_for_status()
            return r
        except ProviderError:
            raise
        except requests.RequestException as e:
            last = e
            time.sleep(2 ** attempt)
    raise ProviderError(f"请求失败：{last}")


def fetch_fred(sid, start="2015-01-01"):
    return parse_fred_csv(get(FRED_URL.format(sid=sid, cosd=start)).text, sid)


def fetch_coinbase_daily():
    """从 2015-07-20 起分段拉取日线（每段最多 300 根），只保留已完成的 UTC 日。"""
    start = dt.datetime(2015, 7, 20, tzinfo=dt.timezone.utc)
    end_limit = utc_now()
    rows, cur = [], start
    while cur < end_limit:
        nxt = min(cur + dt.timedelta(days=299), end_limit)
        params = {"granularity": 86400,
                  "start": cur.strftime("%Y-%m-%dT%H:%M:%SZ"),
                  "end": nxt.strftime("%Y-%m-%dT%H:%M:%SZ")}
        rows.extend(get(CB_URL, params=params).json())
        cur = nxt + dt.timedelta(days=1)
        time.sleep(0.4)
    candles = parse_daily_candles(rows)
    seen, uniq = set(), []
    for c in candles:
        if c["ts"] not in seen:
            seen.add(c["ts"])
            uniq.append(c)
    today = utc_now().strftime("%Y-%m-%d")
    return [c for c in uniq
            if dt.datetime.fromtimestamp(c["ts"], dt.timezone.utc).strftime("%Y-%m-%d") < today]


def backfill_ma200(series, series_dir):
    """只补图表起点后的 MA200，保留原价格序列和已有计算结果。"""
    prices = series["price"]
    start = dt.date.fromisoformat(prices[0][0])
    if start != dt.date(2015, 7, 20):
        return
    first = start - dt.timedelta(days=199)
    cutoff = (start + dt.timedelta(days=199)).isoformat()
    ratios = {}
    try:
        raw = get(CB_URL, params={"granularity": 86400,
                  "start": first.isoformat() + "T00:00:00Z",
                  "end": start.isoformat() + "T00:00:00Z"}, retries=1).json()
        closes = {dt.datetime.fromtimestamp(c["ts"], dt.timezone.utc).date(): c["close"]
                  for c in parse_daily_candles(raw)
                  if c["ts"] % 86400 == 0 and 0 < c["close"] < float("inf")}
        if closes.get(start, prices[0][1]) != prices[0][1]:
            raise ProviderError("Coinbase 起始日收盘价与本地不一致")
        run = []
        for i in range(199):
            value = closes.get(first + dt.timedelta(days=i))
            if value is None:
                run.clear()
            else:
                run.append(value)
        for i, (day, value) in enumerate(prices[:199]):
            if day != (start + dt.timedelta(days=i)).isoformat():
                break
            run.append(value)
            if len(run) >= 200:
                ratios[day] = round(value / calc.simple_ma(run, 200), 6)
        print(f"Coinbase MA200 本次可补算 {len(ratios)}/199 天")
    except (ProviderError, ValueError) as exc:
        print(f"::warning::Coinbase MA200 早期日线不可用，保留已有历史：{exc}")
    for name in ("ma_200d", "mayer_multiple"):
        old = load_json(os.path.join(series_dir, name + ".json")) or {}
        prefix = {d: v for d, v in old.get("points", []) if prices[0][0] <= d < cutoff}
        prefix.update(ratios)
        series[name] = [[d, prefix[d]] for d in sorted(prefix)] + [
            row for row in series[name] if row[0] >= cutoff]


def fetch_stablecoins():
    rows = parse_stablecoin_total(get(DEFILLAMA_URL).json())
    today = utc_now().strftime("%Y-%m-%d")
    return [(d, v) for d, v in rows if d < today]


def load_json(path):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def write_atomic(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=2)
        f.write("\n")
    os.replace(tmp, path)


def compute(fred, coin, stable, fetched):
    """只计算输入可用的部分。返回 (factors, price, series)。

    factors: {id: {value, observation_at, ...}}；series: {id: points}
    """
    factors, series = {}, {}

    def put(fid, value, obs, src, ma_price=None):
        if value is None:
            return
        entry = {"value": round(value, 6), "observation_at": obs,
                 "fetched_at": fetched, "source_id": src, "status": "fresh"}
        if ma_price is not None:
            entry["ma_price"] = round(ma_price, 2)  # 均线价格（USD），与比率分开展示
        factors[fid] = entry

    price = None
    if coin:
        closes = [c["close"] for c in coin]
        last_day = dt.datetime.fromtimestamp(coin[-1]["ts"], dt.timezone.utc).strftime("%Y-%m-%d")
        change24 = calc.growth_percent(closes[-1], closes[-2] if len(closes) >= 2 else None)
        ath = max(c["high"] for c in coin)
        price = {"value": round(closes[-1], 2), "unit": "usd",
                 "change_24h_percent": None if change24 is None else round(change24, 2),
                 "observation_at": last_day, "fetched_at": fetched,
                 "source_id": "coinbase", "status": "fresh"}
        put("ath_drawdown", calc.drawdown_percent(closes[-1], ath), last_day, "coinbase")
        ma200d = calc.simple_ma(closes, 200)
        put("ma_200d", ma200d and closes[-1] / ma200d, last_day, "coinbase", ma_price=ma200d)
        put("mayer_multiple", calc.mayer_multiple(closes[-1], ma200d), last_day, "coinbase")
        put("rsi_14", calc.rsi_wilder(closes, 14), last_day, "coinbase")
        put("rv_30d", calc.realized_vol_annual_percent(closes, 30), last_day, "coinbase")
        sundays = [c["close"] for c in coin
                   if dt.datetime.fromtimestamp(c["ts"], dt.timezone.utc).weekday() == 6]
        ma200w = calc.simple_ma(sundays, 200)
        put("ma_200w", ma200w and closes[-1] / ma200w, last_day, "coinbase", ma_price=ma200w)
        series["price"] = hist.price_series(coin)
        series.update(hist.daily_price_factors(coin))
        series["ma_200w"] = hist.ma_200w_series(coin)

    if fred:
        full = {sid: fred.get(sid, []) for sid in FRED_IDS}
        m2_day, m2_yoy = None, None
        if full["M2SL"]:
            from_last = [d for d, v in full["M2SL"] if v is not None]
            if from_last:
                m2_day = from_last[-1]
                m2_yoy = calc.yoy_percent(dict(full["M2SL"])[m2_day],
                                          dict(full["M2SL"]).get(
                                              f"{int(m2_day[:4]) - 1}{m2_day[4:]}"))
        put("us_m2_yoy", m2_yoy, m2_day, "fred")
        if all(full[s] for s in ("WALCL", "WTREGEN", "RRPONTSYD")):
            wal_day, wal_v = next(((d, v) for d, v in reversed(full["WALCL"]) if v is not None),
                                  (None, None))
            if wal_day:
                tga = hist._asof(full["WTREGEN"], wal_day)
                rrp = hist._asof(full["RRPONTSYD"], wal_day)
                put("fed_net_liquidity", calc.fed_net_liquidity(wal_v, tga, rrp), wal_day, "fred")
        for fid, sid in (("real_yield_10y", "DFII10"), ("usd_broad", "DTWEXBGS")):
            pts = [(d, v) for d, v in full[sid] if v is not None]
            if pts:
                put(fid, pts[-1][1], pts[-1][0], "fred")
        fs = hist.fred_series(full)
        for fid in ("us_m2_yoy", "fed_net_liquidity", "real_yield_10y", "usd_broad"):
            if fid in factors:
                series[fid] = fs[fid]

    if stable:
        sc_day, sc_v = stable[-1]
        past_day = (dt.datetime.strptime(sc_day, "%Y-%m-%d") - dt.timedelta(days=30)).strftime("%Y-%m-%d")
        dict_sc = dict(stable)
        put("stablecoin_growth", calc.growth_percent(sc_v, dict_sc.get(past_day)), sc_day, "defillama")
        if "stablecoin_growth" in factors:
            series["stablecoin_growth"] = hist.stablecoin_series(stable)

    return factors, price, series


def merge(prev_latest, factors, price, series_ok_ids, failed_depends):
    """合并：本次成功的用新值；失败的沿用上次成功值并标记 stale；其余 unavailable。"""
    prev_f = (prev_latest or {}).get("factors", {}) or {}
    prev_price = (prev_latest or {}).get("btc_price")
    out_f = {}
    with open(os.path.join(HERE, "..", "config", "factors.json"), encoding="utf-8") as f:
        all_ids = [x["id"] for x in json.load(f)["factors"]]
    for fid in all_ids:
        if fid in factors:
            out_f[fid] = factors[fid]
        elif fid in failed_depends and prev_f.get(fid, {}).get("value") is not None:
            entry = dict(prev_f[fid])
            entry["status"] = "stale"
            entry["reason"] = "本次数据源失败，显示上次成功值"
            out_f[fid] = entry
        else:
            out_f[fid] = {"value": None, "status": "unavailable",
                          "reason": UNAVAILABLE_REASON if fid in PENDING else "等待首次成功抓取"}
    if price is None and prev_price:
        price = dict(prev_price)
        price["status"] = "stale"
    return {"schema_version": "1.0", "btc_price": price, "factors": out_f}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--public", default=os.path.join(os.path.dirname(HERE), "public"))
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    data_dir = os.path.join(args.public, "data")
    prev_latest = load_json(os.path.join(data_dir, "latest.json"))
    prev_manifest = load_json(os.path.join(data_dir, "manifest.json")) or {}
    prev_sources = prev_manifest.get("sources", {})
    now = iso_now()

    sources, errors = {}, {}

    def record(sid, ok, err=None):
        s = prev_sources.get(sid, {})
        sources[sid] = {"ok": ok,
                        "last_success_at": now if ok else s.get("last_success_at"),
                        "last_error": None if ok else err}
        if not ok:
            errors[sid] = err
            print(f"::warning::{sid} 失败：{err}")

    fred, failed = {}, set()
    for sid in FRED_IDS:
        try:
            fred[sid] = fetch_fred(sid)
            record("fred:" + sid, True)
        except ProviderError as e:
            failed.add("fred:" + sid)
            record("fred:" + sid, False, str(e))
    coin = None
    try:
        coin = fetch_coinbase_daily()
        record("coinbase", True)
    except ProviderError as e:
        failed.add("coinbase")
        record("coinbase", False, str(e))
    stable = None
    try:
        stable = fetch_stablecoins()
        record("defillama", True)
    except ProviderError as e:
        failed.add("defillama")
        record("defillama", False, str(e))

    if not fred and coin is None and stable is None:
        print("所有数据源均失败，未写入任何内容。", errors)
        return 1

    factors, price, series = compute(fred or None, coin, stable, now)

    # 依赖失败的指标：沿用上次成功值
    failed_ids = set()
    for fid, deps in DEPENDS.items():
        if any(d in failed for d in deps) or (
                any(d.startswith("fred:") for d in deps) and not fred):
            failed_ids.add(fid)
    if coin is None:
        failed_ids.update(["ath_drawdown", "ma_200d", "mayer_multiple", "rsi_14", "rv_30d", "ma_200w"])

    latest = merge(prev_latest, factors, price, set(series.keys()), failed_ids)

    # 历史序列：只覆盖本次计算成功的序列，其余保留旧文件
    series_dir = os.path.join(data_dir, "series")
    if series.get("price"):
        backfill_ma200(series, series_dir)
    written = []
    for sid, pts in series.items():
        if sid in SERIES_UNITS:
            if not args.dry_run:
                write_atomic(os.path.join(series_dir, sid + ".json"),
                             {"id": sid, "unit": SERIES_UNITS[sid], "points": pts})
            written.append(sid)

    ok_count = sum(1 for f in latest["factors"].values() if f.get("value") is not None)
    stale_count = sum(1 for f in latest["factors"].values() if f.get("status") == "stale")
    manifest = {
        "schema_version": "1.0",
        "generated_at": now,
        "timezone_display": "UTC+8",
        "status": "ok" if not errors else "partial",
        "status_reason_zh": ("全部数据源本次更新成功" if not errors
                             else f"{len(errors)} 个数据源本次失败，相关指标显示上次成功值"),
        "coverage": {
            "btc_price": {"history_start": "2015-07-20",
                          "history_end": (latest["btc_price"] or {}).get("observation_at")},
            "factors_available": ok_count,
            "factors_stale": stale_count,
            "factors_total": 28,
            "series_written": written,
        },
        "sources": sources,
        "errors": errors,
    }

    if args.dry_run:
        print(json.dumps({"ok": ok_count, "stale": stale_count, "errors": errors}, ensure_ascii=False))
        return 0

    write_atomic(os.path.join(data_dir, "latest.json"), latest)
    write_atomic(os.path.join(data_dir, "manifest.json"), manifest)
    print(f"已写入：{ok_count} 项可用，{stale_count} 项沿用上次值，失败来源 {len(errors)} 个，"
          f"历史序列 {len(written)} 个")
    return 0


if __name__ == "__main__":
    sys.exit(main())
