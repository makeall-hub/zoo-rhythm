// ZOO RHYTHM — 앱 진입점: 부팅, 화면 전환, 렌더 루프, 운영자 입력
import { CONFIG } from './config.js';
import { loadSettings, saveSettings, DEFAULT_SETTINGS } from './core/settings.js';
import { Conductor } from './core/clock.js';
import { AudioEngine } from './audio/engine.js';
import { Sfx } from './audio/sfx.js';
import { Camera } from './vision/camera.js';
import { PoseEngine } from './vision/poseEngine.js';
import { InputHub } from './vision/inputHub.js';
import { Stage, W, H } from './render/stage.js';
import { text, rrect } from './render/draw.js';
import SONG_LIST from '../songs/index.js';
import { TitleScene } from './scenes/title.js';
import { ReadyScene } from './scenes/ready.js';
import { SelectScene } from './scenes/select.js';
import { TutorialScene } from './scenes/tutorial.js';
import { PlayScene } from './scenes/play.js';
import { ResultScene } from './scenes/result.js';
import { CalibrateScene } from './scenes/calibrate.js';
import { panelFill } from './render/draw.js';
import { SettingsPanel } from './settingsPanel.js';
import { buildAllHD } from './render/hd/cast.js';
import { PerfMonitor } from './core/perf.js';
import { Diagnose } from './diagnose.js';
import { gpuInfo } from './core/gpu.js';

// 그래픽 자동 조절 사다리: 화질에 거의 영향이 없는 것부터 낮춘다
//  res = 화면 배율 상한 (고해상도 화면에서만 차이), q = 무대 효과 품질
const GFX_LEVELS = [
  { q: 'high', res: 1.25 },
  { q: 'high', res: 1.0 },
  { q: 'medium', res: 1.0 },
  { q: 'low', res: 1.0 },
  { q: 'low', res: 0.85 },
];

class App {
  constructor() {
    this.params = new URLSearchParams(location.search);
    this.canvas = document.getElementById('game');
    // 그래픽 가속: alpha:false(불투명 캔버스) + 저지연(desynchronized) 옵션 — 화면 합성 단계를 줄여 지연·부담 감소
    this.ctx = this.canvas.getContext('2d', { alpha: false, desynchronized: !!loadSettings().lowLatency });
    this.settings = loadSettings();
    this.perf = new PerfMonitor();
    this.songs = SONG_LIST;
    this.song = SONG_LIST[Math.min(SONG_LIST.length - 1, Math.max(0, loadSettings().lastSong | 0))];
    this.stage = new Stage();
    this.camera = new Camera();
    this.pose = new PoseEngine();
    this.stage.prof = this.perf; this.pose.prof = this.perf;
    this.hub = new InputHub({ sensitivity: this.settings.sensitivity });
    this.visionState = 'off'; // off | loading | ready | error
    this.visionMsg = '';
    this.scenes = {
      title: new TitleScene(this), ready: new ReadyScene(this), select: new SelectScene(this), tutorial: new TutorialScene(this),
      play: new PlayScene(this), result: new ResultScene(this), calibrate: new CalibrateScene(this),
    };
    this.scene = null;
    this.buttons = [];
    this.fps = 0; this._fpsT = []; this.last = performance.now();
    this.panel = new SettingsPanel(this);
    this.diag = new Diagnose(this);
    // 그래픽 가속 확인: 브라우저가 소프트웨어로 그리고 있으면 시작할 때 안내
    setTimeout(() => { try { if (gpuInfo().software) this.toast('⚠ 그래픽 가속이 꺼져 있어 느릴 수 있어요 · 설정(S) → 속도 진단에서 해결 방법 확인', 12000); } catch (_) {} }, 1500);
    this.resCap = 1.25;
    this._initGfx();
    this._resize();
    addEventListener('resize', () => this._resize());
    addEventListener('keydown', (e) => this._key(e, true));
    addEventListener('keyup', (e) => this._key(e, false));
    this.canvas.addEventListener('click', (e) => this._click(e));
    this.camera.onStatus = (st) => { if (st === 'ended' || st === 'error') this.toast(this.camera.error, 8000); };
    document.getElementById('bootStart').addEventListener('click', () => this.boot({ camera: true }));
    document.getElementById('bootDemo').addEventListener('click', () => this.boot({ camera: false }));
    if (this.params.get('autotest')) this.boot({ camera: this.params.get('nocam') !== '1' });
  }

