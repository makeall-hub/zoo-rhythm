# 실험 1: 제자리 360° 회전 (천천히, 5°/프레임) — 각도별 인식 결과
import sys, json, time
sys.path.insert(0,'.')
from drive import session
p,b,pg,errs = session()
OFF = {'Soldier':'Math.PI','Xbot':'0','Michelle':'0'}
ANIM = {'Soldier':'Idle','Xbot':'idle','Michelle':'SambaDance'}
res = {}
for model in ['lite','full']:
    for m in ['Soldier','Xbot','Michelle']:
        yaw = f"{OFF[m]} + (t<0.5?0:t>2.9?2*Math.PI:(t-0.5)/2.4*2*Math.PI)"
        t0=time.time()
        r = pg.evaluate(f"run({{people:[{{model:'{m}',x:0,anim:'{ANIM[m]}',animT:0.5,yaw:'{yaw}'}}], fps:30, dur:3.4, numPoses:1, camZ:2.7, model:'{model}'}})")
        res[f'{model}/{m}'] = r
        print(model, m, 'frames', len(r), 'detected', sum(1 for f in r if f['poses']), round(time.time()-t0,1), 's', flush=True)
json.dump(res, open('data/exp1.json','w'))
b.close(); p.stop()
