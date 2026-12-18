# 실험 2: 실제 속도의 턴(양성)과 턴이 아닌 움직임(음성) — 게임 기본 모델(lite)
import sys, json, time
sys.path.insert(0,'.')
from drive import session
p,b,pg,errs = session()
OFF = {'Soldier':'Math.PI','Xbot':'0','Michelle':'0'}
ANIM = {'Soldier':'Idle','Xbot':'idle','Michelle':'SambaDance'}
runs = []
ss = "(u=>u*u*(3-2*u))"
for m in ['Soldier','Michelle','Xbot']:
    for dur in [0.8, 1.2]:
        for fps in [30, 15, 10]:
            for d in [1, -1]:
                yaw = f"{OFF[m]} + {d}*2*Math.PI*{ss}(Math.min(1,Math.max(0,(t-0.8)/{dur})))"
                runs.append(dict(kind='turn', m=m, dur=dur, fps=fps, dir=d, yaw=yaw, anim=ANIM[m], animate=True, T=dur+1.6))
for m, anim in [('Michelle','SambaDance'),('Soldier','Idle'),('Soldier','Walk'),('Xbot','agree'),('Xbot','headShake')]:
    runs.append(dict(kind='none', m=m, fps=15, yaw=OFF[m], anim=anim, animate=True, T=6))
for m in ['Soldier','Michelle']:
    for ang, name in [(0.5, 'quarter'), (1.0, 'half')]:
        yaw = f"{OFF[m]} + {ang}*Math.PI*Math.sin(Math.PI*Math.min(1,Math.max(0,(t-0.6)/1.4)))"
        runs.append(dict(kind=name+'-back', m=m, fps=15, yaw=yaw, anim=ANIM[m], animate=True, T=2.6))
out=[]
for i, r in enumerate(runs):
    t0=time.time()
    res = pg.evaluate(f"run({{people:[{{model:'{r['m']}',x:0,anim:'{r['anim']}',animT:0.3,animate:true,yaw:'{r['yaw']}'}}], fps:{r['fps']}, dur:{r['T']}, numPoses:1, camZ:2.7, model:'lite'}})")
    out.append({**r, 'frames': res})
    print(i, r['kind'], r['m'], r.get('dur'), r['fps'], r.get('dir'), 'det', sum(1 for f in res if f['poses']), '/', len(res), round(time.time()-t0,1), flush=True)
json.dump(out, open('data/exp2.json','w'))
b.close(); p.stop()
