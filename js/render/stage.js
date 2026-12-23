// 100주년 겨울밤 갈라 파티 무대
//  carpet(레드카펫 도착) → party(기념홀 파티) → spot(스포트라이트 쇼) → finale(불꽃놀이 피날레)
//  구간이 바뀌면 금술 달린 벨벳 커튼이 닫혔다 열리며 다음 무대로 전환된다.
import { paintCarpet, paintParty, paintSpot, paintGalaFinale, GalaFx, W, H } from './party.js';
import { Snow, snowflake } from './winter.js';
import { drawCritter, dancePose, CAST } from './rig.js';
import { drawHD, hdReady, mouseDancer } from './hd/cast.js';
import { buildBackFrames, BACK_KIND_NAMES, CROWD_SPRITE } from './hd/crowd.js';
import { mulberry32 } from '../vision/virtualPlayers.js';

export { W, H };
const TAU = Math.PI * 2;
const FESTIVE = ['#ff5fc8', '#3ef0e0', '#ffd23e', '#b98cff', '#ffffff', '#ff9a5a'];
// 예전 장면 이름도 받아 준다
const ALIAS = { street: 'carpet', market: 'party', gala: 'spot' };

// 장면별 밴드 배치: [캐릭터, x, 바닥 y, 크기, 춤 스타일]
const STAGE_BAND = (y) => [['moose', 600, y, 1.0, 'brass'], ['penguin', 770, y, 1.0, 'hype'], ['diva', 960, y, 1.15, 'sing'], ['penguin', 1150, y, 1.0, 'hype'], ['bear', 1320, y, 1.0, 'drum'], ['dj', 1490, y, 0.95, 'dj']];
const BANDS = {
  carpet: [['diva', 1000, 800, 1.1, 'sing'], ['penguin', 1150, 800, 1.0, 'hype'], ['moose', 1300, 800, 1.0, 'brass'], ['bear', 1470, 800, 0.95, 'drum']],
  party: STAGE_BAND(716),
  spot: STAGE_BAND(716),
  finale: STAGE_BAND(766),
};
// 장면별 무대 위치 (조명 기준점)
const HALL = { party: { by: 650, s: 0.92 }, spot: { by: 650, s: 0.92 }, finale: { by: 700, s: 0.66 } };
// 외벽 눈꽃 조명 위치 (건물 기준 좌표, 크기)
const FLAKES = [[0, -370, 1.0], [-505, -300, 0.55], [505, -300, 0.55], [-800, -330, 0.45], [800, -330, 0.45]];
// 작은 쥐 댄서 [x, y, 크기, 종류]
const MICE = {
  carpet: [[330, 900, 1.0, 0], [420, 920, 0.95, 1], [520, 895, 1.0, 2], [1560, 905, 1.0, 1], [1650, 925, 0.95, 3]],
  party: [[430, 800, 0.8, 0], [500, 812, 0.78, 1], [1420, 812, 0.78, 2], [1490, 800, 0.8, 3]],
  spot: [], finale: [],
};

