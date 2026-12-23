// 결과 화면: CLEAR/FAILED · 최종 점수(상품 기준) · 기록 번호 · 축제 등급 · 정확도 · 최고 콤보 · 판정 횟수 · 협동 미션 · 등급별 축하 연출
// 손으로 바로 재도전(양손 2초) / 자동으로 처음 화면 → 다음 참가자
import { CONFIG } from '../config.js';
import { resultBgImg } from '../render/lobbyImg.js';
import { W } from '../render/stage.js';
import { text, neonText, rrect, progressRing, panelFill } from '../render/draw.js';
import { posePicto } from '../render/icons.js';
import { addRecord, rankToday, timeOf, DIFF_KO } from '../core/records.js';

export class ResultScene {
  constructor(app) { this.app = app; }

  enter({ summary }) {
    this.s = summary;
    // 기록 저장 (데모·디버그 결과는 play 에서 넘어오지 않음) → 진행 요원이 번호로 확인
    this.rec = summary.festivalScore !== undefined ? addRecord(summary) : null;
    this.rank = this.rec ? rankToday(this.rec) : null;
    this.t = 0;
    this.hold = 0;
    this.shown = 0;
    const app = this.app;
    const id = summary.grade.id;
    const clear = summary.clear !== false;
    app.sfx.fanfare(clear ? id : 'sad');
    app.stage.setMood(clear ? { legend: 'star', great: 'joy', fun: 'happy', sad: 'happy' }[id] : 'normal', 30);
    if (clear) {
      if (id === 'legend') { app.stage.confettiRain(160); app.stage.cheer = 1; }
      else if (id === 'great') app.stage.confettiRain(90);
      else app.stage.confettiRain(50);
      app.stage.cameraFlash(10);
    }
    this.nextBurst = 0.3;
  }

  key(code) { if (code === 'Enter' || code === 'Space') this.retry(); if (code === 'Backspace') this.home(); }
  retry() {
    this.app.stage.setMood(null, 0); this.app.go(this.app.hub.mode === 'locked' ? 'play' : 'ready', { players: this.app.hub.numLocked }); }
  home() { this.app.hub.unlock(); this.app.stage.setMood(null, 0); this.app.go('title'); }

  update(dt) {
    const app = this.app;
    this.t += dt;
    this.shown = Math.min(1, this.t / 1.6);
    const id = this.s.grade.id;
    if (this.s.clear !== false && (id === 'legend' || id === 'great') && this.t > this.nextBurst && this.t < 12) {
      this.nextBurst += id === 'legend' ? 0.5 : 1.0;
      app.stage.burst(300 + Math.random() * 1320, 200 + Math.random() * 300, 50, undefined, 12);
      if (id === 'legend') app.stage.cheer = 1;
    }
    // 같은 팀이 양손을 들고 2초 → 재도전
    const present = app.hub.slots.slice(0, app.hub.numLocked).filter((s) => s.status !== 'lost');
    const anyHands = present.some((s) => s.active.includes('L-UP') && s.active.includes('R-UP'));
    this.hold = anyHands && this.t > 2 ? this.hold + dt : Math.max(0, this.hold - dt);
    if (this.hold > 2) { app.sfx.select(); this.retry(); return; }
    if (this.t > CONFIG.ui.resultAutoSec) this.home();
  }

