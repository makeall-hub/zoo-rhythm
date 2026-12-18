# 실험 3: 4명이 나란히 (1.1m 간격, strips2 = 게임 기본 방식), 한 명만 / 모두 동시에 / 아무도 안 돎
import sys, json, time, base64
sys.path.insert(0,'.')
from drive import session
p,b,pg,errs = session()
S2 = None
S3 = "[{x0:0,x1:0.45,core:[0,0.3625],numPoses:2},{x0:0.275,x1:0.725,core:[0.3625,0.6375],numPoses:2},{x0:0.55,x1:1,core:[0.6375,1],numPoses:2}]"
ss = "(u=>u*u*(3-2*u))"
def turn(off, start, dur, d=1): return f"{off} + {d}*2*Math.PI*{ss}(Math.min(1,Math.max(0,(t-{start})/{dur})))"
cast = [('Soldier','Idle','Math.PI',0.1), ('Michelle','SambaDance','0',0.0), ('Soldier','Walk','Math.PI',0.4), ('Michelle','SambaDance','0',2.0)]
xs = [-1.65,-0.55,0.55,1.65]
scen = {
  'one':  lambda i,off: turn(off, 2.0, 1.0) if i==1 else off,
  'one-b':lambda i,off: turn(off, 2.0, 1.0, -1) if i==2 else off,
  'all':  lambda i,off: turn(off, 2.0, 1.0, 1 if i%2 else -1),
  'none': lambda i,off: off,
}
out={}
for name, fn in scen.items():
    ppl = ",".join(f"{{model:'{m}',x:{xs[i]},anim:'{a}',animT:{at},animate:true,yaw:'{fn(i,off)}'}}" for i,(m,a,off,at) in enumerate(cast))
    t0=time.time()
    r = pg.evaluate(f"run({{people:[{ppl}], fps:15, dur:4.0, camZ:3.7, model:'lite', strips:{S3}, snapEvery:{15 if name=='all' else 999}}})")
    out[name]=r
    print(name, 'poses/frame', [len(f['poses']) for f in r], round(time.time()-t0,1), flush=True)
snaps = pg.evaluate('window.snaps') or []
for i,s in enumerate(snaps): open(f'/tmp/shots/lab_all_{i}.jpg','wb').write(base64.b64decode(s.split(',')[1]))
json.dump(out, open('data/exp3.json','w'))
b.close(); p.stop()
