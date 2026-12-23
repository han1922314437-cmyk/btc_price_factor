import csv,statistics as s
def read(n):return list(csv.DictReader(open(n+'.csv',encoding='utf-8-sig')))
for r in read('results'):
 if r['years']=='3' and (not r['place'] or r['id'] in ['B1','D12','Swing','Cash1','M40']):
  print(r['id'],*[round(float(r[k])*100,2) for k in 'cagr dd loss exposure sharpe winSwing'.split()])
for d in [.1,.15,.2,.25,.3]:
 a=[x for x in read('events') if float(x['dip'])==d]
 print(d,len(a),round(s.median(float(x['ret'])*100 for x in a),1),sum(x['regain']=='True' for x in a),sum(float(x['worst'])<-.2 for x in a))
