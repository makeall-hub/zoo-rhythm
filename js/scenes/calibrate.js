// 지연 보정: 박자 소리에 맞춰 한 손을 들었다 내리기 10회 → 평균 지연을 측정해 판정 보정값으로 사용
// (카메라 처리 지연 + 사람이 동작 임계값에 도달하는 시간 차이를 한 번에 보정)
import { W } from '../render/stage.js';
import { text, neonText, rrect, panelFill } from '../render/draw.js';
import { posePicto } from '../render/icons.js';

const INTERVAL = 1.2, CUES = 10, LEAD = 2.4;

export class CalibrateScene {
  constructor(app) { this.app = app; }

  enter() {
    const app = this.app;
    app.hub.unlock();
    this.errs = [];
    this.done = false;
    this.startCtx = app.conductor.schedule(LEAD);
    const ctx = app.audio.ctx;
    for (let k = 0; k < CUES; k++) {
      const t = this.startCtx + k * INTERVAL;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'square'; o.frequency.value = k % 2 ? 880 : 1320;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
      o.connect(g).connect(app.audio.sfx); o.start(t); o.stop(t + 0.1);
      this.oscs = (this.oscs || []).concat(o);
    }
    this.off = app.hub.on((slot, ev) => {
      if (ev.type !== 'on' || !ev.action.endsWith('UP')) return;
      const st = app.conductor.perfToSong(ev.t);
      const k = Math.round(st / INTERVAL);
      if (k < 0 || k >= CUES) return;
      const err = st - k * INTERVAL;
      if (Math.abs(err) < 0.5) this.errs.push(err);
    });
  }

  exit() { this.off?.(); this.app.conductor.stop(); }

  key(code) { if (code === 'Enter' && this.done && this.result !== null) this.apply(); }

  apply() {
    this.app.setSetting('latencyMs', this.result);
    this.app.toast(`입력 지연 보정값을 ${this.result}ms 로 저장했어요`);
    this.app.go('title');
  }

  update() {
    const st = this.app.conductor.songTime();
    if (!this.done && st > CUES * INTERVAL + 0.6) {
      this.done = true;
      const a = this.errs.slice().sort((x, y) => x - y);
      if (a.length >= 4) {
        const med = a[Math.floor(a.length / 2)];
        this.result = Math.round(med * 1000);
        const mean = a.reduce((s, x) => s + x, 0) / a.length;
        this.spread = Math.round(Math.sqrt(a.reduce((s, x) => s + (x - mean) ** 2, 0) / a.length) * 1000);
      } else this.result = null;
    }
  }

  render(ctx, dt, now) {
    const app = this.app;
    app.stage.draw(ctx, { t: now / 1000, beat: 0, intensity: 0.2, dt, showBand: false, scene: 'carpet' });
    neonText(ctx, '입력 지연 보정', W / 2, 110, { size: 70, color: '#3ee8ff' });
    text(ctx, '"삑" 소리(그리고 원이 커지는 순간)에 맞춰 오른손을 번쩍! 들었다가 내리세요 · 10번', W / 2, 190, { size: 30, stroke: '#14062b' });
    const st = app.conductor.songTime();
    const k = Math.round(st / INTERVAL);
    const ph = (st - k * INTERVAL);
    const r = 120 + Math.max(0, 1 - Math.abs(ph) * 5) * 80;
    ctx.beginPath(); ctx.arc(W / 2, 520, r, 0, Math.PI * 2);
    ctx.fillStyle = st > -0.2 && k < CUES ? (Math.abs(ph) < 0.08 ? '#ffd23e' : 'rgba(255,79,216,0.5)') : 'rgba(255,255,255,0.15)'; ctx.fill();
    posePicto(ctx, Math.abs(ph) < 0.15 && st > 0 ? ['R-UP'] : [], W / 2, 590, 180, { hi: '#14062b', color: '#fff' });
    text(ctx, st < 0 ? '준비…' : `${Math.min(CUES, Math.max(0, k + 1))} / ${CUES}`, W / 2, 790, { size: 44, weight: 900 });
    text(ctx, `측정된 입력 ${this.errs.length}회`, W / 2, 850, { size: 26, color: '#d9ccff' });
    text(ctx, `현재 보정값 ${app.settings.latencyMs}ms`, W / 2, 890, { size: 24, color: '#b9a8e8' });
    if (this.done) {
      rrect(ctx, 460, 300, 1000, 460, 40); panelFill(ctx, 300, 460, 0.95);
      if (this.result === null) {
        text(ctx, '측정이 부족해요 (4회 이상 필요)', W / 2, 460, { size: 40 });
        text(ctx, '카메라에 몸이 잘 보이는지 확인하고 다시 해 주세요', W / 2, 520, { size: 26, color: '#d9ccff' });
        app.button('again', W / 2 - 280, 620, 260, 72, '다시 측정', () => app.go('calibrate'), { color: '#3ee8ff' });
      } else {
        text(ctx, '측정 결과', W / 2, 370, { size: 30, color: '#d9ccff' });
        text(ctx, `평균적으로 ${Math.abs(this.result)}ms ${this.result >= 0 ? '늦게' : '빠르게'} 인식됨`, W / 2, 450, { size: 48, weight: 900 });
        text(ctx, `흔들림(표준편차) ±${this.spread}ms · 측정 ${this.errs.length}회`, W / 2, 520, { size: 26, color: '#d9ccff' });
        text(ctx, `→ 보정값 ${this.result}ms 를 적용할까요? (Enter)`, W / 2, 580, { size: 30, color: '#ffd23e' });
        app.button('apply', W / 2 - 280, 640, 260, 72, '적용', () => this.apply(), { color: '#ffd23e' });
        app.button('again', W / 2 + 20, 640, 260, 72, '다시 측정', () => app.go('calibrate'), { color: '#3ee8ff' });
      }
    }
    app.button('back', 40, 990, 200, 64, '← 처음', () => app.go('title'), { color: '#d9ccff', size: 26 });
  }
}