export class Stage {
  constructor() {
    this.fx = new GalaFx();
    this.paint();
    this.scene = 'finale';
    this.prev = null;
    this.trans = 1;            // 0→1 전환 진행
    this.gate = false;
    this.snow = new Snow(280);
    this.mood = null; this.moodUntil = 0; // 무대 캐릭터 표정 (콤보·미션에 반응)
    this.quality = 'high';   // 'high' | 'medium' | 'low' (느린 컴퓨터에서 자동으로 낮춤)
    this.lightRes = 0.5;
    this.decor = false;      // 무대 장식(떨어지는 눈·꽃가루·폭죽·밴드 캐릭터·쥐 댄서·관객). false 면 모두 그리지 않음 (설정 stageDecor)     // 조명 버퍼 해상도 (화면 대비). 1 이면 버퍼 없이 화면에 직접
    this.particles = [];
    this.flash = 0;
    this.cheer = 0;
    this._lastFw = -1; this._lastPop = -1;
    const r = mulberry32(42);
    // 앞줄 관객: 무대를 바라보는 뒷모습. 뒷줄(작고 어둡게) → 앞줄 순서로 그린다.
    const COATS = ['#5a3a8a', '#2f4a8a', '#8a2f62', '#2f6a7a', '#6a4a2a', '#3a2a5a', '#8a5a9a', '#2a5a4a'];
    const HOLDS = ['wave', 'wave', 'wave', 'clap', 'pump', 'stick', 'stick', 'phone', 'phone'];
    const HATS = [null, null, null, 'beanie', 'party', 'glow'];
    const mk = (i, x, y, s, back) => {
      const kind = BACK_KIND_NAMES[Math.floor(r() * BACK_KIND_NAMES.length)];
      const earsBusy = ['rabbit', 'deer', 'giraffe', 'sheep', 'elephant'].includes(kind);
      let hat = HATS[Math.floor(r() * HATS.length)]; if (earsBusy && hat && hat !== 'glow') hat = null;
      return { x, y, s, back, ph: r(), seed: i, spec: { kind, coat: COATS[Math.floor(r() * COATS.length)], scarf: r() < 0.6 ? FESTIVE[i % 5] : null, hat, hold: HOLDS[Math.floor(r() * HOLDS.length)], stick: FESTIVE[(i + 1) % 4], seed: i } };
    };
    this.crowd = [];
    for (let i = 0; i < 17; i++) this.crowd.push(mk(i, 60 + i * 113 + r() * 30, 975 + r() * 12, 0.66 + r() * 0.08, true));
    for (let i = 0; i < 16; i++) this.crowd.push(mk(100 + i, 20 + i * 124 + r() * 40, 1012 + r() * 26, 0.86 + r() * 0.16, false));
    this.crowdFrames = this.crowd.map(() => null); this._crowdNext = 0; // 화면을 멈추지 않도록 몇 명씩 나눠 그림
    // 글꼴이 늦게 로드되면 배경 글자(100 메달)를 다시 그림
    try { document.fonts?.ready.then(() => this.paint()); } catch (_) {}
  }

  paint() { this.bgs = { carpet: paintCarpet(), party: paintParty(), spot: paintSpot(), finale: paintGalaFinale() }; }

  /** 무대 캐릭터 표정 지정 (expr, 지속 초) */
  setMood(expr, sec = 1.5) { this.mood = expr; this.moodUntil = performance.now() + sec * 1000; }
  _moodNow() { return this.mood && performance.now() < this.moodUntil ? this.mood : null; }

  /** 관객 카메라 플래시 (판정·콤보 반응) */
  cameraFlash(n = 3) { this.fx.pop(n); }

  /** 관객 뒷모습 준비 (한 프레임에 몇 명씩) */
  _buildCrowdStep(n = 1) {
    for (let k = 0; k < n && this._crowdNext < this.crowd.length; k++, this._crowdNext++) {
      try { this.crowdFrames[this._crowdNext] = buildBackFrames(this.crowd[this._crowdNext].spec); } catch (e) { console.error('[crowd]', e); }
    }
  }
  _drawCrowd(ctx, beat, intensity) {
    const { w, h, ox, oy } = CROWD_SPRITE;
    const b = Math.floor(beat);
    for (let i = 0; i < this.crowd.length; i++) {
      const c = this.crowd[i], fr = this.crowdFrames[i];
      if (!fr) continue;
      const ph = c.ph, hold = c.spec.hold;
      let f = 0;
      if (hold === 'wave') f = (b + c.seed) % 8 === 0 ? 2 : (b + c.seed) % 2;
      else if (hold === 'clap') f = Math.floor(beat * 2 + ph) % 2;
      else if (hold === 'pump') f = Math.floor(beat * 2 + ph * 2) % 2;
      else if (hold === 'stick') f = [0, 1, 0, 2][(b + c.seed) % 4];
      else f = (b + c.seed) % 4 === 0 ? 1 : 0;
      const jump = Math.abs(Math.sin(((beat + ph) % 1) * Math.PI)) * (3 + intensity * 12) * c.s;
      const sway = Math.sin((beat + ph * 2) * Math.PI) * 4 * c.s;
      if (c.back) ctx.globalAlpha = 0.85;
      ctx.drawImage(fr[f], c.x + sway - ox * c.s, c.y - jump - oy * c.s, w * c.s, h * c.s);
      ctx.globalAlpha = 1;
    }
  }

