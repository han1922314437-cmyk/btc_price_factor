"""Local UTC daily study. Only the configuration and code enter the static export."""
import base64
import io
import struct
import csv
import json
import math
import time
from datetime import date, datetime, timezone, timedelta
from pathlib import Path
from bottom_history import atomic
from coinmetrics_price import URL, TARGET
from daily import current, read
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from factors.calc import simple_ma

ROOT = Path(__file__).resolve().parent
CFG = json.loads((ROOT.parent / 'config/factors.json').read_text())['recovery']
CACHE = ROOT / '.daily/g5'
OUTPUT = TARGET.with_name('recovery.json')
RAW = 'https://raw.githubusercontent.com/'
GLASS = RAW+'mgebele/eth_daily_price_change_pred/HEAD/data/Glassnode_data/Glassnode_Data_Tier2/126_BTC_Daily/'
BG = RAW+'bgeometrics/bgeometrics.github.io/ae3c4ad24f2efedd8b2f6ec1cd28056356574d63/files/'
ARCHIVES = {
    'csv': RAW+'coinmetrics/data/master/csv/btc.csv',
    'bgpl': BG+'realized_profit_loss_ratio.json', 'bgr': BG+'rhodl.json',
    'nov': RAW+'ethanhunthere/novrix/HEAD/public/data/onchain/supply-profit.json',
    **{k: GLASS+k+'.csv' for k in ('indicators_sopr_adjusted','supply_profit_sum',
        'indicators_rhodl_ratio','indicators_realized_profit','indicators_realized_loss')}
}
DAY = timedelta(days=1)


def fetch(url, params=None):
    import requests
    for attempt in range(2):
        try:
            r = requests.get(url, params=params, timeout=16)
            if r.status_code in (401,403,429):
                print(url, r.status_code)
                break
            r.raise_for_status()
            return r.content
        except requests.RequestException as exc:
            print(exc)
            if not attempt:
                time.sleep(2)
    return None


def incremental(key, today):
    path = CACHE / key
    is_cm = key == 'cm'
    def parse(blob):
        value = json.loads(blob)
        rows = value['data'] if is_cm else value
        return {str(date.fromisoformat(r['time'][:10] if is_cm else r['d'])):r
                for r in rows if isinstance(r,dict)}
    data = parse(path.read_bytes()) if path.exists() else {}
    if data and datetime.fromtimestamp(path.stat().st_mtime, timezone.utc).date() == today:
        return data
    params = {}
    if is_cm:
        url = URL
        params.update(assets='btc',metrics='AdrActCnt,FeeTotNtv,PriceUSD,CapMVRVCur',
                      frequency='1d',page_size=10000)
    else:
        url = 'https://bitcoin-data.com/v1/'+key
    if data:
        params['start_time' if is_cm else 'startday'] = str(date.fromisoformat(max(data))-14*DAY)
    # Back off after failures, including exhausted anonymous quotas.
    stamp = CACHE/(key+'.attempt')
    if stamp.exists() and time.time()-stamp.stat().st_mtime < 3600:
        return data
    stamp.touch()
    blob = fetch(url,params)
    if blob:
        try:
            updates = {t:r for t,r in parse(blob).items() if t < str(today)}
            if updates:
                data.update(updates)
                rows = list(data.values())
                atomic(path,json.dumps({'data':rows} if is_cm else rows).encode())
        except (ValueError,KeyError,TypeError) as exc:
            print(key,exc)
    return data


def num(v):
    if v is None or v == '':
        return None
    x = float(v)
    return x if math.isfinite(x) else None


def divide(a,b):
    return a/b if a is not None and b is not None and b > 0 else None


