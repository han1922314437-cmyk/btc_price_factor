"""Loopback-only, single-flight refresh. Never ship local chain files in the build."""
import json
import subprocess
import threading
from datetime import date, datetime, timezone
import daily
from joint_live import DAY, extend, candles, ROOT
from bottom_history import atomic

_lock = threading.Lock()
_state = {}


def snapshot(progress):
    today = datetime.now(timezone.utc).date()
    warnings = []
    progress("正在检查 BTC 日线和成交量")
    try:
        daily.refresh()
    except Exception:
        warnings.append("首页日线未刷新")
    prices = [x for x in json.loads((ROOT.parent/'public/research/replay.json').read_bytes())
              if x[0] < str(today)]
    cache = daily.CACHE / 'ranking-bars.json'
    bars = json.loads(cache.read_bytes()) if cache.exists() else {}
    start = date.fromisoformat(prices[-1][0]) - 30*DAY
    while start < today and str(start) in bars:
        start += DAY
    if start < today:
        try:
            bars.update(candles(start, today))
            atomic(cache, json.dumps(bars, allow_nan=False).encode())
        except Exception:
            warnings.append("成交量未刷新")
    home = daily.read(daily.current(), 'series/price.json')['points']
    authoritative = dict(home)
    extend(prices, bars, today)
    for i, (day, price, *_) in enumerate(prices):
        if authoritative.get(day) != price:
            prices = prices[:i]
            warnings.append("日线未对齐，截至一致日期")
            break
    folder = daily.BASE / 'local/series'
    inputs = {}
    for key, script, label in [('home_realized_price','coinmetrics_price','实现价格'),
                                ('bottom_history','bottom_history','底部信号'),
                                ('recovery','recovery','复苏信号')]:
        progress('正在同步' + label)
        path = folder / (key+'.json')
        def last(x):
            if 'points' in x:
                return date.fromisoformat(x['points'][-1][0])
            return date.fromisoformat(x['start']) + (len(x['data'])-1)*DAY
        old = daily.read(folder, path.name)
        if not old or last(old) < today-DAY or (key=='bottom_history' and old['data'][-1][4]<0) or (key=='recovery' and None in old['data'][-1][12]):
            try:
                subprocess.run([daily.python_for_update(), str(ROOT/(script+'.py'))],
                               check=True, timeout=90)
            except Exception:
                warnings.append(label+'刷新未完成')
        new = daily.read(folder, path.name)
        if old and (not new or last(new)<last(old)):
            new = old
            warnings.append(label+'沿用缓存')
        if not new or last(new)<today-DAY:
            warnings.append(label+'有延迟')
        inputs[key] = new
    if prices[-1][0] < str(today-DAY):
        warnings.append("价格或冲击成本有延迟")
    return dict(prices=prices, home=home, seed=daily.read(folder,'home_weekly_seed.json'),
                warnings=warnings, checked=datetime.now(timezone.utc).isoformat(), **inputs)


def job(start=False):
    def progress(label):
        with _lock:
            _state.update(progress=label)

    def run():
        try:
            result = snapshot(progress)
        except Exception as exc:
            print('ranking', exc, flush=True)
            result = dict(error='本地同步失败')
        with _lock:
            _state.update(running=False, done=True, **result)

    with _lock:
        if start and not _state.get('running'):
            _state.clear()
            _state.update(running=True)
            threading.Thread(target=run, daemon=True).start()
        return dict(_state)
