"""E-037..039. Daily ledger independent of the previous event-based engine."""
from pathlib import Path
import json
import subprocess
import numpy as np
import pandas as pd
from run_management import ROOT, P, DATES, IMPACT, STARTS, sha, SEG

REG=ROOT/'HYPOTHESIS_REGISTRY_E037_E039.json'
C=json.loads(REG.read_text())
OLD=ROOT/'results/combinations_20261216T024651080910Z.json'
CAP=np.array(C['capital'])
SPECS={'Loss':(999,0,0)}
for w in (10,15,20,25,30,50,70):
    SPECS[f'M{w}']=(0,w,0)
    if w in (20,30,50,70):
        for phase in range(1,4):
            SPECS[f'Q{phase}-{w}']=(0,w,phase)
for m in [6,12,18,24]:
    for w in [20,30,50]:
        for freq,phase in [('M',0),('Q1-',1)]:
            SPECS[f'S{m}-{freq}{w}']=(m,w,phase)
RULES=list(SPECS)


def run():
    months,target,phase=np.array(list(SPECS.values())).T
    target=target/100
    begin=np.repeat(DATES.get_indexer(STARTS),3)
    capital=np.tile(CAP,len(STARTS))[:,None]
    cash=np.ones((len(begin),len(RULES)))
    units,loss,mdd,weight,cost,trades=[np.zeros_like(cash) for _ in range(6)]
    peak=cash.copy()
    prev=cash.copy()
    filled=np.zeros(len(begin))
    result=[]
    for day in range(begin[0],len(P)):
        date=DATES[day]
        month=(date.year-STARTS[0].year)*12+date.month-STARTS[0].month
        age=month-np.arange(len(begin))[:,None]//3
        p=P[day]
        value=units*p
        equity=cash+value
        if date.day==1:
            for y in C['years']:
                offset=month-12*y
                if offset<0:
                    continue
                z=slice(offset*3,offset*3+3)
                charge=value[z]*(.001+IMPACT[day]*np.sqrt(value[z]*capital[z]))
                end=equity[z]-charge
                depth=np.maximum(mdd[z],1-end/peak[z])
                frame=pd.DataFrame(dict(rule=RULES*3,capital=np.repeat(CAP,len(RULES)),
                    end=end.ravel(),mdd=depth.ravel(),loss=np.maximum(loss[z],1-end).ravel(),
                    weight=(weight[z]/(day-begin[z.start])).ravel(),cost=(cost[z]+charge).ravel(),
                    trades=(trades[z]+(value[z]>0)).ravel()))
                frame['start']=STARTS[offset].date().isoformat()
                frame['stop']=date.date().isoformat()
                frame['years']=y
                result.append(frame)
        # All pre-switch accounts follow the same per-capital Loss path.
        bands=np.searchsorted([.05,.1,.15,.20,.25],1-prev[:,0]+1e-12,side='right')
        fraction=np.array([0,.10,.20,.35,.50,.70])[bands]
        extra=np.maximum(0,fraction-filled)
        filled+=extra
        buy=np.where(begin==day,.30,extra)
        order=np.where((age>=0)&(age<months),buy[:,None],0.)
        if date.day==1:
            scheduled=(phase==0)|(phase==(date.month-1)%3+1)
            prior=1-cash/prev
            adjust=(age==months)|((age>months)&scheduled&(abs(prior-target)>=.01))
            order[adjust]=(equity*target-value)[adjust]
        charge=abs(order)*(.001+IMPACT[day]*np.sqrt(abs(order)*capital))
        trades+=(order!=0)
        cost+=charge
        units+=(order-np.where(order>0,charge,0))/p
        cash-=order+np.where(order<0,charge,0)
        prev=equity-charge
        assert cash.min()>-1e-9 and units.min()>=0 and prev.min()>0
        weight+=units*p/prev
        peak=np.maximum(peak,prev)
        loss=np.maximum(loss,1-prev)
        mdd=np.maximum(mdd,1-prev/peak)
    return pd.concat(result,ignore_index=True)


if __name__=='__main__':
    old=json.loads(OLD.read_text())
    assert sha(REG)=='e8e184f8c94fd6c978d775ec9ada7e2285a2790655eb9c458bd8cfdce775994d'
    for name,h in old['hashes'].items():
        source=next(p/name for p in [ROOT,ROOT/'engine',ROOT/'data',ROOT/'results',ROOT.parent/'public/data/series'] if (p/name).exists())
        assert sha(source)==h,name
    stamp=pd.Timestamp.now(tz='UTC').strftime('%Y%m%dT%H%M%S%fZ')
    path=ROOT/'results'/f'timing_{stamp}.json'
    f=run()
    earlier=pd.read_csv(OLD.with_suffix('.csv.gz'))
    earlier['cost']=earlier.fee+earlier.impact
    earlier=earlier[f.columns]
    ref=earlier.replace({'rule':{'Q30':'Q1-30','Q50':'Q1-50','Q70':'Q1-70','Switch':'S12-M50'}})
    check=f.merge(ref,on=['start','stop','capital','rule','years'],validate='one_to_one',suffixes=['','_old'])
    assert len(check)==10*422*3,len(check)
    for k in ('end','mdd','loss','weight','cost','trades'):
        delta=abs(check[k]-check[k+'_old'])
        assert delta.max()<1e-7,(k,check.loc[delta.idxmax(),['start','rule',k,k+'_old']])
    f=pd.concat([f,earlier[earlier.rule.isin(['B0','B1','D36','H30','H50','H70'])]],ignore_index=True)
    assert len(f)==50*422*3 and (f.loss<=f.mdd+1e-9).all()
    csv=path.with_suffix('.csv.gz')
    f.to_csv(csv,index=False,mode='x',float_format='%.14g')
    with path.open('x') as out:
        json.dump(dict(config=C,specs=SPECS,segments=SEG,rows=len(f),checked=len(check),
            rev=subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip(),
            hashes={**old['hashes'],**{p.name:sha(p) for p in (REG,OLD,Path(__file__),csv)}}),out,ensure_ascii=False,indent=2)
    print(path,len(f),len(check))