def sources(today):
    CACHE.mkdir(exist_ok=True,parents=True)
    for key,url in ARCHIVES.items():
        dest = CACHE/key
        if not dest.exists():
            blob = fetch(url)
            if blob and (blob.startswith((b'[',b'{')) if url.endswith('json') else b',' in blob[:150]):
                atomic(dest,blob)
    def archive(k):
        path = CACHE/k
        return json.loads(path.read_bytes()) if path.exists() else []
    def pairs(k):
        if not (CACHE/k).exists():
            return {}
        with (CACHE/k).open() as f:
            rows = csv.reader(f)
            next(rows)
            return {t:num(v) for t,v in rows if v}
    cm = {}
    if (CACHE/'csv').exists():
        with (CACHE/'csv').open() as f:
            cm = {r['time'][:10]:r for r in csv.DictReader(f) if r['AdrActCnt']}
    for t,r in incremental('cm',today).items():
        cm.setdefault(t,{}).update({k:v for k,v in r.items() if v is not None})
    def metric(k):
        return {t:num(r[k]) for t,r in cm.items() if r.get(k) and t<str(today)}
    def series(folder,name):
        return dict(read(folder,name+".json").get('points',[]))
    price = metric('PriceUSD')
    price.update(series(current(),'series/price'))
    cost = {t:divide(num(r.get('PriceUSD')),num(r.get('CapMVRVCur'))) for t,r in cm.items()}
    cost.update(series(TARGET.parent,'home_realized_price'))
    profit,loss = pairs('indicators_realized_profit'),pairs('indicators_realized_loss')
    pl = {t:divide(v,abs(loss[t])) for t,v in profit.items() if t in loss}
    rh = pairs('indicators_rhodl_ratio')
    for key,target in [('bgpl',pl),('bgr',rh)]:
        for ms,v in archive(key):
            if v is not None:
                target[str(datetime.fromtimestamp(ms/1000,timezone.utc).date())]=num(v)
    supply = pairs('supply_profit_sum')
    for r in (archive('nov') or {}).get('data',[]):
        supply[r['time'][:10]]=num(r['supply_in_profit'])
    chain = [pairs('indicators_sopr_adjusted'),pl,rh,supply]
    for signal,target in zip(CFG['signals'][4:],chain):
        for t,r in incremental(signal['id'],today).items():
            v = num(r.get(signal['field']))
            if v is not None and v>=0:
                target[t]=v
    return [price,cost,metric('AdrActCnt'),metric('FeeTotNtv'),*chain]


def rolling(values,n,z=False):
    result = [None]*len(values)
    for i in range(n-1,len(values)):
        sample = values[i-n+1:i+1]
        if None in sample:
            continue
        avg = math.fsum(sample)/n
        if z:
            sd = math.sqrt(math.fsum((v-avg)**2 for v in sample)/n)
            result[i] = divide(values[i]-avg,sd)
        else:
            result[i] = avg
    return result


LAB = 'https://onchainlab.net/data/all_metrics.csv'
CHECK = 'https://charts-cdn.checkonchain.com/btconchain/supply/rhodl/rhodl_light.html'


def check_ratio(blob):
    text = blob.decode()
    start = text.index('[', text.index('Plotly.newPlot('))
    traces = json.JSONDecoder().raw_decode(text[start:])[0]
    trace = next(t for t in traces if t.get('name') == 'RHODL Ratio')
    values = trace['y']
    if isinstance(values, dict):
        if values['dtype'] != 'f8':
            raise ValueError('Unexpected RHODL encoding')
        values = [v for v, in struct.iter_unpack('<d', base64.b64decode(values['bdata']))]
    if len(values) != len(trace['x']):
        raise ValueError('RHODL dates and values differ')
    return {str(date.fromisoformat(t[:10])): num(v) for t,v in zip(trace['x'],values)}


def lab_values(blob):
    out = {}
    for row in csv.DictReader(io.StringIO(blob.decode())):
        profit, loss = num(row['realized_profit']), num(row['realized_loss'])
        out[str(date.fromisoformat(row['date']))] = (
            num(row['asopr']), divide(profit, abs(loss)) if loss is not None else None,
            num(row['supply_in_profit_btc']))
    return out


def historical(key, url, parser):
    path = CACHE/key
    try:
        blob = path.read_bytes() if path.exists() else fetch(url)
        data = parser(blob) if blob else {}
        if data and not path.exists():
            atomic(path, blob)
        return data
    except (KeyError, ValueError, StopIteration, TypeError, struct.error) as exc:
        print(key, exc)
        return {}


