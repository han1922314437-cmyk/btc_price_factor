"""Refresh private market structure observations. Run with python3 scripts/local_leverage.py."""
import datetime as dt
import json
import math
import os
import tempfile
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'public/data/local/leverage.json'
COINALYZE = 'https://api.coinalyze.net/v1/'
SCOPE = 'OKX:BTC-USDT-SWAP'
HOUR = 3600000
DAY = 24 * HOUR
LIQ = 'long_liquidation_intensity'
RATIO = 'oi_market_cap_ratio'
OI_URL = 'https://www.okx.com/api/v5/rubik/stat/contracts/open-interest-history?instId=BTC-USDT-SWAP&period=1H&limit=100'
CAP_URL = 'https://api.coingecko.com/api/v3/coins/bitcoin/market_chart?vs_currency=usd&days=365&interval=daily'


def iso(ms):
    return dt.datetime.fromtimestamp(ms / 1000, dt.timezone.utc).isoformat().replace('+00:00', 'Z')


def valid(value):
    return isinstance(value, (int, float)) and math.isfinite(value) and value >= 0


def ratio(top, bottom):
    if valid(top) and valid(bottom) and bottom > 0:
        return 100 * top / bottom


def liquidation(end, scopes, oi, buckets):
    """Keys are (instrument, UTC end milliseconds). Only confirmed USD long buckets qualify."""
    amounts, starts = [], []
    for scope in scopes:
        starts.append(oi.get((scope, end-DAY)))
        for hour in range(24):
            bucket = buckets.get((scope, end-hour*HOUR), {})
            amount = bucket.get('long_usd')
            if bucket.get('complete') is not True or not valid(amount):
                amount = None
            amounts.append(amount)
    bottom = sum(starts) if starts and all(valid(v) and v > 0 for v in starts) else None
    top = sum(amounts) if amounts and all(valid(v) for v in amounts) else None
    missing = []
    if top is None:
        missing.append(f'同范围完整多头强平小时桶 {sum(valid(v) for v in amounts)}/{len(amounts)}')
    if bottom is None:
        missing.append('缺少有效的期初美元 OI')
    return dict(numerator=top, denominator=bottom, value=ratio(top, bottom), reason='；'.join(missing))


def percentile(end, records):
    current = records[end]
    past = [records.get(end-i*DAY, {}) for i in range(1, 366)]
    values = [r['value'] for r in past if r.get('coverage') == current['coverage'] and valid(r.get('value'))]
    return (100 * sum(v <= current['value'] for v in values)/365
            if valid(current['value']) and len(values) == 365 else None), len(values)


def fetch(url, headers=None):
    req = urllib.request.Request(url, headers={'User-Agent': 'BTC-Intelligence/1.0', **(headers or {})})
    with urllib.request.urlopen(req, timeout=20) as response:
        return json.load(response)


def coinalyze_symbol(key):
    headers = {'api_key': key}
    exchanges = fetch(COINALYZE + 'exchanges', headers)
    codes = {e['code'] for e in exchanges if e['name'].upper() in ('OKX', 'OKEX')}
    markets = fetch(COINALYZE + 'future-markets', headers)
    symbols = [m['symbol'] for m in markets if m['exchange'] in codes
               and m['symbol_on_exchange'] == 'BTC-USDT-SWAP' and m['is_perpetual'] is True]
    if len(symbols) != 1:
        raise ValueError('Coinalyze 未找到唯一匹配的 OKX BTC-USDT 永续合约')
    return symbols[0]


