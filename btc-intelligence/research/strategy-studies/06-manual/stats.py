import json,statistics as st
data=json.load(open('data.json'))
def pick(m=12,apr=.03,cost=1,target=0):
 return [x for x in data if (x['m'],x['apr'],x['cost'],x['target'])==(m,apr,cost,target)]
def stats(l):
 g=[x['gain'] for x in l]
 return [len(l),f'{st.median(g):.2%}',f'{min(g):.2%}',f'{-max(x["dd"] for x in l):.2%}',f'{sum(i>0 for i in g)/len(l):.1%}',f'{sum(x["gain"]>x["btc"] for x in l)}']
