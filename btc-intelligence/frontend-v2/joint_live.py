"""Local-only incremental inputs for the portfolio comparison."""
import base64
import json
import math
import statistics
import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

import bitview
import bottom_history
import recovery
from coinmetrics_price import URL

ROOT = Path(__file__).resolve().parent
DAY = timedelta(days=1)
CANDLES = "https://api.exchange.coinbase.com/products/BTC-USD/candles"
CACHE = ROOT / ".daily/joint"
FIELDS = {s["id"]: s["field"] for s in recovery.CFG["signals"][4:]}
FIELDS.update({"supply-loss": "supplyLossBtc", "sopr": "sopr"})


def get(url, params):
    req = Request(url+"?"+urlencode(params), headers={"User-Agent": "BTC-Intelligence/2.0"})
    with urlopen(req, timeout=22) as response:
        return json.load(response)


def candles(start, today):
    result = {}
    while start < today:
        end = min(today, start+280*DAY)
        page = get(CANDLES, dict(granularity=86400,start=str(start)+"T00:00:00Z",end=str(end)+"T00:00:00Z"))
        for ts, _, _, _, close, volume in page:
            day = datetime.fromtimestamp(ts,timezone.utc).date()
            if start <= day < end and close>0 and volume>0 and math.isfinite(close*volume):
                result[str(day)] = [close, volume]
        start = end
    return result


def fetch(key, start, today):
    if key == "bars":
        return candles(start,today)
    if key == "cm":
        rows = get(URL,dict(assets="btc",metrics="AdrActCnt,FeeTotNtv,PriceUSD,CapMVRVCur,SplyCur",
                            frequency="1d",start_time=str(start),page_size=10000))["data"]
        return {x["time"][:10]: x for x in rows if x.get("PriceUSD") and x.get("CapMVRVCur")}
    rows = get("https://bitcoin-data.com/v1/"+key,dict(startday=str(start)))
    return {x["d"]:float(x[FIELDS[key]]) for x in rows if x.get(FIELDS[key]) is not None
            and math.isfinite(float(x[FIELDS[key]])) and float(x[FIELDS[key]])>=0}


def extend(prices, bars, today):
    day = date.fromisoformat(prices[-1][0])+DAY
    peak = max(x[1] for x in prices)
    while day < today and str(day) in bars:
        close = bars[str(day)][0]
        p = [x[1] for x in prices[-200:]]
        vols = [bars[str(day-i*DAY)] for i in range(1,31) if str(day-i*DAY) in bars]
        if len(vols)<10:
            break
        sigma = statistics.stdev(math.log(p[i]/p[i-1]) for i in range(-30,0))
        impact = sigma/math.sqrt(statistics.median(c*v for c,v in vols))
        if not sigma:
            break
        cross = p[-1]>statistics.mean(p[-50:]) and p[-2]<=statistics.mean(p[-51:-1])
        prices.append([str(day),close,impact,1-p[-1]/peak,sigma*math.sqrt(365),
                       p[-1]>statistics.mean(p),cross])
        peak = max(peak,close)
        day += DAY
    return prices


