"""Small public inputs for the interactive, descriptive replay."""
import json
from run_management import ROOT,P,DATES,PRICE,RV,TREND,IMPACT
from run_entry import DD
ma=PRICE.rolling(50).mean()
cross=((PRICE>ma)&(PRICE.shift()<=ma.shift())).shift(fill_value=False)
rows=[[str(d.date()),float(P[i]),float(IMPACT[i]),float(DD[i]),float(RV[i]),bool(TREND[i]),bool(cross.iloc[i])]
      for i,d in enumerate(DATES) if str(d.date())>='2016-02-29']
(ROOT.parent/'public/research/replay.json').write_text(json.dumps(rows,separators=(',',':'),allow_nan=False))
