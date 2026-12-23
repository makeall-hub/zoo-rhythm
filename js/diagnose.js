// 속도 진단 (설정 → 속도 진단)
// 약 5초 동안 이 컴퓨터(전자칠판)에서 게임이 느린 원인을 재고, 항목별 판정과 추천 설정을 보여 준다.
//  1) 그래픽 가속(GPU) 사용 여부   2) 화면 그리기 속도(전체 화면 1장 그리는 시간)
//  3) 실제 화면 fps · 1% low · 멈춤(긴 작업)   4) 자세 인식 속도(추론 시간·초당 횟수·실행 스레드)
//  5) 카메라가 실제로 보내는 해상도·초당 프레임   6) 기기 정보(코어·메모리·화면)
import { gpuInfo, GPU_HELP } from './core/gpu.js';

const LV = { good: ['좋음', '#7dff9a'], warn: ['주의', '#ffd23e'], bad: ['느림', '#ff6b8a'], info: ['정보', '#9fd8ff'] };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class Diagnose {
  constructor(app) {
    this.app = app;
    this.el = document.createElement('div');
    this.el.id = 'diag'; this.el.className = 'hidden';
    this.el.innerHTML = '<div class="panel"><h2>속도 진단</h2><p class="lead"></p><div class="dbody"></div><div class="btns"></div></div>';
    document.body.appendChild(this.el);
    this.body = this.el.querySelector('.dbody');
    this.lead = this.el.querySelector('.lead');
    const btns = this.el.querySelector('.btns');
    const mk = (label, fn) => { const b = document.createElement('button'); b.textContent = label; b.addEventListener('click', fn); btns.appendChild(b); return b; };
    this.btnApply = mk('추천 설정 적용', () => this.apply());
    mk('다시 진단', () => this.run());
    mk('결과 저장 (JSON)', () => this.save());
    mk('닫기', () => this.close());
    this.result = null;
    this.running = false;
  }

  get isOpen() { return !this.el.classList.contains('hidden'); }
  close() { this.el.classList.add('hidden'); }

  async open() { this.el.classList.remove('hidden'); await this.run(); }

  _render(items, recs) {
    this.body.innerHTML = '';
    for (const it of items) {
      const [lab, col] = LV[it.lv] || LV.info;
      const row = document.createElement('div'); row.className = 'drow';
      row.innerHTML = `<b style="color:${col}">${lab}</b><span class="dname"></span><span class="dval"></span>`;
      row.querySelector('.dname').textContent = it.name;
      row.querySelector('.dval').textContent = it.value;
      this.body.appendChild(row);
      if (it.note) { const n = document.createElement('div'); n.className = 'dnote'; n.textContent = it.note; this.body.appendChild(n); }
    }
    const h = document.createElement('h3'); h.textContent = recs.length ? '추천 설정' : '추천 설정 없음 — 지금 상태로 충분합니다'; this.body.appendChild(h);
    for (const r of recs) { const d = document.createElement('div'); d.className = 'drec'; d.textContent = '• ' + r.text; this.body.appendChild(d); }
    this.btnApply.disabled = !recs.some((r) => r.set);
  }

  /** 전체 화면 1장 그리기 시간(ms): 게임 캔버스와 같은 크기에 화면 크기 그림을 여러 번 그리고 GPU 작업이 끝날 때까지 기다려 잰다 */
  _fillBench() {
    const W = this.app.canvas.width, H = this.app.canvas.height;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d', { alpha: false });
    const src = document.createElement('canvas'); src.width = 960; src.height = 540;
    const s = src.getContext('2d'); const g = s.createLinearGradient(0, 0, 960, 540);
    g.addColorStop(0, '#402060'); g.addColorStop(1, '#e05090'); s.fillStyle = g; s.fillRect(0, 0, 960, 540);
    const N = 30;
    x.drawImage(src, 0, 0, W, H); x.getImageData(0, 0, 1, 1); // 준비
    const t0 = performance.now();
    for (let i = 0; i < N; i++) { x.globalAlpha = 0.5 + (i % 2) * 0.3; x.drawImage(src, 0, 0, W, H); }
    x.getImageData(0, 0, 1, 1); // 여기서 모든 그리기가 끝날 때까지 기다림
    return (performance.now() - t0) / N;
  }

  async run() {
    if (this.running) return;
    this.running = true;
    const app = this.app;
    this.lead.textContent = '측정 중… 약 5초 걸립니다. 카메라 앞에서 평소처럼 서 있으면 인식 속도까지 정확히 잽니다.';
    this.body.innerHTML = ''; this.btnApply.disabled = true;
    // 긴 작업(50ms 이상 메인 스레드 멈춤) 기록
    const longs = [];
    let obs = null;
    try { obs = new PerformanceObserver((l) => { for (const e of l.getEntries()) longs.push(e.duration); }); obs.observe({ type: 'longtask', buffered: false }); } catch (_) { obs = null; }
    const fps = [], low = [], poseF = [], inf = [];
    for (let i = 0; i < 5; i++) {
      await sleep(1000);
      const s = app.perf.summary(); if (s) { fps.push(s.fps); low.push(s.low1); }
      poseF.push(app.pose.stats.fps); inf.push(app.pose.stats.inferMs);
    }
    obs?.disconnect();
    const fill = this._fillBench();
    const avg = (a) => (a.length ? a.reduce((p, q) => p + q, 0) / a.length : 0);
    const g = gpuInfo();
    const cam = app.camera.status === 'on' ? app.camera.actual : null;
    const ctxAttr = app.ctx.getContextAttributes?.() || {};
    const st = app.settings;
    const r = {
      at: new Date().toISOString(), ua: navigator.userAgent,
      cores: navigator.hardwareConcurrency || 0, memGB: navigator.deviceMemory || 0,
      screen: `${screen.width}×${screen.height} ×${devicePixelRatio}`, canvas: `${app.canvas.width}×${app.canvas.height}`,
      gpu: g, lowLatency: !!ctxAttr.desynchronized,
      fps: avg(fps), low1: avg(low), longTasks: longs.length, longMs: longs.reduce((a, b) => a + b, 0), fillMs: fill,
      pose: { on: app.visionState === 'ready', fps: avg(poseF), inferMs: avg(inf), thread: app.pose.threaded ? 'Worker' : '메인 스레드', workerError: app.pose.workerError, delegate: app.pose.delegate, model: app.pose.modelName, strategy: app.pose.strategy },
      camera: cam, settings: { delegate: st.delegate, delegateAuto: st.delegateAuto, judgeDelayMs: st.judgeDelayMs, graphics: st.graphics, cameraRes: st.cameraRes, cameraFps: st.cameraFps, model: st.model, detectStrategy: st.detectStrategy, lowLatency: st.lowLatency, stageDecor: st.stageDecor },
      scene: app.sceneName,
    };
    this.result = r;
    // ---- 판정 ----
    const items = [];
    items.push({ name: '그래픽 가속 (GPU)', lv: g.software ? 'bad' : 'good', value: g.software ? '꺼짐 (소프트웨어 그리기)' : '켜짐', note: g.software ? `${g.renderer} — ${GPU_HELP}` : g.renderer });
    items.push({ name: '화면 그리기 속도', lv: fill < 1.5 ? 'good' : fill < 4 ? 'warn' : 'bad', value: `전체 화면 1장 ${fill.toFixed(2)}ms`, note: '게임은 한 프레임에 화면 1~3장 정도를 그립니다 (16.7ms 안에 끝나야 60fps).' });
    items.push({ name: `화면 fps (${r.scene})`, lv: r.fps >= 55 ? 'good' : r.fps >= 40 ? 'warn' : 'bad', value: `${r.fps.toFixed(0)}fps · 1% low ${r.low1.toFixed(0)}` });
    items.push({ name: '화면 멈춤 (50ms 이상)', lv: longs.length === 0 ? 'good' : longs.length <= 3 ? 'warn' : 'bad', value: obs ? `${longs.length}회 · 합계 ${r.longMs.toFixed(0)}ms (5초 중)` : '측정 불가 (브라우저 미지원)' });
    if (r.pose.on) {
      items.push({ name: '자세 인식 실행', lv: app.pose.threaded ? 'good' : 'warn', value: `${r.pose.thread} · ${r.pose.delegate} · ${r.pose.model} · ${r.pose.strategy}`, note: app.pose.threaded ? '인식이 화면 그리기와 다른 스레드에서 실행됩니다.' : `Worker 를 쓰지 못해 화면과 같은 스레드에서 실행됩니다${r.pose.workerError ? ' (' + r.pose.workerError + ')' : ''}.` });
      items.push({ name: '자세 인식 속도', lv: r.pose.inferMs < 25 && r.pose.fps >= 20 ? 'good' : r.pose.inferMs < 45 && r.pose.fps >= 14 ? 'warn' : 'bad', value: `추론 ${r.pose.inferMs.toFixed(0)}ms · 초당 ${r.pose.fps.toFixed(0)}회` });
    } else items.push({ name: '자세 인식', lv: 'info', value: '카메라/인식 꺼짐 — 카메라를 켠 뒤 다시 진단하면 인식 속도도 잽니다' });
    if (cam) items.push({ name: '카메라 실제 해상도', lv: 'info', value: `${cam.width}×${cam.height} · ${cam.fps ? cam.fps.toFixed(0) : '-'}fps`, note: cam.label || '' });
    items.push({ name: '기기', lv: 'info', value: `CPU ${r.cores || '?'}코어 · 메모리 ${r.memGB ? r.memGB + 'GB' : '?'} · 화면 ${r.screen} · 캔버스 ${r.canvas}${r.lowLatency ? ' · 저지연 켜짐' : ''}` });

    // ---- 추천 ----
    const recs = [];
    const add = (text, set) => { if (!recs.some((x) => x.text === text)) recs.push({ text, set }); };
    if (g.software) add('브라우저 하드웨어 가속을 켜 주세요 (설정만으로는 바꿀 수 없음). ' + GPU_HELP, null);
    const poseSlow = r.pose.on && (r.pose.inferMs >= 25 || r.pose.fps < 20);
    const poseVerySlow = r.pose.on && (r.pose.inferMs >= 45 || r.pose.fps < 14);
    // GPU 가 느린 기기(전자칠판 등)는 CPU 가 더 빠른 경우가 많다: 고정해 둔 장치가 느리면 반대쪽 장치 또는 자동을 권함
    if (poseSlow && st.delegate === 'GPU') add('인식 연산 장치 → 자동 (GPU·CPU 중 빠른 쪽을 재서 고름)', { delegate: 'auto' });
    if (poseSlow && st.delegate === 'auto' && r.pose.delegate === 'GPU' && r.pose.inferMs >= 35) add('인식 연산 장치 → CPU (GPU 추론이 느림)', { delegate: 'CPU' });
    // 인식 결과가 늦게 도착해 성공한 동작이 MISS 가 되지 않도록 판정 기다림 확보
    if (poseSlow && (st.judgeDelayMs ?? 700) < 700) add('판정 기다림 → 0.7초 (인식이 늦어도 동작한 순간으로 판정)', { judgeDelayMs: 700 });
    if (poseVerySlow) {
      if (st.cameraRes !== '640x360') add('카메라 해상도 → 낮음 640×360', { cameraRes: '640x360' });
      if (st.model !== 'lite') add('인식 모델 → Lite (빠름)', { model: 'lite' });
      if (st.detectStrategy !== 'multi') add('검출 방식 → 전체 1장 (2명 이하로 할 때 가장 가벼움)', { detectStrategy: 'multi' });
    } else if (poseSlow && st.cameraRes === '1280x720') add('카메라 해상도 → 중간 960×540', { cameraRes: '960x540' });
    // 추론은 빠른데 인식 횟수가 적으면 카메라가 프레임을 늦게 보내는 것 → 해상도를 낮추면 카메라가 더 빨리 보내는 경우가 많다
    if (r.pose.on && r.pose.inferMs < 25 && cam && cam.fps && cam.fps < 24 && st.cameraRes !== '640x360') add('카메라 해상도 → 낮음 640×360 (카메라가 초당 ' + cam.fps.toFixed(0) + '장만 보내는 중)', { cameraRes: '640x360' });
    const drawSlow = r.fps < 50 || fill >= 4;
    if (drawSlow) {
      if (st.graphics !== 'low') add('그래픽 품질 → 낮음', { graphics: 'low' });
      if (st.stageDecor) add('무대 장식 끄기 (눈·폭죽·캐릭터)', { stageDecor: false });
      if (!st.lowLatency) add('저지연 그래픽 가속 켜기 (적용하면 다시 불러옴)', { lowLatency: true });
    }
    this.recs = recs;
    this.lead.textContent = `진단 완료 · ${new Date().toLocaleTimeString()} · 화면: ${r.scene}`;
    this._render(items, recs);
    this.running = false;
  }

  apply() {
    const app = this.app;
    const sets = Object.assign({}, ...(this.recs || []).map((r) => r.set || {}));
    const reload = 'lowLatency' in sets;
    delete sets.lowLatency;
    for (const [k, v] of Object.entries(sets)) app.setSetting(k, v);
    app.panel?._build?.();
    if (reload) { app.settings.lowLatency = true; app.saveSettingsNow?.(); location.reload(); return; }
    app.toast?.('추천 설정을 적용했습니다. 잠시 뒤 다시 진단해 보세요.', 4000);
    this.close();
  }

  save() {
    if (!this.result) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(this.result, null, 2)], { type: 'application/json' }));
    a.download = `zoo-rhythm-diagnose-${Date.now()}.json`; a.click();
  }
}
