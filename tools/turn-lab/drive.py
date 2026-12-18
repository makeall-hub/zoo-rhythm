import json, sys, time, base64
from playwright.sync_api import sync_playwright
def session():
    p = sync_playwright().start()
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width':1280,'height':720}); errs=[]
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
    pg.goto('http://localhost:8124/turnlab/lab.html')
    for _ in range(60):
        time.sleep(0.5)
        if pg.evaluate('window.ready===true'): break
    pg.set_default_timeout(0)
    return p, b, pg, errs
