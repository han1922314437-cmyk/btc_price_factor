"""Offline research. Uses the archive caches of bottom_history and recovery.
Run from frontend-v2 after populating .daily/bottom and .daily/g5.
Only aggregates are published. No live API fill or interpolation.
"""
import csv
import json
from datetime import date
from pathlib import Path
import bottom_history as b
import recovery as r


def signals():
    with (r.CACHE / "csv").open() as f:
        cm = {v["time"][:10]:v for v in csv.DictReader(f) if v["PriceUSD"]}
    supply = {**b.late("late"), **b.read_csv("loss")}
    loss = {d:100*supply[d]/float(v["SplyCur"]) for d,v in cm.items() if d in supply and v["SplyCur"]}
    sopr = {**b.late("lateS"), **b.read_csv("extra")}
    sopr.update({v["t"][:10]:v["v"] for v in json.loads((b.CACHE/"mid").read_text()) if v["v"]})
    history = b.calculate(cm,loss,sopr)
    # Freeze sources to cached public archives only.
    r.incremental = lambda *args: {}
    r.read = lambda *args: {}
    r.current = lambda: Path(".")
    raw = r.sources(date.fromisoformat(max(cm))+b.DAY)
    first = date.fromisoformat(history["start"])
    days = [str(first+b.DAY*i) for i in range(len(history["data"]))]
    factors = r.factors([[s.get(d) for d in days] for s in raw])
    out = {}
    for d,row,values in zip(days,history["data"],factors):
        flags,state = r.classify(values)
        out[d]=[row[3],row[4],state,flags.count(None)]
    return out


if __name__ == "__main__":
    data=signals()
    for i in range(4):
        days=[d for d,v in data.items() if d>="2016-02-29" and [v[0]!=None,v[1]>=0,v[2]!=None,v[3]==0][i]]
        print(i,len(days),days[:1],days[-1:])
    print([d for d,v in data.items() if v[1]==7 and d>'2016'][:30])
    Path(".daily/signals.json").write_text(json.dumps(data))