  setScene(name, gate = false) {
    name = ALIAS[name] || name;
    if (!this.bgs[name] || name === this.scene) return;
    this.prev = this.scene; this.scene = name; this.trans = 0; this.gate = gate;
  }

  burst(x, y, n = 30, colors = FESTIVE, speed = 9, shape = 'flake') {
    if (!this.decor) return; // 장식 끔: 터지는 효과(눈꽃·반짝이 점) 없음
    for (let i = 0; i < n && this.particles.length < 480; i++) {
      const a = Math.random() * TAU, v = speed * (0.3 + Math.random());
      this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 3, life: 1, c: colors[i % colors.length], s: 6 + Math.random() * 9, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, shape: shape === 'mix' ? (i % 2 ? 'flake' : 'conf') : shape });
    }
  }
  confettiRain(n = 80) {
    if (this._stillMode || !this.decor) return; // 정지 모드·장식 끔: 화면 전체에 쏟아지는 꽃가루(눈처럼 보임) 생략
    for (let i = 0; i < n && this.particles.length < 480; i++) this.particles.push({ x: Math.random() * W, y: -20 - Math.random() * 300, vx: (Math.random() - 0.5) * 2, vy: 2 + Math.random() * 3, life: 1.8, c: FESTIVE[i % FESTIVE.length], s: 8 + Math.random() * 10, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.2, rain: true, shape: i % 3 ? 'conf' : 'flake' });
  }
  /** 불꽃 한 발 (x, 터지는 높이) */
  firework(x, y) { if (this.decor) this.fx.fw.launch(x, y); }

  _drawScene(ctx, name, o, alpha) {
    if (alpha <= 0) return;
    // 배경 그림을 지정하면(플레이 화면) 모든 장면에서 그 그림 한 장을 쓴다
    const img = o.bgImage;
    if (img && img.complete && img.naturalWidth) {
      ctx.save(); ctx.globalAlpha = alpha; ctx.drawImage(img, 0, 0, W, H); ctx.restore();
      return;
    }
    if (!this.decor) {
      // 장식 끔: 무대 장면(배경·스포트라이트·창문 불빛·외벽 눈꽃·빛 안개·보케)을 멈춘 모습 한 장으로 그려 두고 붙인다.
      // 매 프레임 그리기가 화면 1장 붙이기로 줄어든다. 저장할 때는 조명도 원래 해상도로 그려 더 선명하다.
      const layer = this._stillLayer(ctx, `scene:${name}:${this.quality}`, (L) => {
        const res = this.lightRes; this.lightRes = 1;
        try { this._paintScene(L, name, { ...o, t: 0, beat: 0.35, intensity: 0.5, cheer: 0 }, 1); } finally { this.lightRes = res; }
      });
      ctx.save(); ctx.globalAlpha = alpha; ctx.drawImage(layer, 0, 0, W, H); ctx.restore();
      return;
    }
    this._paintScene(ctx, name, o, alpha);
  }

  _paintScene(ctx, name, o, alpha) {
    const fx = this.fx;
    ctx.save(); ctx.globalAlpha = alpha;
    ctx.drawImage(this.bgs[name], 0, 0);
    const { t, beat, intensity } = o;
    const pulse = Math.pow(1 - (beat % 1), 3);
    const low = this.quality === 'low', med = this.quality === 'medium';
    const A = (a) => alpha * Math.max(0, Math.min(1, a));
    ctx.globalCompositeOperation = 'lighter';
    // 불꽃놀이는 선이 또렷해야 하므로 원래 해상도로 직접 그린다
    if (name === 'finale') { ctx.globalAlpha = alpha; fx.fw.draw(ctx, fx); }
    // 조명(빔·창문 번짐·역광·외벽 눈꽃)은 모두 '빛 더하기(lighter)'라서
    // 반 해상도 빛 버퍼에 모아 그린 뒤 한 번만 더해도 결과가 같다. 원래 흐릿한 빛이라 해상도 차이가 거의 보이지 않고,
    // 화면 전체를 여러 번 덧칠하던 비용이 약 1/4 로 줄어든다.
    const L = name === 'carpet' || low ? ctx : this._lightLayer(ctx); // 조명이 적은 장면은 버퍼 비용이 더 커서 직접 그림
    if (name === 'carpet') {
      // 하늘을 훑는 서치라이트
      for (let i = 0; i < 3; i++) fx.beam(L, i === 1 ? 'violet' : 'white', 1140 + i * 100, 590, Math.sin(t * 0.35 + i * 2.1) * 0.55, 900, 130, A(0.2 + intensity * 0.12));
      L.globalAlpha = A(0.35 + pulse * 0.25); L.drawImage(fx.glow.pink, 1000, 420, 480, 300);
    } else {
      const h = HALL[name];
      // 창문 불빛 (박자에 맞춰 숨 쉬듯)
      L.globalAlpha = A((name === 'spot' ? 0.2 : 0.35) + pulse * 0.5 * (0.4 + intensity));
      if (!low) L.drawImage(name === 'finale' ? fx.hallGlow.finale : fx.hallGlow.party, 0, 0, W, H);
      // 외벽에 비친 눈꽃 조명
      FLAKES.forEach(([lx, ly, k], i) => {
        const on = name === 'spot' ? (Math.floor(beat) % FLAKES.length === i ? 1 : 0.25) : 0.45;
        const a = A((on * (0.4 + pulse * 0.6)) * (name === 'party' ? 0.6 : 1));
        if (a < 0.02) return;
        const x = 960 + lx * h.s, y = h.by + ly * h.s, s = 230 * k * h.s * (1 + pulse * 0.06);
        L.save(); L.globalAlpha = a; L.translate(x, y); L.rotate(t * 0.2 + i); L.drawImage(fx.flakeImg, -s / 2, -s / 2, s, s); L.restore();
      });
      // 무대 뒤 역광
      const sy = h.by + 30;
      if (!low) { L.globalAlpha = A(0.45 + pulse * 0.25 + (name === 'spot' ? 0.1 : 0)); L.drawImage(fx.glow.pink, 960 - 620, sy - 420, 1240, 700); }
      L.globalAlpha = A(0.5 + pulse * 0.3); L.drawImage(fx.glow.white, 960 - 260, sy - 260, 520, 380);
      // 조명 빔
      const n = name === 'spot' ? (low ? 4 : med ? 6 : 8) : name === 'finale' ? (low ? 3 : med ? 5 : 6) : (low ? 2 : med ? 3 : 4);
      const sp = name === 'spot' ? 0.9 : 0.45;
      for (let i = 0; i < n; i++) {
        const u = n === 1 ? 0.5 : i / (n - 1), x = 960 + (u - 0.5) * 1100, side = u < 0.5 ? -1 : 1;
        const ang = side * (0.12 + Math.abs(u - 0.5) * 0.6) + Math.sin(t * sp + i * 1.7) * (name === 'spot' ? 0.45 : 0.22);
        const col = name === 'finale' ? (i % 2 ? 'teal' : 'violet') : ['pink', 'violet', 'white', 'violet', 'pink', 'teal', 'white', 'pink'][i % 8];
        fx.beam(L, col, x, sy + 50, ang, 1000, 150, A((name === 'spot' ? 0.32 : 0.2) + pulse * 0.22 * intensity));
      }
      if (name === 'spot') { // 위에서 내리꽂는 핀 조명 (디바)
        fx.beam(L, 'white', 960 + Math.sin(t * 0.7) * 40, -40, Math.PI, 820, 280, A(0.3 + pulse * 0.25));
      }
    }
    if (L !== ctx) { ctx.globalAlpha = 1; ctx.drawImage(L.canvas, 0, 0, W, H); }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = alpha;
    // 정지 모드(플레이 중 기본): 쥐 댄서·무대 캐릭터를 정지 자세로 한 번만 그려 둔 그림을 붙인다 (매 프레임 수십 번 그리기 → 1번)
    const chars = this.decor && o.showBand !== false; // 장식을 끄면 무대 캐릭터·쥐 댄서 없음
    const stillBand = chars && o.still && hdReady();
    if (stillBand) {
      const layer = this._stillLayer(ctx, 'band:' + name + ':' + (low && o.busy ? 1 : 0), (L) => this._drawBandLayer(L, name, { ...o, beat: 0, intensity: 0.5, cheer: 0 }, low, true));
      ctx.globalAlpha = alpha; ctx.drawImage(layer, 0, 0, W, H);
    }
    // 작은 쥐 댄서 (무대 가장자리·카펫)
    if (chars && !stillBand) this._drawBandLayer(ctx, name, o, low, false);
    // 분홍·보라 빛 안개 + 초점 밖 전구
    if (!low) {
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = A({ carpet: 0.3, party: 0.42, spot: 0.5, finale: 0.4 }[name] + pulse * 0.12 * intensity);
      ctx.drawImage(fx.haze, 0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over';
    }
    if (name === 'party' || name === 'finale') { ctx.globalCompositeOperation = 'lighter'; fx.drawBokeh(ctx, t, pulse * intensity, alpha * (low ? 0.6 : 0.85)); ctx.globalCompositeOperation = 'source-over'; }
    ctx.restore();
  }

  /** 빛 버퍼 준비: 지우고, 화면 배율 × lightRes 로 맞춘 컨텍스트를 돌려준다 (lightRes>=1 이면 화면에 직접) */
  _lightLayer(ctx) {
    const res = this.lightRes;
    if (!(res > 0 && res < 1)) return ctx;
    const k = Math.abs(ctx.getTransform().a) * res;
    const bw = Math.max(1, Math.ceil(W * k)), bh = Math.max(1, Math.ceil(H * k));
    let c = this._light;
    if (!c || c.width !== bw || c.height !== bh) {
      c = this._light = document.createElement('canvas'); c.width = bw; c.height = bh;
      this._lightCtx = c.getContext('2d');
    }
    const L = this._lightCtx;
    L.setTransform(1, 0, 0, 1, 0, 0); L.globalAlpha = 1; L.globalCompositeOperation = 'source-over';
    L.clearRect(0, 0, bw, bh);
    L.setTransform(k, 0, 0, k, 0, 0);
    L.globalCompositeOperation = 'lighter';
    return L;
  }

  /** 쥐 댄서 + 무대 캐릭터 (still: 정지 자세·기본 표정) */
  _drawBandLayer(ctx, name, o, low, still) {
    const { t, beat, intensity } = o;
    if (hdReady() && o.showBand !== false) {
      for (const [x, y, s, v] of MICE[name]) {
        const ph = (beat + v * 0.25) % 1, hop = still ? 0 : Math.abs(Math.sin(ph * Math.PI)) * 10 * s;
        const img = mouseDancer(v, still ? 0 : Math.floor(beat + v) % 2);
        if (img) ctx.drawImage(img, x - 40 * s, y - 120 * s - hop, 80 * s, 124 * s);
      }
    }
    if (o.showBand !== false && !(low && o.busy)) {
      const cheer = still ? 0 : Math.max(o.cheer || 0, this.cheer);
      for (const [key, x, y, sc, style] of BANDS[name]) {
        const pose = dancePose(style, beat, intensity, cheer, x * 0.01);
        // 표정: 분위기(콤보·미션) > 환호 > 노래/춤 기본
        pose.expr = still ? 'happy' : this._moodNow() || (cheer > 0.3 ? 'joy' : style === 'sing' ? (Math.floor(beat) % 8 === 7 ? 'happy' : 'sing') : intensity > 0.6 ? 'happy' : 'normal');
        if (!(hdReady() && drawHD(ctx, key, pose, x, y, sc, still ? 0 : t))) drawCritter(ctx, CAST[key], pose, x, y, sc, still ? 0 : t);
      }
    }
  }

  /** 정지 그림 캐시: 화면 배율에 맞춘 투명 캔버스에 한 번 그려 두고 재사용 (배율·장면이 바뀌면 다시) */
  _stillLayer(ctx, key, paint) {
    const k = Math.abs(ctx.getTransform().a) || 1;
    const bw = Math.ceil(W * k), bh = Math.ceil(H * k);
    const cache = (this._still ||= new Map());
    const id = key + '@' + bw + 'x' + bh;
    let c = cache.get(id);
    if (!c) {
      if (cache.size > 6) cache.clear(); // 화면 크기 그림이라 메모리를 아끼려고 최대 6장
      c = document.createElement('canvas'); c.width = bw; c.height = bh;
      const L = c.getContext('2d'); L.setTransform(k, 0, 0, k, 0, 0);
      paint(L);
      cache.set(id, c);
    }
    return c;
  }

  /** o: { t, beat, intensity 0~1, dt, showBand, cheer, scene, gate, fireworks, still } */
  draw(ctx, o) {
    const t0 = performance.now();
    this._draw(ctx, o);
    this.prof?.add('stage', performance.now() - t0);
  }

  _draw(ctx, o) {
    this._stillMode = !!o.still;
    const { t = 0, beat = 0, intensity = 0.3, dt = 1 / 60 } = o;
    const want = ALIAS[o.scene] || o.scene;
    if (want && want !== this.scene) this.setScene(want, !!o.gate);
    const D = this.gate ? 1.4 : 0.6;
    this.trans = Math.min(1, this.trans + dt / D);
    // 불꽃놀이: 피날레에서 박자에 맞춰 (타이틀은 가끔)
    const fw = o.fireworks === undefined ? true : o.fireworks;
    if (this.scene === 'finale' && fw && this.decor) {
      const every = fw === 'gentle' ? 4 : intensity > 0.75 ? 1 : 2;
      const bi = Math.floor(beat);
      if (bi !== this._lastFw && bi % every === 0) {
        this._lastFw = bi;
        const k = fw === 'gentle' ? 1 : 1 + (intensity > 0.85 ? 1 : 0);
        for (let i = 0; i < k; i++) this.firework(200 + Math.random() * 1520, 110 + Math.random() * 240);
      }
    }
    this.fx.fw.update(dt);
    const opts = { ...o, t, beat, intensity };
    if (this.trans < 1 && this.prev) {
      if (this.gate) {
        this._drawScene(ctx, this.trans < 0.5 ? this.prev : this.scene, opts, 1);
        this._curtain(ctx, this.trans, t);
      } else {
        this._drawScene(ctx, this.prev, opts, 1);
        this._drawScene(ctx, this.scene, opts, this.trans);
      }
    } else this._drawScene(ctx, this.scene, opts, 1);

    // 안내 화면(밴드 없음)에서는 글자가 잘 보이도록 배경을 살짝 어둡게
    if (o.showBand === false) { ctx.fillStyle = 'rgba(12,2,28,0.42)'; ctx.fillRect(0, 0, W, H); }
    this.fwOverlay = !!o.fwOverlay;
    // 카메라 플래시: 레드카펫에서는 기자들이 쉴 새 없이, 그 외에는 관객석에서 가끔
    const bi = Math.floor(beat * 2);
    if (bi !== this._lastPop && this.decor) {   // 장식 끔: 카메라 플래시 없음
      this._lastPop = bi;
      if (this.scene === 'carpet' && o.showBand !== false) { if (Math.random() < 0.7) this.fx.pop(1, [40, 380, 360, 560]); if (Math.random() < 0.7) this.fx.pop(1, [1560, 380, 1900, 560]); }
      if (Math.random() < 0.25 + intensity * 0.35) this.fx.pop(1);
    }
    // 관객 (무대를 바라보는 뒷모습, 박자에 맞춰 손을 흔들고 뛴다)
    if (this.decor && this._crowdNext < this.crowd.length) this._buildCrowdStep();
    if (!this.decor) { /* 장식 끔: 관객 없음 */ }
    else if (o.still && this._crowdNext >= this.crowd.length) {
      ctx.drawImage(this._stillLayer(ctx, 'crowd', (L) => this._drawCrowd(L, 0, 0)), 0, 0, W, H);
    } else this._drawCrowd(ctx, beat, intensity);
    if (this.decor) this.fx.drawFlashes(ctx, dt);
    // 눈 (열기가 오를수록 더 많이)
    if (!o.still && this.decor) this.snow.draw(ctx, dt, (0.22 + intensity * 0.4) * (this.quality === 'low' ? 0.5 : this.quality === 'medium' ? 0.75 : 1), Math.sin(t * 0.2) * 0.5);
    if (!this.decor) this.flash = 0;          // 장식 끔: 화면 전체 번쩍임 없음
    if (this.flash > 0.01) { ctx.fillStyle = `rgba(255,225,245,${this.flash * 0.28})`; ctx.fillRect(0, 0, W, H); this.flash *= Math.pow(0.02, dt); }
    this.cheer *= Math.pow(0.4, dt);
  }

  // 벨벳 커튼 전환: 닫힘(0~0.4) → 다음 무대(0.6~) → 열림
  _curtain(ctx, k, t) {
    const close = k < 0.4 ? k / 0.4 : k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
    const e = 1 - Math.pow(1 - close, 3);
    const half = (W / 2) * e + 2;
    for (const sg of [-1, 1]) {
      const x0 = sg < 0 ? 0 : W - half;
      if (!this._curtainPat) {
        const c = document.createElement('canvas'); c.width = 120; c.height = 8; const x = c.getContext('2d');
        const g = x.createLinearGradient(0, 0, 120, 0);
        [[0, '#4a0832'], [0.3, '#b0145e'], [0.5, '#ff4fae'], [0.7, '#b0145e'], [1, '#4a0832']].forEach(([o, col]) => g.addColorStop(o, col));
        x.fillStyle = g; x.fillRect(0, 0, 120, 8); this._curtainPat = ctx.createPattern(c, 'repeat');
      }
      ctx.save(); ctx.beginPath(); ctx.rect(x0, 0, half, H); ctx.clip();
      ctx.translate(sg < 0 ? half : x0, 0); ctx.fillStyle = this._curtainPat; ctx.fillRect(-W, 0, W * 2, H);
      ctx.restore();
      ctx.fillStyle = 'rgba(20,0,20,0.3)'; ctx.fillRect(x0, H * 0.82, half, H * 0.18);
      // 금술 테두리 + 아래 술 장식
      const ex = sg < 0 ? half : W - half;
      ctx.fillStyle = '#f2c14e'; ctx.fillRect(ex - 7, 0, 14, H);
      ctx.fillStyle = '#ffe9a8'; ctx.fillRect(ex - 2, 0, 4, H);
      ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 3;
      for (let x = x0; x < x0 + half; x += 10) { ctx.beginPath(); ctx.moveTo(x, H - 40); ctx.lineTo(x, H - 10); ctx.stroke(); }
      ctx.fillStyle = '#f2c14e'; ctx.fillRect(x0, H - 46, half, 8);
    }
    // 위 주름 장식
    ctx.fillStyle = '#7a0c4a'; for (let x = 0; x < W; x += 160) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.quadraticCurveTo(x + 80, 120 * e, x + 160, 0); ctx.fill(); }
    ctx.fillStyle = '#f2c14e'; ctx.fillRect(0, 0, W, 10);
    if (close > 0.8) {
      ctx.save(); ctx.globalAlpha = (close - 0.8) / 0.2;
      ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 12; ctx.lineCap = 'round';
      snowflake(ctx, W / 2, H / 2, 120, t);
      ctx.restore();
    }
  }

  /** 파티클 (UI 위에 그림) */
  drawFx(ctx, dt = 1 / 60) {
    const t0 = performance.now();
    this._drawFx(ctx, dt);
    this.prof?.add('fx', performance.now() - t0);
  }

  _drawFx(ctx, dt) {
    // 피날레 플레이 중: 불꽃이 트랙에 가려지지 않게 위에 한 번 더 (반투명)
    if (this.fwOverlay && this.scene === 'finale') { ctx.save(); ctx.globalAlpha = 0.45; this.fx.fw.draw(ctx, this.fx); ctx.restore(); }
    const k = Math.min(3, dt * 60);
    for (const p of this.particles) {
      p.x += p.vx * k; p.y += p.vy * k; p.rot += p.vr * k;
      if (p.drag) { p.vx *= 0.96; p.vy = p.vy * 0.96 + 0.08 * k; p.life -= 0.02 * k; }
      else { p.vy += (p.rain ? 0.02 : 0.22) * k; p.vx *= 0.99; p.life -= (p.rain ? 0.004 : 0.016) * k; }
    }
    this.particles = this.particles.filter((p) => p.life > 0 && p.y < H + 40);
    for (const p of this.particles) {
      ctx.save(); ctx.globalAlpha = Math.min(1, p.life);
      if (p.shape === 'flake') { ctx.strokeStyle = p.c; ctx.lineWidth = 2.5; ctx.lineCap = 'round'; snowflake(ctx, p.x, p.y, p.s, p.rot); }
      else if (p.shape === 'spark') { ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.s * Math.min(1, p.life), 0, TAU); ctx.fill(); }
      else { ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); }
      ctx.restore();
    }
  }
}