def momentum(rh, signal):
    norm = [divide(v,m) for v,m in zip(rh,rolling(rh,signal['window']))]
    lag = signal['lag']
    for i,v in enumerate(norm):
        change = divide(v,norm[i-lag]) if i >= lag else None
        yield change-1 if change is not None else None


def backfill(rows, first):
    # Derive each rolling comparison entirely within one provider.
    lab = historical('onchainlab.csv', LAB, lab_values)
    rh = historical('check-rhodl.html', CHECK, check_ratio)
    dates = [str(first+i*DAY) for i in range(len(rows))]
    changes = list(momentum([rh.get(t) for t in dates], CFG['signals'][6]))
    lag = CFG['signals'][7]['lag']
    filled = {}
    bounds = {}
    for k in (5,6,7,8):
        valid = [i for i,r in enumerate(rows) if r[k] is not None]
        if valid:
            bounds[k] = (valid[0],valid[-1])
    for i,t in enumerate(dates):
        a,pl,supply = lab.get(t,(None,None,None))
        old = lab.get(dates[i-lag],(None,None,None))[2] if i>=lag else None
        diff = supply-old if None not in (supply,old) else None
        for k,v in enumerate((a,pl,changes[i],diff),5):
            if k in bounds and bounds[k][0]<i<bounds[k][1] and rows[i][k] is None and v is not None:
                rows[i][k] = v
                filled.setdefault(str(k), []).append(t)
    return filled


def factors(cols,cfg=CFG):
    price,cost,addr,fee,asopr,pl,rh,supply = cols
    s = cfg['signals']
    window = s[1]['window']
    fast,slow = [rolling(addr,s[2][key]) for key in ('short','window')]
    z = rolling(fee,s[3]['window'],True)
    changes = list(momentum(rh,s[6]))
    delta = s[7]['lag']
    for i,p in enumerate(price):
        diff = supply[i]-supply[i-delta] if i>=delta and None not in (supply[i],supply[i-delta]) else None
        moving = simple_ma(price[max(0,i-window+1):i+1], window)
        yield [p,divide(p,cost[i]),divide(p,moving),fast[i],z[i],asopr[i],pl[i],
               changes[i],diff,slow[i],cost[i],moving]


def classify(row,cfg=CFG):
    flags=[]
    for k,signal in enumerate(cfg['signals'],1):
        limit=signal.get('threshold',row[9])
        flags.append(None if row[k] is None or limit is None else row[k]>limit)
    yes,missing=flags.count(True),flags.count(None)
    state=True if yes>=cfg['minimum'] else False if yes+missing<cfg['minimum'] else None
    return flags,state


def pullback_at(rows, i, rule):
    start = i + 1 - rule['peakDays']
    if start < 0:
        return None
    prices = [r[0] for r in rows[start:i+1]]
    if any(v is None or v <= 0 for v in prices):
        return None
    return prices[-1] <= max(prices) * (1 - rule['depth'])