def coinalyze_hours(key, start, end):
    symbol = coinalyze_symbol(key)
    headers = {'api_key': key}
    query = urllib.parse.urlencode({'symbols': symbol, 'interval': '1hour',
                                   'from': start//1000, 'to': end//1000-1, 'convert_to_usd': 'true'})
    payload = fetch(COINALYZE + 'liquidation-history?' + query, headers)
    rows = []
    for group in payload:
        if group['symbol'] != symbol:
            continue
        for candle in group['history']:
            t = candle['t'] * 1000
            if start <= t < end and t % HOUR == 0 and valid(candle.get('l')):
                rows.append(dict(scope=SCOPE, end_ms=t+HOUR, complete=True, long_usd=candle['l']))
    return rows


def refresh(oi_payload, cap_payload, hourly, now, previous, issue=None):
    # OKX labels each hour by its opening time, but reports its last OI.
    oi = {(SCOPE, int(row[0]) + HOUR): float(row[3]) for row in oi_payload['data']
          if int(row[0]) + HOUR <= now}
    if str(oi_payload.get('code')) != '0' or not oi:
        raise ValueError('OKX 未返回有效持仓快照')
    caps = dict(cap_payload.get('market_caps', []))
    buckets = {(r['scope'], r['end_ms']): r for r in hourly}
    prices = dict(cap_payload.get("prices", []))
    result = {}
    for key in (LIQ, RATIO):
        rows = {r['end_ms']: r for r in previous.get(key, []) if r.get('oi_time_basis') == 'hour_close' and (key != LIQ or r.get('source') == 'Coinalyze / OKX')}
        for end in range(min(t for _, t in oi)//DAY*DAY, now//DAY*DAY+1, DAY):
            if key == LIQ:
                row = liquidation(end, [SCOPE], oi, buckets)
                if issue and end in rows and valid(rows[end].get('value')):
                    continue
                if issue:
                    row['reason'] = issue + '；' + row['reason']
            else:
                top, bottom = oi.get((SCOPE, end)), caps.get(end)
                row = dict(numerator=top, denominator=bottom, value=ratio(top, bottom),
                           reason='' if ratio(top, bottom) is not None else '缺少同时点美元 OI 或 BTC 美元市值')
            if end in rows and (SCOPE, end if key == RATIO else end-DAY) not in oi:
                continue
            row.update(oi_time_basis='hour_close', unit='USD', source='Coinalyze / OKX' if key == LIQ else 'OKX / CoinGecko', end_ms=end, observation_at=iso(end), coverage=SCOPE, fetched_at=iso(now))
            if key == RATIO:
                row['btc_price_usd'] = prices.get(end, rows.get(end, {}).get('btc_price_usd'))
                if bottom is None and valid(rows.get(end, {}).get('value')):
                    continue
            rows[end] = row
        if key == LIQ:
            for end, row in rows.items():
                row['percentile'], row['samples'] = percentile(end, rows)
        result[key] = [rows[t] for t in sorted(rows)]
    return result


def oi_history():
    """Page backwards until the endpoint stops returning older hourly buckets."""
    rows = {}
    url = OI_URL
    while True:
        page = fetch(url)
        if str(page.get('code')) != '0':
            raise ValueError('OKX 历史持仓请求失败')
        batch = {int(r[0]): r for r in page['data']}
        if not batch or (rows and min(batch) >= min(rows)):
            break
        rows.update(batch)
        url = OI_URL + '&end=' + str(min(rows)-1)
    return {'code': '0', 'data': list(rows.values())}


def main():
    now = int(dt.datetime.now(dt.timezone.utc).timestamp()*1000)
    oi = oi_history()
    try:
        caps = fetch(CAP_URL)
    except OSError:
        caps = {}
    previous = json.loads(OUTPUT.read_text()) if OUTPUT.exists() else {}
    key = os.getenv('COINALYZE_API_KEY', '').strip()
    hourly, issue = [], None
    if key:
        try:
            hourly = coinalyze_hours(key, min(int(r[0]) for r in oi['data'])//DAY*DAY-DAY, now//DAY*DAY)
        except (OSError, ValueError, KeyError) as exc:
            issue = f'Coinalyze 数据读取失败（{getattr(exc, "code", None) or type(exc).__name__}）'
            if isinstance(exc, ValueError) and str(exc).startswith('Coinalyze 未找到'):
                issue = str(exc)
    else:
        issue = '尚未配置 COINALYZE_API_KEY'
    if not caps and previous:
        caps = {'market_caps': [(r['end_ms'], r['denominator']) for r in previous[RATIO]]}
    data = refresh(oi, caps, hourly, now, previous, issue)
    OUTPUT.parent.mkdir(exist_ok=True, parents=True)
    with tempfile.NamedTemporaryFile('w', dir=OUTPUT.parent, delete=False) as tmp:
        json.dump(data, tmp, ensure_ascii=False, allow_nan=False)
    os.replace(tmp.name, OUTPUT)


if __name__ == '__main__':
    main()
