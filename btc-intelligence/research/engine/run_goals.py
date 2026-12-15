"""Monthly start cohorts, evaluated together by calendar day."""
import hashlib
import itertools
import json
from pathlib import Path

import numpy as np
import pandas as pd

from data import price_series
from run_drawdown_strategies import drawdown, target_R1, target_R3, target_R4
from run_liquidity import build_liquidity
from backtest import DEFAULT_COST, DEFAULT_BAND

ROOT = Path(__file__).resolve().parents[1]
REG = ROOT / 'GOAL_REGISTRY.json'
cfg = json.loads(REG.read_text())
rates_file = ROOT / 'data/DGS3MO_20261215.csv'
rules = ['B1', 'B2', 'B3', 'R1', 'R2', 'R3', 'R4']


def simulate():
    price = price_series().loc[:'2026-12-13']
    dates = price.index
    assert dates.equals(pd.date_range(dates[0], '2026-12-13'))
    volume, sigma = build_liquidity(price)
    impact = (sigma / np.sqrt(volume)).to_numpy()
    rates = pd.read_csv(rates_file, index_col=0, parse_dates=True).iloc[:, 0]
    rates = rates.reindex(dates).ffill(limit=7).shift(1).to_numpy() / 36500
    dd = drawdown(price)
    limit = cfg['D']
    signals = np.stack([fn(price, limit, dd).shift().values
                        for fn in (target_R1, target_R3, target_R4)], axis=1)
    starts = pd.date_range('2016-03-01', dates[-1] - pd.DateOffset(years=1), freq='MS')
    cases = list(itertools.product(cfg['capital'], cfg['weights'], rules, ['zero','DGS3MO']))
    capital, weight, rule, mode = map(np.array, zip(*cases))
    sleeve = capital * weight / 100
    periods = np.select([rule == 'B2', rule == 'B3', rule == 'R2'], [36,12,36], default=1)
    dynamic = np.isin(rule, ['R1','R3','R4'])
    shape = (len(starts), len(cases))
    cash = np.broadcast_to(sleeve, shape).copy()
    reserve = np.broadcast_to(capital - sleeve, shape).copy()
    peak = cash + reserve
    low = peak.copy()
    btc, fees, slip, mdd = np.zeros((4, *shape))
    peak_day, recovery = np.zeros((2, *shape), dtype=int)
    results = []
    for i in range(dates.get_loc(starts[0]), len(dates)):
        day = dates[i]
        assert np.isfinite([rates[i], impact[i], *signals[i]]).all()
        month = (day.year - starts[0].year)*12 + day.month - starts[0].month
        age = (month - np.arange(len(starts)))[:, None]
        active = (age >= 0) & (age < 96)
        holding = (active & ((age > 0) | (day.day > 1))) | ((age == 96) & (day.day == 1))
        if day.day == 1:
            peak_day[age[:,0] == 0] = i
        interest = holding * (mode == 'DGS3MO') * rates[i]
        cash *= 1 + interest
        reserve *= 1 + interest
        p = price.iloc[i]
        value = btc * p
        equity = cash + reserve + value
        final_depth = 1 - equity / peak
        final_recovery = np.where((recovery < 0) & (equity >= peak), i + recovery + 1, recovery)
        final_recovery = np.where(final_depth > mdd, -1, final_recovery)
        # Anniversary mark precedes the next month's order.
        if day.day == 1:
            for years in cfg['years']:
                row = month - years * 12
                if 0 <= row < len(starts):
                    for j, case in enumerate(cases):
                        results.append((*case, years, str(starts[row].date()), equity[row,j],
                                        max(mdd[row,j], final_depth[row,j]),
                                        1-min(low[row,j], equity[row,j])/capital[j], final_recovery[row,j],
                                        fees[row,j], slip[row,j]))
        target = np.select([rule == k for k in ('R1','R3','R4')], signals[i])
        base = cash + value
        delta = target * base - value
        trade = np.where(dynamic & (abs(delta) >= DEFAULT_BAND * base), delta, 0.)
        if day.day == 1:
            scheduled = ~dynamic & (age < periods) & ((rule != 'R2') | (dd.iloc[i-1] <= limit))
            trade = np.where(scheduled, sleeve / periods, trade)
        trade = np.where(active, trade, 0.)
        fee = abs(trade) * DEFAULT_COST
        extra = abs(trade)**1.5 * impact[i]
        cost = fee + extra
        spend = np.minimum(cash, trade + cost)
        spend = np.where(dynamic, spend, np.minimum(cash, trade))
        btc += (spend - cost) / p
        cash -= spend
        fees += fee
        slip += extra
        assert btc.min() > -1e-8 and cash.min() >= 0
        # Peaks and troughs are measured at daily closes after costs.
        new_peak = equity - cost >= peak
        recovery = np.where((recovery < 0) & new_peak, i + recovery + 1, recovery)
        peak_day = np.where(new_peak, i, peak_day)
        peak = np.maximum(peak, equity - cost)
        low = np.minimum(low, equity - cost)
        depth = 1 - (equity - cost) / peak
        recovery = np.where(depth > mdd, -peak_day - 1, recovery)
        mdd = np.maximum(mdd, depth)
    return pd.DataFrame(results, columns='capital weight rule cash years start end mdd loss recovery fees impact'.split())


def summarize(frame):
    rows = []
    for key, group in frame.groupby(['capital','weight','rule','cash','years']):
        capital, weight, rule, cash, years = key
        annual = (group.end.to_numpy()/capital)**(1/years)-1
        hits = (annual[:,None] >= np.array(cfg['targets'])/100).astype(int)
        limits = np.array(cfg['budgets'])/100
        safe = group.mdd.to_numpy()[:,None] <= limits
        principal = group.loss.to_numpy()[:,None] <= limits
        recovered = group.recovery[group.recovery >= 0]
        rows.append(dict(capital=int(capital), weight=int(weight), rule=rule, cash=cash,
                         years=int(years), n=len(group), hits=hits.sum(0).tolist(),
                         breach=(~safe).sum(0).tolist(), joint=(hits.T @ safe).tolist(),
                         principal=(hits.T @ principal).tolist(), losing=int((group.end<capital).sum()),
                         end=np.percentile(group.end,[5,50,95]).round(2).tolist(),
                         worst_start=group.loc[group.mdd.idxmax(),'start'], worst=group.mdd.max(),
                         recovery=float(recovered.median()) if len(recovered) else None,
                         unresolved=len(group)-len(recovered), fees=group.fees.mean(), impact=group.impact.mean()))
    return rows


if __name__ == '__main__':
    frame = simulate()
    files = [REG, rates_file, ROOT/'data/coinbase_btcusd_daily.csv', Path(__file__)]
    files += [ROOT.parent/'public/data/series'/name for name in ['price.json','rv_30d.json']]
    hashes = {f.name: hashlib.sha256(f.read_bytes()).hexdigest() for f in files}
    report = dict(config=cfg, hashes=hashes, windows=len(frame), rows=summarize(frame))
    output = ROOT/'results'/pd.Timestamp.now(tz='UTC').strftime('goals_%Y%m%dT%H%M%SZ.json')
    with output.open('x') as file:
        json.dump(report,file,allow_nan=False,ensure_ascii=False)
    print(output, len(frame))
