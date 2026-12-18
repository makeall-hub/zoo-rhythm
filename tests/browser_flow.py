# 전체 화면 흐름 스모크 테스트 (헤드리스 Chrome): 각 화면 스크린샷 + 오류 수집 + 데모 완주
import sys, time, json
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8123'
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/shots'
FULL = '--full' in sys.argv
args = ['--autoplay-policy=no-user-gesture-required', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader']
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=args)
    pg = b.new_page(viewport={'width': 1600, 'height': 900})
    errs = []
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and '404' not in m.text and 'TUNNEL' not in m.text else None)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE + '/index.html?autotest=1&nocam=1'); time.sleep(2)
    ev = lambda js: pg.evaluate(js)
    def snap(name, wait=1.5): time.sleep(wait); pg.screenshot(path=f'{OUT}/{name}.png')
    ev("app.go('ready')"); snap('30_ready_nocam')
    ev("app.hub.numLocked=3; app.go('tutorial',{players:3})"); snap('31_tutorial3')
    ev("app.panel.toggle(true)"); snap('32_settings', 0.8); ev("app.panel.toggle(false)")
    ev("app.go('play',{demo:true,bots:1})"); snap('33_demo1', 14)
    ev("app.go('play',{demo:true,bots:2})"); snap('34_demo2_groove', 3); ev("app.conductor.startCtx -= 50"); snap('35_demo2_groove', 3)
    ev("app.go('play',{demo:true,bots:3})"); ev("app.conductor.startCtx -= 95"); snap('36_demo3_challenge', 4)
    ev("app.go('play',{demo:true,bots:4})"); ev("app.conductor.startCtx -= 140"); snap('37_demo4_finale', 4)
    for g, name in [(96, 'legend'), (80, 'great'), (60, 'fun'), (30, 'sad')]:
        ev(f"app.go('result',{{summary:{{score:61230,gauge:{g},grade:app.scenes.play.score?null:null,accuracy:87.4,maxCombo:42,counts:{{PERFECT:300,GREAT:120,GOOD:40,MISS:35,AWAY:0}},missions:{{success:51,total:70}},perPlayer:[{{hits:120}},{{hits:110}},{{hits:118}}],players:3}}}})".replace('grade:app.scenes.play.score?null:null', f"grade:{json.dumps({'legend':{'id':'legend','name':'전설적인 축제','en':'LEGENDARY'},'great':{'id':'great','name':'성공적인 축제','en':'SUCCESS'},'fun':{'id':'fun','name':'즐거운 축제','en':'FUN'},'sad':{'id':'sad','name':'아쉬운 축제','en':'NICE TRY'}}[name], ensure_ascii=False)}"))
        snap(f'40_result_{name}', 2.5)
    ev("app.go('calibrate')"); snap('45_calibrate', 2)
    ev("app.go('title')"); snap('46_title_again', 1)
    if FULL:
        ev("app.go('play',{demo:true,bots:3})")
        t0 = time.time()
        while time.time() - t0 < 200:
            time.sleep(5)
            st = ev("({scene: app.sceneName, t: app.scenes.play.songT, fps: app.fps})")
            if st['scene'] != 'play': break
        print('FULL DEMO END ->', st, 'elapsed', round(time.time() - t0))
    print('ERRORS:', json.dumps(errs[:10], ensure_ascii=False))
    b.close()
