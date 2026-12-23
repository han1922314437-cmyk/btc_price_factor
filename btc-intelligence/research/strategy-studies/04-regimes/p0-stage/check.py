import csv,statistics as st
def read(f):return list(csv.reader(open(f+'.csv')))[1:]
a=read('all')
for y in '135':
 s=[r for r in read('choices') if r[0]==y]
 assert all(r[6]<r[1] for r in s)
 print(y,sum(int(r[3])>=6 for r in s))
 def vals(m):return [float(r[4]) for r in a if r[0]==y and r[3]==m]
 print('A vs A0',sum(i>j for i,j in zip(vals('A'),vals('A0'))),sum(i<j for i,j in zip(vals('A'),vals('A0'))))