def evaluate(rows, cfg=CFG, *, pullback=False):
    """One row per UTC day. A known miss is required to end a sustained run."""
    rule = cfg["pullback"] if pullback else cfg
    events = []
    loss = unknown_loss = last = sign = None
    streak = 0
    blocked = False
    for i, row in enumerate(rows):
        flags, state = classify(row, cfg)
        if pullback:
            trigger = pullback_at(rows, i, rule)
        else:
            trigger = None if row[1] is None else row[1] < cfg['signals'][0]['threshold']
        if trigger is None:
            unknown_loss = i
        elif trigger:
            loss = i
        cutoff = i - rule['lookback'] + 1
        recent = loss is not None and loss >= cutoff
        if not recent and unknown_loss is not None and unknown_loss >= cutoff:
            recent = None
        start = max(cutoff, last + 1 if last is not None else 0)
        eligible = loss is not None and loss >= start
        uncertain = not eligible and unknown_loss is not None and unknown_loss >= start
        age = i - last if last is not None else None
        window = age is not None and age < cfg['cooldown']
        if state is False:
            blocked = False
        streak = streak + 1 if state is True else 0
        ready = eligible and (age is None or age > cfg['cooldown']) and not blocked
        if not eligible:
            sign = None
        first = ready and state is True and streak <= cfg['confirm'] and sign is None
        if first:
            sign = i
        if ready and streak == cfg['confirm']:
            partial = any(None in r[12] for r in rows[i-streak+1:i]) or None in flags
            if sign < i and None in rows[sign][12]:
                partial = True
            events.append(dict(t=i, sign=sign, partial=partial))
            last, blocked, sign = i, True, None
            phase, window = 'confirmed', True
        elif window:
            phase = 'window'
        elif uncertain or (ready and state is None):
            phase = 'unknown'
        elif not ready:
            phase = 'next' if last is not None else 'idle'
        elif state and streak <= cfg['confirm']:
            phase = 'sign'
        else:
            phase = 'waiting'
        row[12:] = [flags, state, streak if state is not None else None,
                    dict(phase=phase, first=first, window=window,
                         loss=recent)]
    return events


def publish(rows, first):
    import bitview
    filled = backfill(rows, date.fromisoformat(str(first)))
    # Retain previously verified Checkonchain momentum if the primary feed still lags.
    if OUTPUT.exists():
        previous = json.loads(OUTPUT.read_bytes())
        for day in previous.get("filled", {}).get("7", []):
            i = (date.fromisoformat(day)-date.fromisoformat(str(first))).days
            if 0 <= i < len(rows) and rows[i][7] is None:
                old_i = (date.fromisoformat(day)-date.fromisoformat(previous["start"])).days
                rows[i][7] = previous["data"][old_i][7]
                filled.setdefault("7", []).append(day)
    fallback = bitview.load()
    used = {}
    for i, row in enumerate(rows):
        day = str(date.fromisoformat(str(first))+i*DAY)
        for k in bitview.fill_recovery(row, day, fallback, CFG["signals"][7]["lag"]):
            used.setdefault(str(k), []).append(day)
            filled.setdefault(str(k), []).append(day)
    events = evaluate(rows)
    secondary = [r[:12] for r in rows]
    secondary_events = evaluate(secondary, pullback=True)
    pullback = dict(events=secondary_events, states=[r[15] for r in secondary])
    result = dict(pullback=pullback, start=str(first), data=rows, filled=filled, bitview=used, events=events, config=CFG,
                  updated=datetime.now(timezone.utc).isoformat(timespec='seconds'))
    atomic(OUTPUT, json.dumps(result, separators=(',', ':'), allow_nan=False,
                              ensure_ascii=False).encode())
    print(first, len(rows), len(events), rows[-1][-1])


def rebuild():
    cached = json.loads(OUTPUT.read_bytes())
    rows = [r[:12] for r in cached['data']]
    first = date.fromisoformat(cached['start'])
    for k, dates in cached.get('filled', {}).items():
        for t in dates:
            rows[(date.fromisoformat(t)-first).days][int(k)] = None
    publish(rows, first)


def refresh():
    today=datetime.now(timezone.utc).date()
    raw=sources(today)
    first=date.fromisoformat(min(raw[0]))
    last=min(today-DAY,date.fromisoformat(max(raw[0])))
    base=min(first,date.fromisoformat(min(raw[3] or raw[0])))
    days=[str(base+i*DAY) for i in range((last-base).days+1)]
    rows=list(factors([[series.get(t) for t in days] for series in raw]))[(first-base).days:]
    if not rows or not any(r[0] is not None for r in rows):
        raise ValueError('无可判断日期')
    if OUTPUT.exists():
        old=json.loads(OUTPUT.read_bytes())
        if str(first)>old['start'] or len(rows)<len(old['data']):
            raise ValueError('历史数据回退，保留缓存')
    publish(rows, first)


if __name__ == '__main__':
    rebuild() if '--rebuild' in sys.argv else refresh()
