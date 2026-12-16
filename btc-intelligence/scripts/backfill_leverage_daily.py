"""Archive standalone daily observations and compare overlapping hourly windows."""
import datetime as dt
import json
import os
import sys
import tempfile
import time
from urllib.parse import urlencode

from local_leverage import COINALYZE, DAY, LIQ, OUTPUT, SCOPE, coinalyze_symbol, fetch, iso, valid


def candles(key, symbol, endpoint, start, stop):
    params = dict(symbols=symbol, interval='daily', to=stop//1000-1, convert_to_usd='true')
    params['from'] = start//1000
    payload = fetch(COINALYZE + endpoint + '?' + urlencode(params), {'api_key': key})
    rows = {}
    for series in payload:
        if series['symbol'] != symbol:
            raise ValueError('日线响应合约不匹配')
        for r in series['history']:
            t = r['t']*1000
            if t % DAY:
                raise ValueError('日线边界与 UTC 零点不一致')
            if start <= t < stop:
                rows[t] = r
    return rows


def main():
    key = os.getenv('COINALYZE_API_KEY', '').strip()
    if not key:
        sys.exit('此终端尚未配置 COINALYZE_API_KEY')
    symbol = coinalyze_symbol(key)
    print('OKX BTC-USDT-SWAP →', symbol)
    ref = {r['end_ms']-DAY:r for r in json.loads(OUTPUT.read_text())[LIQ]
           if r['source']=='Coinalyze / OKX' and valid(r['value'])}
    # Use bounded windows even across empty years; do not assume gaps imply inception.
    end = int(time.time()*1000)//DAY*DAY
    start = int(dt.datetime(2009,1,3,tzinfo=dt.timezone.utc).timestamp()*1000)
    rows = []
    while start < end:
        stop = min(start+365*DAY,end)
        liq = candles(key,symbol,'liquidation-history',start,stop)
        interest = candles(key,symbol,'open-interest-history',start-DAY,stop)
        for t in sorted(liq):
            top = liq[t].get('l')
            bottom = interest.get(t-DAY,{}).get('c')
            if valid(top) and valid(bottom) and bottom>0:
                rows.append(dict(end_ms=t+DAY,observation_at=iso(t+DAY),source='Coinalyze daily',
                                 coverage=SCOPE,symbol=symbol,numerator=top,
                                 denominator=bottom,value=100*top/bottom))
        start = stop
        time.sleep(3.2)
    if not rows:
        sys.exit('未取得可回填日线')
    for row in rows:
        hourly = ref.get(row['end_ms']-DAY)
        if hourly:
            row['hourly_comparison'] = {k:hourly[k] for k in ('numerator','denominator','value')}
    gaps = (rows[-1]['end_ms']-rows[0]['end_ms'])//DAY+1-len(rows)
    print('缺失统计日',gaps,'共同观测日',sum('hourly_comparison' in r for r in rows))
    with tempfile.NamedTemporaryFile('w',dir=OUTPUT.parent,delete=False) as f:
        json.dump(rows,f,allow_nan=False)
    os.replace(f.name,OUTPUT.with_name('leverage-daily.json'))
    print('日线有效天数',len(rows),'起止统计日',iso(rows[0]['end_ms']-DAY),iso(rows[-1]['end_ms']-DAY))


if __name__=='__main__':
    main()
