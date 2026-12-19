"""Local UTC daily study. Only the configuration and code enter the static export."""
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


def factors(cols,cfg=CFG):
    price,cost,addr,fee,asopr,pl,rh,supply = cols
    s = cfg['signals']
    window = s[1]['window']
    fast,slow = [rolling(addr,s[2][key]) for key in ('short','window')]
    z = rolling(fee,s[3]['window'],True)
    norm = [divide(v,m) for v,m in zip(rh,rolling(rh,s[6]['window']))]
    lag,delta = s[6]['lag'],s[7]['lag']
    for i,p in enumerate(price):
        change = divide(norm[i],norm[i-lag]) if i>=lag else None
        diff = supply[i]-supply[i-delta] if i>=delta and None not in (supply[i],supply[i-delta]) else None
        moving = simple_ma(price[max(0,i-window+1):i+1], window)
        yield [p,divide(p,cost[i]),divide(p,moving),fast[i],z[i],asopr[i],pl[i],
               change-1 if change is not None else None,diff,slow[i],cost[i],moving]


def classify(row,cfg=CFG):
    flags=[]
    for k,signal in enumerate(cfg['signals'],1):
        limit=signal.get('threshold',row[9])
        flags.append(None if row[k] is None or limit is None else row[k]>limit)
    yes,missing=flags.count(True),flags.count(None)
    state=True if yes>=cfg['minimum'] else False if yes+missing<cfg['minimum'] else None
    return flags,state


def evaluate(rows,cfg=CFG):
    events=[]
    last=None
    streak=0
    for i,row in enumerate(rows):
        flags,state=classify(row,cfg)
        if state is True:
            streak+=1
        elif state is False:
            streak=0
        if state is not None:
            if state and last is False and (not events or i-events[-1]>cfg['cooldown']):
                events.append(i)
            last=state
        row.extend([flags,state,streak if state is not None else None])
    return events


def refresh():
    today=datetime.now(timezone.utc).date()
    raw=sources(today)
    first=date.fromisoformat(min(raw[0]))
    last=min(today-DAY,date.fromisoformat(max(raw[0])))
    base=min(first,date.fromisoformat(min(raw[3] or raw[0])))
    days=[str(base+i*DAY) for i in range((last-base).days+1)]
    rows=list(factors([[series.get(t) for t in days] for series in raw]))[(first-base).days:]
    events=evaluate(rows)
    if not rows or not any(r[12] is not None for r in rows):
        raise ValueError('无可判断日期')
    if OUTPUT.exists():
        old=json.loads(OUTPUT.read_bytes())
        if str(first)>old['start'] or len(rows)<len(old['data']):
            raise ValueError('历史数据回退，保留缓存')
    atomic(OUTPUT,json.dumps(dict(start=str(first),data=rows,events=events,config=CFG),
           separators=(',',':'),allow_nan=False,ensure_ascii=False).encode())
    print(first,last,len(rows),len(events),rows[-1])


if __name__=='__main__':
    refresh()
