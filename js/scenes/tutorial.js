// 튜토리얼: 난이도에 나오는 기본 동작(쉬움 4가지 · 보통/어려움 6가지)을 각자 직접 해 보며 확인 (특히 무릎 들기 연습)
// 각 동작을 수행하면 해당 아이콘이 바로 켜지고, 한 번 성공하면 ✔ 표시
import { CONFIG, ACTIONS } from '../config.js';
import { lobbyBgImg } from '../render/lobbyImg.js';
import { W } from '../render/stage.js';
import { text, neonText, rrect, hexA, panelFill } from '../render/draw.js';
import { actionIcon, posePicto, drawSkeletonFit } from '../render/icons.js';
import { ACTION_INFO } from '../game/actions.js';
import { laneLayout, statusMessage } from '../render/lanes.js';

const STEPS = [
  { acts: ['L-UP'], tip: '왼손을 머리 위로 쭉!' },
  { acts: ['R-UP'], tip: '오른손을 머리 위로 쭉!' },
  { acts: ['L-OUT'], tip: '왼팔을 옆으로 수평하게 쭉!' },
  { acts: ['R-OUT'], tip: '오른팔을 옆으로 수평하게 쭉!' },
  { acts: ['L-KNEE'], tip: '제자리에서 왼쪽 무릎을 살짝 들어요' },
  { acts: ['R-KNEE'], tip: '제자리에서 오른쪽 무릎을 살짝 들어요' },
  { acts: ['TURN'], tip: '팔을 몸에 붙이고 제자리에서 한 바퀴! (약 1초)' },
];

export class TutorialScene {
  constructor(app) { this.app = app; }

  enter({ players } = {}) {
    const app = this.app;
    const D = CONFIG.difficulty[app.settings.difficulty || 'normal'];
    this.acts = D.actions.filter((a) => ACTION_INFO[a]);
    if (D.turns && app.settings.turnNotes !== false) this.acts.push('TURN'); // 보통·어려움: 턴 연습 (= 현장 턴 인식 확인)
    this.steps = STEPS.filter((s) => s.acts.every((a) => this.acts.includes(a)));
    this.N = players || app.hub.numLocked || 1;
    this.done = Array.from({ length: this.N }, () => new Set());
    this.flash = Array.from({ length: this.N }, () => ({}));
    this.t = 0;
    this.finishT = null;
    this.off = app.hub.on((slot, ev) => {
      if (slot >= this.N || ev.type !== 'on') return;
      if (!this.done[slot].has(ev.action)) { this.done[slot].add(ev.action); app.sfx.judge('PERFECT'); }
      this.flash[slot][ev.action] = performance.now();
    });
  }

  exit() { this.off?.(); }

  key(code) { if (code === 'Enter' || code === 'Space') this.app.go('play', { players: this.N }); }

  update(dt) {
    this.t += dt;
    const all = this.done.every((d) => this.acts.every((a) => d.has(a)));
    if (all && this.finishT === null) { this.finishT = this.t; this.app.stage.confettiRain(60); this.app.sfx.combo(10); }
    if ((this.finishT !== null && this.t - this.finishT > 2.2) || this.t > 45) this.app.go('play', { players: this.N });
  }

  render(ctx, dt, now) {
    const app = this.app;
    app.stage.draw(ctx, { t: now / 1000, beat: (now / 1000) * 1.6, intensity: 0.35, dt, showBand: false, scene: 'carpet', bgImage: lobbyBgImg });
    neonText(ctx, '동작 연습', W / 2, 70, { size: 60, color: '#ffd23e' });
    // 현재 시연 동작 (3초마다 순환)
    const step = this.steps[Math.floor(this.t / 3) % this.steps.length];
    rrect(ctx, 560, 110, 800, 120, 30); panelFill(ctx, 110, 120, 0.9);
    posePicto(ctx, step.acts, 650, 205, 100, {});
    actionIcon(ctx, step.acts[0], 760, 170, 40);
    text(ctx, ACTION_INFO[step.acts[0]].name, 1060, 148, { size: 40, weight: 900 });
    text(ctx, step.tip, 1060, 200, { size: 26, color: '#d9ccff' });
    text(ctx, '⚠ 무릎 동작은 뛰지 말고 제자리에서 가볍게! 주변 친구와 간격을 지켜 주세요', W / 2, 262, { size: 24, color: '#ffd23e', stroke: '#14062b' });

    const lanes = laneLayout(this.N);
    lanes.forEach((ln, p) => {
      const slot = app.hub.slots[p];
      const col = CONFIG.playerColors[p];
      rrect(ctx, ln.x, 300, ln.w, 690, 26); panelFill(ctx, 300, 690, 0.8, false);
      ctx.lineWidth = 3; ctx.strokeStyle = col; ctx.stroke();
      text(ctx, `P${p + 1}`, ln.x + 50, 340, { size: 34, color: col, weight: 900 });
      const nDone = this.acts.filter((a) => this.done[p].has(a)).length;
      text(ctx, `${nDone} / ${this.acts.length}`, ln.x + ln.w - 60, 340, { size: 30, color: nDone === this.acts.length ? '#7dff5a' : '#fff' });
      // 6개 아이콘 그리드 (3x2)
      const active = new Set(slot?.active || []);
      const order = [['L-UP', 'R-UP'], ['L-OUT', 'R-OUT'], ['L-KNEE', 'R-KNEE'], ['TURN']].filter((row) => row.every((a) => this.acts.includes(a)));
      const gapY = order.length > 3 ? 100 : 125;
      const r = Math.min(order.length > 3 ? 40 : 46, ln.w / 8);
      order.forEach((row, ri) => row.forEach((a, ci) => {
        const x = ln.x + ln.w * (row.length === 1 ? 0.5 : ci === 0 ? 0.28 : 0.72), y = 420 + ri * gapY;
        const isOn = active.has(a);
        const f = this.flash[p][a] ? Math.max(0, 1 - (now - this.flash[p][a]) / 400) : 0;
        actionIcon(ctx, a, x, y, r * (1 + f * 0.25), { lit: isOn || this.done[p].has(a), alpha: isOn ? 1 : this.done[p].has(a) ? 0.75 : 0.45 });
        if (this.done[p].has(a)) text(ctx, '✔', x + r * 0.9, y - r * 0.7, { size: 34, color: '#7dff5a', stroke: '#14062b' });
        text(ctx, ACTION_INFO[a].short, x, y + r + 18, { size: 20, color: isOn ? '#fff' : '#b9a8e8' });
      }));
      if (slot?.lm) drawSkeletonFit(ctx, slot.lm, { x: ln.cx - 90, y: 790, w: 180, h: 185 }, { color: col, active: [...active], lw: 6, aspect: app.camera.aspect });
      const msg = statusMessage(slot);
      if (msg) { rrect(ctx, ln.x + 10, 900, ln.w - 20, 70, 16); ctx.fillStyle = 'rgba(200,20,90,0.85)'; ctx.fill(); text(ctx, msg, ln.cx, 935, { size: 20, maxW: ln.w - 40 }); }
    });
    if (this.finishT !== null) neonText(ctx, '완벽해요! 공연을 시작합니다', W / 2, 560, { size: 72, color: '#7dff5a' });
    text(ctx, `${Math.max(0, Math.ceil(45 - this.t))}초 후 자동 시작`, W - 30, 1050, { size: 22, color: '#d9ccff', align: 'right' });
    app.button('skip', 40, 1000, 200, 60, '건너뛰기', () => this.key('Enter'), { color: '#d9ccff', size: 26 });
    app.stage.drawFx(ctx, dt);
  }
}

export { hexA };