  render(ctx, dt, now) {
    const app = this.app, s = this.s;
    const id = s.grade.id;
    const beat = (now / 1000) * (id === 'sad' ? 1.2 : 2.1);
    app.stage.draw(ctx, { t: now / 1000, beat, intensity: { legend: 1, great: 0.8, fun: 0.55, sad: 0.25 }[id], dt, cheer: id === 'sad' ? 0 : 0.8, scene: 'finale', bgImage: resultBgImg });
    ctx.fillStyle = 'rgba(10,2,30,0.5)'; ctx.fillRect(0, 0, 1920, 1080);
    const clear = s.clear !== false;
    const col = clear ? { legend: '#ffd23e', great: '#ff4fd8', fun: '#3ee8ff', sad: '#7dff9a' }[id] : '#ff8fb8';
    const info = [`${DIFF_KO[s.difficulty] || ''}`, `${s.players}인`, this.rec ? `기록 #${this.rec.no}` : '', this.rec ? timeOf(this.rec.at) : ''].filter(Boolean).join(' · ');
    text(ctx, `공연 결과  ·  ${info}`, W / 2, 56, { size: 32, color: '#e9dcff', stroke: '#14062b', strokeW: 6 });
    // CLEAR / FAILED 도장
    const pop = 1 + Math.max(0, 1 - this.t * 2.5) * 0.6;
    neonText(ctx, clear ? 'CLEAR!' : 'FAILED', W / 2, 150, { size: 120 * pop, color: clear ? '#7dff9a' : '#ff6aa8' });
    text(ctx, clear ? `${s.grade.name} · ${s.grade.en}` : `축제 열기 ${s.clearLine}% 이상이면 클리어 (이번 ${Math.round(s.gauge)}%)`, W / 2, 240, { size: 34, color: col, stroke: '#14062b', strokeW: 7 });

    rrect(ctx, 360, 285, 1200, 590, 40); panelFill(ctx, 285, 590, 0.92, false);
    ctx.lineWidth = 5; ctx.strokeStyle = col; ctx.stroke();
    const k = this.shown;
    // 최종 점수 (상품 기준)
    text(ctx, '최종 점수', W / 2, 330, { size: 28, color: '#ffe9a8' });
    const fs = s.festivalScore ?? s.score;
    text(ctx, Math.round(fs * k).toLocaleString(), W / 2, 405, { size: 104, weight: 900, color: '#ffffff', stroke: '#14062b', strokeW: 8 });
    if (this.rank && this.rank.of > 1) text(ctx, `오늘 ${DIFF_KO[s.difficulty]} ${this.rank.of}팀 중 ${this.rank.rank}위`, W / 2, 462, { size: 26, color: '#bfe6ff' });
    const row = (label, val, x, y, c = '#fff') => { text(ctx, label, x, y, { size: 22, color: '#b9a8e8' }); text(ctx, val, x, y + 40, { size: 40, weight: 900, color: c }); };
    row('축제 열기', `${Math.round(s.gauge * k)}%`, 520, 505, clear ? '#7dff9a' : '#ff8fb8');
    row('전체 정확도', `${(s.accuracy * k).toFixed(1)}%`, 790, 505);
    row('최고 콤보', `${Math.round(s.maxCombo * k)}`, 1060, 505);
    row('협동 미션', `${s.missions.success} / ${s.missions.total}`, 1260, 505, '#ffd23e');
    if (s.holds) row('포즈 유지', `${s.holds.ok} / ${s.holds.total}`, 1440, 505, '#ffd23e');
    const jc = [['PERFECT', '#ffd23e'], ['GREAT', '#3ee8ff'], ['GOOD', '#7dff5a'], ['MISS', '#ff5a7a']];
    jc.forEach(([j, c], i) => { text(ctx, j, 560 + i * 270, 615, { size: 24, color: c, weight: 900 }); text(ctx, String(Math.round(s.counts[j] * k)), 560 + i * 270, 655, { size: 36, weight: 900 }); });
    // 플레이어별: 순위 없이 '함께한 친구들' 표시
    const N = s.players;
    s.perPlayer.forEach((p, i) => {
      const x = W / 2 + (i - (N - 1) / 2) * 260;
      rrect(ctx, x - 110, 710, 220, 100, 22); ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = CONFIG.playerColors[i]; ctx.stroke();
      text(ctx, `P${i + 1}`, x, 738, { size: 26, color: CONFIG.playerColors[i], weight: 900 });
      text(ctx, `성공 ${p.hits}개`, x, 782, { size: 24 });
    });
    text(ctx, clear ? '점수 화면을 진행 요원에게 보여 주세요!' : '아쉬워요! 한 번 더 하면 분명 클리어할 수 있어요', W / 2, 845, { size: 26, color: clear ? '#ffe9a8' : '#ffffff', stroke: '#14062b' });

    // 손으로 재도전
    posePicto(ctx, ['L-UP', 'R-UP'], 220, 1010, 120, { hi: '#ffd23e' });
    progressRing(ctx, 220, 968, 70, this.hold / 2, '#7dff5a', 9);
    text(ctx, '양손 들고 2초 = 다시 하기', 330, 980, { size: 26, align: 'left', color: '#ffd23e', stroke: '#14062b' });
    text(ctx, `${Math.max(0, Math.ceil(CONFIG.ui.resultAutoSec - this.t))}초 뒤 처음 화면 (다음 참가자)`, 330, 1025, { size: 22, align: 'left', color: '#d9ccff' });
    app.button('other', W - 880, 975, 260, 72, '다른 곡', () => { this.app.stage.setMood(null, 0); this.app.go(this.app.hub.mode === 'locked' ? 'select' : 'ready', { players: this.app.hub.numLocked }); }, { color: '#3ee8ff' });
    app.button('retry', W - 600, 975, 260, 72, '다시 하기', () => this.retry(), { color: '#ffd23e' });
    app.button('home', W - 320, 975, 260, 72, '처음으로', () => this.home(), { color: '#d9ccff' });
    app.stage.drawFx(ctx, dt);
  }
}