def combine(prices, snapshot, sources, today, fallback=None):
    until = date.fromisoformat(snapshot["end"])
    start = until-740*DAY
    cm = sources["cm"]
    last = min(prices[-1][0],max(cm,default=""),str(today-DAY))
    if last<=snapshot["end"]:
        raise ValueError("未取得存档之后的共同数据")
    days = [str(start+i*DAY) for i in range((date.fromisoformat(last)-start).days+1)]
    px = dict((r[0],r[1]) for r in prices)
    loss = {d:100*v/float(cm[d]["SplyCur"]) for d,v in sources["supply-loss"].items()
            if cm.get(d,{}).get("SplyCur") and 0<float(cm[d]["SplyCur"])>=v}
    bottom = bottom_history.calculate(cm,loss,sources["sopr"],fallback)
    def metric(field):
        return [recovery.num(cm.get(d,{}).get(field)) for d in days]
    rp = [recovery.divide(x,y) for x,y in zip(metric("PriceUSD"),metric("CapMVRVCur"))]
    cols = [[px.get(d) for d in days],rp,metric("AdrActCnt"),metric("FeeTotNtv")]
    cols.extend([[sources[k].get(d) for d in days] for k in list(FIELDS)[:4]])
    codes = bytearray(base64.b64decode(snapshot["codes"]))
    end = snapshot["end"]
    for d,row in zip(days,recovery.factors(cols)):
        if d<=snapshot["end"]:
            continue
        i = (date.fromisoformat(d)-date.fromisoformat(bottom["start"])).days
        if i<0:
            break
        _,_,_,m,f = bottom["data"][i]
        if not m or m<=0 or not math.isfinite(m):
            break
        if fallback:
            bitview.fill_recovery(row, d, fallback, recovery.CFG["signals"][7]["lag"])
        _,state = recovery.classify(row)
        codes.append((2 if m<.7 else 1 if m<1 else 0)+(4 if f==7 else 8 if f<0 else 0)
                     +(16 if state else 32 if state is None else 0))
        if f>=0 and state is not None:
            end = d
    if end==snapshot["end"]:
        raise ValueError("新增日期缺少可判定的底部或复苏信号，请稍后重试或选存档")
    n = (date.fromisoformat(end)-date.fromisoformat(snapshot["start"])).days+1
    return dict(start=snapshot["start"],end=end,codes=base64.b64encode(codes[:n]).decode())


def refresh():
    today = datetime.now(timezone.utc).date()
    snapshot = json.loads((ROOT/"app/strategy/joint.json").read_text())
    prices = [r for r in json.loads((ROOT.parent/"public/research/replay.json").read_text()) if r[0]<str(today)]
    CACHE.mkdir(parents=True,exist_ok=True)
    warnings = []
    def load(key):
        path = CACHE/(key+".json")
        rows = json.loads(path.read_text()) if path.exists() else {}
        first = date.fromisoformat(prices[-1][0])-30*DAY if key=="bars" else date.fromisoformat(snapshot["end"])-740*DAY
        start = max(first,date.fromisoformat(max(rows))-14*DAY) if rows else first
        if key in ("bars","cm"):
            # Re-request any missing day rather than leaving a permanent gap.
            for i in range((start-first).days):
                if str(first+i*DAY) not in rows:
                    start=first+i*DAY
                    break
        try:
            batch = {d:v for d,v in fetch(key,start,today).items() if first<=date.fromisoformat(d)<today}
            if not batch:
                raise ValueError("empty")
            rows = {**rows,**batch}
            bottom_history.atomic(path,json.dumps(rows,allow_nan=False).encode())
        except Exception as exc:
            print("joint",key,exc,flush=True)
            warnings.append(key+" 更新失败")
        if not rows or max(rows)<str(today-DAY):
            warnings.append(key+" 截至 "+max(rows,default="无数据"))
        return key,rows
    with ThreadPoolExecutor(5) as pool:
        sources=dict(pool.map(load,["bars","cm",*FIELDS]))
    extend(prices,sources["bars"],today)
    if prices[-1][0]<str(today-DAY):
        warnings.append("日线或成交量不完整")
    updated=combine(prices,snapshot,sources,today,bitview.load())
    if updated["end"]<str(today-DAY):
        warnings.append("共同信号尚未覆盖昨日")
    return dict(prices=prices,snapshot=updated,warnings=warnings)


_lock = threading.Lock()
_job = {}


def job(start=False):
    global _job
    def run():
        try:
            result = dict(done=True,running=False,**refresh())
        except Exception as exc:
            print("joint refresh",exc,flush=True)
            result = dict(done=True,running=False,error=str(exc) if isinstance(exc,ValueError) else "更新失败，请检查本地服务日志")
        with _lock:
            _job.update(result)
    with _lock:
        if start and not _job.get("running",False):
            _job = {"running":True}
            threading.Thread(target=run,daemon=True).start()
        return dict(_job)
