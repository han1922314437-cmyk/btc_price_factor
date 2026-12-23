import csv,json,statistics
def read(p):
 return list(csv.reader(open(p+'.csv',encoding='utf-8-sig')))[1:]
a=json.load(open('audit.json'))
old=json.load(open('../cash-study/inputs.json'))
assert all(old[k]==v for k,v in a['hash'].items())
v={(y,k,d):(float(r),float(dd)) for y,k,d,r,dd,*_ in read('windows')}
for past,new in zip(['Swing','early','new','one','fixed','half'],['原策略','1.5+1.5','看板深熊确认','固定加1','固定加3','底部只加1.5']):
 diff=[max(abs(float(x[i])-v[x[0],new,x[3]][j]) for j,i in enumerate([5,8])) for x in read('../cash-study/windows') if x[1]==past]
 print(new,len(diff),max(diff))
for y in '135':
 t=[r-v[z,'固定加1.75',d][0] for (z,k,d),(r,_) in v.items() if z==y and k=='2.5+2.5']
 print(y,sum(x>0 for x in t),statistics.median(t))
