// 타이틀 화면: 로고 · 축제 무대 · 간단한 설명 · 시작(양손 들기 또는 버튼) · 설정 · 자동 데모
import { CONFIG } from '../config.js';
import { W, H } from '../render/stage.js';
import { text, rrect, progressRing, frostPanel } from '../render/draw.js';
import { drawLogo, subtitle } from '../render/logo.js';
import { posePicto, actionIcon } from '../render/icons.js';
import { TITLE_BG } from '../render/titleBg.js';

// 타이틀 배경 그림 (제목 '주토피아 겨울축제' 포함) — 불러오기 전에는 예전 무대 + 로고
const bgImg = typeof Image !== 'undefined' ? Object.assign(new Image(), { src: TITLE_BG }) : null;

export class TitleScene {
  constructor(app) { this.app = app; }

  enter() {
    this.app.hub.unlock();
    this.hold = 0;
    this.idle = 0;
    this.t = 0;
  }

  key(code) { const k = { Digit1: 'easy', Digit2: 'normal', Digit3: 'hard' }[code]; if (k) { this.app.setSetting('difficulty', k); this.app.sfx.select(); } }

  update(dt) {
    const app = this.app;
    this.t += dt;
    if (Math.floor(this.t / 4) !== this._moodStep) { this._moodStep = Math.floor(this.t / 4); this.app.stage.setMood(['happy', 'wink', 'joy', 'sing', 'star'][this._moodStep % 5], 1.6); }
    const slots = app.hub.slots.filter((s) => s.trackId !== null && s.status !== 'lost');
    const anyHands = slots.some((s) => s.active.includes('L-UP') && s.active.includes('R-UP'));
    this.hold = anyHands ? this.hold + dt : Math.max(0, this.hold - dt * 2);
    if (this.hold >= CONFIG.ui.startHoldSec) { app.sfx.select(); app.go('ready'); return; }
    // 사람이 없으면 자동 데모
    const nobody = app.hub.realPresence === 0;
    this.idle = nobody ? this.idle + dt : 0;
    if (this.idle > app.settings.demoIdleSec) app.go('play', { demo: true });
  }

  render(ctx, dt, now) {
    const app = this.app;
    const t = now / 1000;
    const beat = t * (100 / 60);
    const hasBg = bgImg && bgImg.complete && bgImg.naturalWidth;
    if (hasBg) {
      ctx.drawImage(bgImg, 0, 0, W, H); // 배경 그림 (제목 포함)
    } else {
      app.stage.draw(ctx, { t, beat, intensity: 0.5, dt, scene: 'finale', fireworks: 'gentle' });
      drawLogo(ctx, W / 2, 230, 0.92, t);
    }
    if (CONFIG.ui.subtitle) subtitle(ctx, CONFIG.ui.subtitle, W / 2, hasBg ? 640 : 360, 34);

    // 시작 안내 (서리 유리 패널)
    frostPanel(ctx, 540, 770, 840, 190, { r: 34 });
    posePicto(ctx, ['L-UP', 'R-UP'], 660, 920, 130, { color: '#ffffff', hi: '#ffd23e' });
    progressRing(ctx, 660, 870, 76, this.hold / CONFIG.ui.startHoldSec, '#7dff9a', 12);
    text(ctx, '카메라 앞에 서서', 1060, 806, { size: 34, weight: 400, stroke: '#26173d', strokeW: 7 });
    text(ctx, '양손을 머리 위로!', 1060, 858, { size: 54, color: '#ffd23e', weight: 400, stroke: '#26173d', strokeW: 9 });
    text(ctx, '1~4명이 함께 음악에 맞춰 몸으로 연주해요', 1060, 908, { size: 24, weight: 400, color: '#e1f2ff' });
    const present = app.hub.realPresence;
    const vs = app.visionState;
    const status = vs === 'ready' ? (present ? `인식된 사람 ${present}명` : '카메라 준비 완료 · 카메라 앞에 서 주세요') : vs === 'loading' ? app.visionMsg : vs === 'error' ? '카메라 사용 불가 (데모만 가능)' : '카메라 꺼짐';
    text(ctx, status, 1060, 940, { size: 24, weight: 400, color: vs === 'ready' ? '#7dff9a' : '#ffb3d1' });

    // 기본 동작 미리보기
    const D = CONFIG.difficulty[app.settings.difficulty || 'normal'];
    const acts = [...D.actions, ...(D.turns && app.settings.turnNotes !== false ? ['TURN'] : [])];
    const x0 = W / 2 - ((acts.length - 1) * 88) / 2;
    // 배경 그림이 있으면 제목을 가리지 않도록 위쪽 하늘에
    const iy = hasBg ? 64 : 428;
    acts.forEach((a, i) => actionIcon(ctx, a, x0 + i * 88, iy, 28, { lit: Math.floor(now / 600) % acts.length === i }));
    text(ctx, `${acts.length}가지 동작 · 조합해서 공연을 완성!`, W / 2, iy + 54, { size: 24, weight: 400, color: '#fff', stroke: '#26173d', strokeW: 6 });

    // 운영자 버튼 (마우스)
    app.button('settings', 40, 960, 200, 70, '⚙ 설정', () => app.panel.toggle(true), { color: '#d9ccff' });
    app.button('demo', 260, 960, 200, 70, '▶ 데모', () => app.go('play', { demo: true }), { color: '#3ee8ff' });
    app.button('start', W - 300, 960, 260, 70, '시작하기', () => app.go('ready'), { color: '#ffd23e' });
    // 난이도 선택 (운영자가 마우스로, 또는 키보드 1·2·3)
    const cur = app.settings.difficulty || 'normal';
    text(ctx, '난이도', 590, 1000, { size: 24, color: '#ffe9a8', stroke: '#26173d', strokeW: 5 });
    [['easy', '쉬움'], ['normal', '보통'], ['hard', '어려움']].forEach(([k, label], i) => {
      const on = cur === k;
      app.button('diff-' + k, 650 + i * 210, 972, 196, 56, (on ? '● ' : '') + label, () => app.setSetting('difficulty', k), { color: on ? ['#7dff9a', '#ffd23e', '#ff7ab8'][i] : '#8a76b8', size: 26 });
    });
    app.button('fs', W - 520, 960, 200, 70, '⛶ 전체화면', () => app.fullscreen(!document.fullscreenElement), { color: '#d9ccff', size: 26 });
    if (app.hub.realPresence === 0 && this.idle > 3) text(ctx, `${Math.ceil(app.settings.demoIdleSec - this.idle)}초 뒤 데모 공연이 시작됩니다`, W / 2, 748, { size: 22, weight: 400, color: '#ffffff', stroke: '#26173d', strokeW: 5 });
    app.stage.drawFx(ctx, dt);
  }
}