  _resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, this.resCap ?? 1.25);
    this.canvas.width = Math.round(innerWidth * dpr);
    this.canvas.height = Math.round(innerHeight * dpr);
    const s = Math.min(this.canvas.width / W, this.canvas.height / H);
    this.view = { s, ox: (this.canvas.width - W * s) / 2, oy: (this.canvas.height - H * s) / 2, dpr };
  }

  async boot({ camera }) {
    try { await Promise.race([Promise.all(['400 40px "ZF Jua"', '700 40px "ZF Fredoka"'].map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 1500))]); } catch (_) {}
    document.getElementById('boot').classList.add('hidden');
    // 오디오: 운영자 클릭(사용자 제스처) 한 번으로 이후 계속 사용 가능
    this.audio = new AudioEngine();
    await this.audio.resume();
    this.audio.setVolumes(this.settings.musicVolume, this.settings.sfxVolume);
    this.sfx = new Sfx(this.audio);
    this.conductor = new Conductor(this.audio.ctx);
    if (!this.params.get('autotest')) this.fullscreen(true);
    this.go(this.params.get('scene') && this.params.get('autotest') ? this.params.get('scene') : 'title', this._sceneParamsFromUrl());
    requestAnimationFrame((t) => this._loop(t));
    // 3D풍 캐릭터 준비 (게임은 바로 시작되고, 준비가 끝나면 캐릭터가 자동으로 바뀜)
    this.hdProgress = 0;
    if (!/[?&]nohd=1/.test(location.search)) setTimeout(() => buildAllHD((p) => { this.hdProgress = p; }).catch((e) => console.error('[HD] 캐릭터 준비 실패', e)), 50);
    if (camera) this.startVision();
  }

  _sceneParamsFromUrl() {
    const p = this.params;
    return { demo: p.get('demo') === '1', bots: +p.get('bots') || 0, fake: p.get('fake') };
  }

  /** @param keepEngine 인식 엔진이 이미 준비돼 있으면 다시 불러오지 않음 (카메라만 바꿀 때) */
  async startVision({ keepEngine = false } = {}) {
    this.visionState = 'loading';
    this.visionMsg = '카메라 연결 중…';
    const [cw, ch] = String(this.settings.cameraRes || '1280x720').split('x').map(Number);
    const ok = await this.camera.start(this.settings.cameraId || undefined, { width: cw, height: ch, fps: +this.settings.cameraFps || 30 });
    if (!ok) { this.visionState = 'error'; this.visionMsg = this.camera.error; return; }
    this.hub.setAspect(this.camera.aspect);
    try {
      CONFIG.vision.soloLayout = this.settings.soloLayout !== false;
      if (!(keepEngine && this.pose.landmarker)) await this.pose.init({ model: this.settings.model, delegate: this._delegate(), strategy: this.settings.detectStrategy, onProgress: (m) => { this.visionMsg = m; } });
      this.pose.start(this.camera.video, (r) => this.hub.onPose(r));
      this.visionState = 'ready';
      this.visionMsg = `인식 준비 완료 (${this.pose.delegate}, ${this.pose.modelName}, ${this.pose.strategy}, ${this.pose.source}, ${this.pose.threaded ? 'Worker' : '메인 스레드'})`;
    } catch (e) {
      console.error(e);
      this.visionState = 'error';
      this.visionMsg = '자세 인식 엔진을 불러오지 못했습니다. 로컬 서버로 실행했는지, models/ 폴더가 있는지 확인해 주세요.';
    }
  }

  /** 인식 연산 장치: 설정값, 자동이면 재서 고른 값 (아직 안 쟀으면 GPU, 그래픽 가속이 꺼진 컴퓨터는 CPU) */
  _delegate() {
    const s = this.settings;
    if (this._dlgOverride) return this._dlgOverride;
    if (s.delegate === 'GPU' || s.delegate === 'CPU') return s.delegate;
    if (s.delegateAuto === 'GPU' || s.delegateAuto === 'CPU') return s.delegateAuto;
    try { if (gpuInfo().software) return 'CPU'; } catch (_) {}
    return 'GPU';
  }

  /**
   * 인식 연산 장치 자동 선택 (처음 한 번, 처음 화면에서만): GPU 추론이 느리면 CPU 로 바꿔 재 보고 빠른 쪽을 저장한다.
   * 전자칠판처럼 그래픽 칩이 약한 기기는 CPU(XNNPACK) 쪽이 몇 배 빠른 경우가 많다.
   */
  _autoDelegate() {
    const s = this.settings;
    if (s.delegate !== 'auto' || s.delegateAuto || this.visionState !== 'ready' || this.sceneName !== 'title') return;
    if ((this.pose._inferHist || []).length < 9) return;
    const med = this.pose.inferMedian, cur = this.pose.delegate;
    const done = (d, msg) => {
      this._dlgOverride = null; this._dlgTrial = null;
      this.settings.delegateAuto = d; saveSettings(this.settings);
      if (msg) this.toast(msg, 5000);
      if (this.pose.delegate !== d) this.reloadModel();
    };
    if (!this._dlgTrial) {
      if (cur !== 'GPU' || med <= 35) return done(cur);         // GPU 가 충분히 빠르거나, 이미 CPU (그래픽 가속 꺼짐 등)
      this._dlgTrial = { gpuMed: med };
      this._dlgOverride = 'CPU';
      this.reloadModel();
      return;
    }
    if (cur !== 'CPU') return; // 아직 CPU 로 바뀌는 중
    const g = this._dlgTrial.gpuMed;
    if (med < g * 0.85) done('CPU', `인식 장치 자동 선택: CPU (한 번 인식 ${g.toFixed(0)}ms → ${med.toFixed(0)}ms)`);
    else done('GPU', `인식 장치 자동 선택: GPU (GPU ${g.toFixed(0)}ms · CPU ${med.toFixed(0)}ms)`);
  }

  async reloadModel() {
    if (this.visionState !== 'ready') return this.startVision();
    this.pose.stop();
    this.visionState = 'loading';
    try {
      CONFIG.vision.soloLayout = this.settings.soloLayout !== false;
      await this.pose.init({ model: this.settings.model, delegate: this._delegate(), strategy: this.settings.detectStrategy, onProgress: (m) => { this.visionMsg = m; } });
      this.hub.tracker.reset();
      this.pose.start(this.camera.video, (r) => this.hub.onPose(r));
      this.visionState = 'ready';
    } catch (e) { this.visionState = 'error'; this.visionMsg = String(e); }
  }

  /** 카메라 다시 연결. 여러 번 연달아 불려도 하나씩 순서대로 처리하고, 마지막 설정으로 끝난다 */
  async restartCamera({ keepEngine = true } = {}) {
    if (this._camBusy) { this._camAgain = true; return this._camBusy; }
    this._camBusy = (async () => {
      do {
        this._camAgain = false;
        this.pose.stop(); this.camera.stop(); this.hub.tracker.reset();
        await this.startVision({ keepEngine });
      } while (this._camAgain);
    })();
    try { await this._camBusy; } finally { this._camBusy = null; }
  }

  setSetting(k, v) {
    this.settings[k] = v;
    saveSettings(this.settings);
    if (k === 'musicVolume' || k === 'sfxVolume') this.audio?.setVolumes(this.settings.musicVolume, this.settings.sfxVolume);
    if (k === 'sensitivity') this.hub.setSensitivity(v);
    if (k === 'model' || k === 'detectStrategy' || k === 'soloLayout') this.reloadModel();
    if (k === 'delegate') { this.settings.delegateAuto = ''; this._dlgTrial = null; this._dlgOverride = null; saveSettings(this.settings); this.reloadModel(); }
    if (k === 'cameraFlip') { this.hub.flip = !!v; this.hub.tracker.reset(); this.toast(v ? '카메라 좌우 반전 켬' : '카메라 좌우 반전 끔', 2500); }
    if ((k === 'cameraRes' || k === 'cameraFps') && this.camera.status === 'on') {
      clearTimeout(this._camT); this._camT = setTimeout(() => this.restartCamera(), 80); // 연달아 바꾸면 한 번만 재시작
    }
    if (k === 'lowLatency' && window.confirm('저지연 그래픽 가속은 다시 불러와야 적용됩니다. 지금 다시 불러올까요?')) location.reload();
    if (k === 'graphics') this._initGfx(true);
  }
  resetSettings() { for (const k of Object.keys(DEFAULT_SETTINGS)) this.setSetting(k, DEFAULT_SETTINGS[k]); }

  go(name, params = {}) {
    if (this.scene?.exit) this.scene.exit();
    this.buttons = [];
    this.scene = this.scenes[name];
    this.sceneName = name;
    this.sceneT0 = performance.now();
    this.scene.enter?.(params);
  }

  fullscreen(on) {
    try {
      if (on && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
      else if (!on && document.fullscreenElement) document.exitFullscreen?.();
    } catch (_) {}
  }

  toast(msg, ms = 3000) { this._toast = { msg, until: performance.now() + ms }; }

  /** 화면 버튼 (마우스 운영용). 매 프레임 scene.render 에서 등록 */
  button(id, x, y, w, h, label, onClick, { color = '#ff4fd8', size = 30 } = {}) {
    const ctx = this.ctx;
    rrect(ctx, x, y, w, h, h / 2);
    ctx.fillStyle = color; ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = '#26173d'; ctx.stroke();
    text(ctx, label, x + w / 2, y + h / 2 + 2, { size, color: '#26173d', weight: 400 });
    this.buttons.push({ id, x, y, w, h, onClick });
  }

  /** 보이지 않는 클릭 영역 (카드 등 직접 그린 것을 누를 수 있게) */
  hitArea(id, x, y, w, h, onClick) { this.buttons.push({ id, x, y, w, h, onClick }); }

  _click(e) {
    const r = this.canvas.getBoundingClientRect();
    const px = (e.clientX - r.left) * (this.canvas.width / r.width);
    const py = (e.clientY - r.top) * (this.canvas.height / r.height);
    const x = (px - this.view.ox) / this.view.s, y = (py - this.view.oy) / this.view.s;
    for (const b of this.buttons) if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { this.sfx?.select(); b.onClick(); return; }
  }

  _key(e, down) {
    if (this.panel.open && e.code !== 'Escape' && e.code !== 'KeyS') return;
    if (this.settings.debugKeyboard && this.hub.debugKey(e.code, down, performance.now())) { e.preventDefault(); return; }
    if (!down) return;
    switch (e.code) {
      case 'KeyF': this.fullscreen(!document.fullscreenElement); break;
      case 'KeyS': this.panel.toggle(); break;
      case 'Escape': if (this.panel.open) this.panel.toggle(false); else if (this.sceneName !== 'title') { this.hub.unlock(); this.go('title'); } break;
      case 'Backquote': this.setSetting('showDebug', !this.settings.showDebug); break;
      case 'KeyD': if (this.sceneName === 'title') this.go('play', { demo: true }); break;
      case 'KeyC': if (this.sceneName === 'title') this.go('calibrate'); break;
      case 'KeyP': if (this.perf.record || this.settings.showDebug) { this.perf.download(this._perfMeta()); return; } this.scene?.key?.(e.code); break;
      default: this.scene?.key?.(e.code);
    }
  }

  _loop(now) {
    requestAnimationFrame((t) => this._loop(t));
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this._fpsT.push(now); while (this._fpsT.length && now - this._fpsT[0] > 1000) this._fpsT.shift();
    this.fps = this._fpsT.length;
    this.perf.frame(now);
    this.stage.decor = !!this.settings.stageDecor;
    this.hub.flip = !!this.settings.cameraFlip;
    // 인식 방식: 혼자면 전체 화면, 여럿이면 구역별 (플레이 중에는 참가 인원으로 고정)
    if (this.pose.hasSolo) {
      const conf = this.hub.tracker.tracks.filter((t) => t.confirmed).length;
      const N = this.sceneName === 'play' ? this.scene?.N : 0;
      this.pose.updateLayout(conf, N ? (N === 1 ? 'solo' : 'strips') : null);
    }
    // 플레이 인원이 정해지면 한 번에 찾을 최대 인원을 줄여 추론을 가볍게 (혼자면 1명)
    if (this.visionState === 'ready') {
      const n = this.hub.mode === 'locked' ? this.hub.numLocked || 0 : 0;
      this.pose.setPlayers(n);
      // 2인: 두 플레이어 자리를 가운데에 둔 '짝 창'으로 각각 인식 (카메라 원본 좌표로 되돌려 넘김)
      if (n === 2) {
        const xs = this.hub.slots.slice(0, 2).map((s) => s.screenX).filter((x) => typeof x === 'number').map((x) => (this.hub.flip ? x : 1 - x));
        this.pose.setPairTargets(xs.length === 2 ? xs : null);
      } else this.pose.setPairTargets(null);
    }
    this._autoDelegate();
    this.perf.tick(now, { scene: this.sceneName, ...this._perfMeta() });
    this.conductor?.tick();
    this._autoQuality(dt);
    const ctx = this.ctx, v = this.view;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(v.s, 0, 0, v.s, v.ox, v.oy);
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    this.buttons = [];
    const tScene = performance.now();
    try {
      this.scene.update?.(dt, now);
      this.scene.render(ctx, dt, now);
    } catch (e) {
      // 한 프레임의 오류가 게임 전체를 멈추지 않도록
      console.error('[scene error]', e);
      this._lastErr = String(e?.stack || e);
    }
    const tOver = performance.now();
    this.perf.add('scene', tOver - tScene);
    this._overlay(ctx, now);
    ctx.restore();
    this.perf.add('overlay', performance.now() - tOver);
  }

  /** 속도 진단 창 열기 (설정 → 속도 진단) */
  diagnose() { this.diag.open(); }
  saveSettingsNow() { saveSettings(this.settings); }

  _perfMeta() {
    const st = this.pose.stats;
    return { gfx: this.stage.quality, gfxLevel: this.gfxLevel, res: this.view?.dpr, canvas: `${this.canvas.width}x${this.canvas.height}`, poseFps: st.fps, inferMs: +st.inferMs.toFixed(1), poseThread: this.pose.threaded ? 'worker' : 'main', delegate: this.pose.delegate, strategy: this.pose.strategy };
  }

  /** 그래픽 설정 적용 (고정 모드) 또는 자동 모드 시작 단계 결정 */
  _initGfx(changed = false) {
    const g = this.settings.graphics;
    if (g === 'high' || g === 'medium' || g === 'low') { this._applyGfx({ q: g, res: 1.25 }); this.gfxLevel = null; return; }
    // 자동: 지난번에 찾은 단계보다 한 단계 높게 시작해 다시 시험 (장비·환경이 좋아졌으면 자연스럽게 회복)
    const saved = changed ? 0 : Math.max(0, Math.min(GFX_LEVELS.length - 1, this.settings.gfxAutoLevel | 0));
    this.gfxLevel = Math.max(0, saved - 1);
    this._applyGfx(GFX_LEVELS[this.gfxLevel]);
  }

  _applyGfx({ q, res }) {
    this.stage.quality = q;
    this.stage.lightRes = q === 'medium' ? 0.4 : 0.5;
    if (this.resCap !== res) { this.resCap = res; if (this.view) this._resize(); }
  }

  /**
   * 그래픽 품질 자동 조절: 플레이 중 최근 2초 평균 fps 가 51(60의 85%) 미만으로 2초 이상 머물면 한 단계 낮춘다
   * (단계 사이 최소 3초). 낮췄는데 fps 가 8% 이상 오르지 않으면(예: 노트북 절전으로 30fps 고정) 화질만 손해이므로
   * 원래 단계로 되돌리고 이번 실행 동안은 더 낮추지 않는다. 찾은 단계는 저장해 다음 곡·다음 실행에 쓴다.
   */
  _autoQuality(dt) {
    if (this.settings.graphics !== 'auto' || this.gfxLevel == null) return;
    const s = this.perf.summary();
    if (!s) return;
    const now = performance.now();
    if (this.sceneName !== 'play') { this._slowT = 0; this._gfxTrial = null; return; }
    if (now - (this._gfxChangedAt || 0) < 3000) { this._slowT = 0; return; }
    // 직전 단계 변경의 효과 확인
    const tr = this._gfxTrial;
    if (tr) {
      this._gfxTrial = null;
      if (s.fps < tr.fps * 1.08) {
        this._setGfxLevel(tr.from, now);
        this._gfxLocked = true;
        console.info(`[graphics] 단계를 낮춰도 fps 가 오르지 않아(${tr.fps.toFixed(0)}→${s.fps.toFixed(0)}) 단계 ${tr.from} 으로 되돌리고 고정`);
        return;
      }
    }
    if (this._gfxLocked) return;
    if (s.fps < 60 * 0.85) this._slowT = (this._slowT || 0) + dt; else this._slowT = Math.max(0, (this._slowT || 0) - dt * 0.5);
    if (this._slowT > 2 && this.gfxLevel < GFX_LEVELS.length - 1) {
      // 고해상도 화면이 아니면 해상도 단계는 차이가 없으므로 건너뜀
      let next = this.gfxLevel + 1;
      const eff = (L) => `${L.q}|${Math.min(window.devicePixelRatio || 1, L.res)}`;
      while (next < GFX_LEVELS.length - 1 && eff(GFX_LEVELS[next]) === eff(GFX_LEVELS[this.gfxLevel])) next++;
      this._gfxTrial = { from: this.gfxLevel, fps: s.fps };
      console.info(`[graphics] 자동 조절 → 단계 ${next} (${GFX_LEVELS[next].q}, 배율 ${GFX_LEVELS[next].res}) · 최근 ${s.fps.toFixed(0)}fps`);
      this._setGfxLevel(next, now);
    }
  }

  _setGfxLevel(level, now) {
    this.gfxLevel = level;
    this._applyGfx(GFX_LEVELS[level]);
    this._slowT = 0; this._gfxChangedAt = now;
    this.settings.gfxAutoLevel = level; saveSettings(this.settings);
  }

  _overlay(ctx, now) {
    // 카메라/엔진 오류 배너
    const camBad = this.camera.status === 'error' || this.camera.status === 'ended' || this.visionState === 'error';
    if (camBad && this.sceneName !== 'play') {
      rrect(ctx, 360, 6, 1200, 54, 20); ctx.fillStyle = 'rgba(200,20,60,0.92)'; ctx.fill();
      text(ctx, `⚠ ${this.camera.error || this.visionMsg}  (S: 설정 → 카메라 재연결)`, W / 2, 33, { size: 22, maxW: 1160 });
    } else if (this.visionState === 'loading') {
      text(ctx, this.visionMsg, W / 2, 1050, { size: 24, color: '#ffd23e', stroke: '#14062b' });
    }
    if (!/[?&]nohd=1/.test(location.search) && this.hdProgress !== undefined && this.hdProgress < 1) {
      text(ctx, `캐릭터 준비 중… ${Math.round(this.hdProgress * 100)}%`, W - 20, H - 20, { size: 20, align: 'right', color: '#bfe6ff', stroke: '#26173d', strokeW: 4 });
    }
    if (this._toast && now < this._toast.until) {
      rrect(ctx, 460, 120, 1000, 70, 24); panelFill(ctx, 120, 70, 0.92);
      text(ctx, this._toast.msg, W / 2, 155, { size: 26, maxW: 960 });
    }
    if (this.settings.showDebug) {
      const st = this.pose.stats, conf = this.hub.tracker.tracks.filter((t) => t.confirmed).length;
      const lines = [
        `render ${this.fps}fps (gfx ${this.stage.quality}${this.gfxLevel != null ? ' L' + this.gfxLevel : ''} x${this.view.dpr}) | pose ${st.fps}fps ${st.inferMs.toFixed(1)}ms | poses ${st.poses} | tracks ${conf} | mode ${this.hub.mode}`,
        `delegate ${this.pose.delegate} ${this.pose.threaded ? 'worker' : 'main'}${this.pose.workerError ? '(' + this.pose.workerError.slice(0, 40) + ')' : ''} model ${this.pose.modelName} ${this.pose.strategy}${this.pose.hasSolo ? '/' + this.pose.layout + (this.pose.layout === 'solo' ? '(' + this.pose.soloModelName + ')' : '') : ''} drop ${this.pose.stats.dropped || 0} | audio outLat ${((this.audio?.ctx.outputLatency || 0) * 1000).toFixed(0)}ms base ${((this.audio?.ctx.baseLatency || 0) * 1000).toFixed(0)}ms | latencyComp ${this.settings.latencyMs}ms`,
        ...this.hub.slots.filter((s) => s.trackId !== null).map((s) => `P${s.i + 1} track ${s.trackId} ${s.status} [${s.active.join(' ')}] knee ${s.rec?.kneeDebug ? `${(s.rec.kneeDebug.rL ?? 0).toFixed(2)}/${(s.rec.kneeDebug.rR ?? 0).toFixed(2)}` : '-'}`),
      ];
      lines.push(this.perf.line());
      if (this._lastErr) lines.push('ERR ' + this._lastErr.slice(0, 120));
      ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(0, 0, 1500, 24 + lines.length * 26);
      lines.forEach((l, i) => text(ctx, l, 12, 22 + i * 26, { size: 18, align: 'left', weight: 600, font: 'monospace', maxW: 1480 }));
    }
  }
}

// 일반 실행/단일 HTML 빌드 모두에서 DOM 준비 후 한 번만 시작
if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', () => { window.app = new App(); });
else window.app = new App();
export { CONFIG };
