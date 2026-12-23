// 플레이어 준비 화면: 카메라 연결 · 참가자 인식 · P 번호 · 신체 위치 · 위치 안내 · 양손 들어 준비 완료
import { CONFIG } from '../config.js';
import { lobbyBgImg } from '../render/lobbyImg.js';
import { W } from '../render/stage.js';
import { text, neonText, rrect, progressRing, hexA, frostPanel } from '../render/draw.js';
import { drawSkeleton, posePicto } from '../render/icons.js';

const VIEW = { x: 400, y: 150, w: 1120, h: 630 };

/** 위치 안내 메시지 (사람이 바로 이해할 수 있게) */
export function framingAdvice(slot, others) {
  const lm = slot.lm;
  if (!lm) return { msg: '찾는 중…', ok: false };
  if (slot.status === 'lost') return { msg: '화면 밖으로 나갔어요', ok: false };
  const shY = Math.min(lm[11].y, lm[12].y);
  const hipY = (lm[23].y + lm[24].y) / 2;
  const torso = Math.max(0.02, hipY - shY);
  const cx = slot.screenX ?? 0.5;
  if (cx < 0.07 || cx > 0.93) return { msg: '화면 가운데 쪽으로 와 주세요', ok: false };
  if (shY - torso * 1.15 < 0.0) return { msg: '너무 가까워요 · 한 걸음 뒤로 (손 들 공간 필요)', ok: false };
  if (!slot.quality?.legs) return { msg: '다리가 안 보여요 · 한 걸음 뒤로', ok: false };
  if (!slot.quality?.arms) return { msg: '팔이 잘 안 보여요', ok: false };
  const near = others.find((o) => o !== slot && o.trackId !== null && Math.abs((o.screenX ?? 0) - cx) < 0.13);
  if (near) return { msg: '옆 사람과 간격을 조금 넓혀 주세요', ok: false };
  return { msg: '좋아요! 양손을 들어 준비 완료', ok: true };
}

export class ReadyScene {
  constructor(app) { this.app = app; }

  enter() {
    this.app.hub.unlock();
    this.ready = new Map(); // trackId -> {p, ok}
    this.firstReadyT = null;
    this.countdown = null;
    this.empty = 0;
    this.t = 0;
  }

  _presentSlots() { return this.app.hub.slots.filter((s) => s.trackId !== null && s.status !== 'lost'); }

  update(dt) {
    const app = this.app;
    this.t += dt;
    const present = this._presentSlots();
    for (const s of present) {
      const r = this.ready.get(s.trackId) || { p: 0, ok: false };
      const both = s.active.includes('L-UP') && s.active.includes('R-UP');
      if (!r.ok) {
        r.p = both ? r.p + dt / CONFIG.ui.readyHoldSec : Math.max(0, r.p - dt);
        if (r.p >= 1) { r.ok = true; app.sfx.select(); app.stage.burst(VIEW.x + s.screenX * VIEW.w, VIEW.y + 200, 30); if (this.firstReadyT === null) this.firstReadyT = this.t; }
      }
      this.ready.set(s.trackId, r);
    }
    // 떠난 사람 정리
    const alive = new Set(app.hub.tracker.tracks.map((t) => t.id));
    for (const id of [...this.ready.keys()]) if (!alive.has(id)) this.ready.delete(id);

    const readyOnes = present.filter((s) => this.ready.get(s.trackId)?.ok);
    if (!readyOnes.length) { this.countdown = null; this.firstReadyT = null; }
    else if (this.countdown === null) {
      const allReady = readyOnes.length === present.length;
      const waited = this.firstReadyT !== null && this.t - this.firstReadyT > CONFIG.ui.readyWaitSec;
      if (allReady || waited) this.countdown = 3.0;
    }
    if (this.countdown !== null) {
      const prev = Math.ceil(this.countdown);
      this.countdown -= dt;
      if (Math.ceil(this.countdown) !== prev && this.countdown > 0) app.sfx.count(Math.ceil(this.countdown));
      if (this.countdown <= 0) {
        const idx = readyOnes.map((s) => s.i);
        const n = app.hub.lock(idx);
        app.sfx.count(0);
        app.go('select', { players: n }); // 준비 완료 → 곡 선택
        return;
      }
    }
    // 아무도 없으면 처음 화면으로
    this.empty = present.length ? 0 : this.empty + dt;
    if (this.empty > 20) app.go('title');
  }

  key(code) {
    if (code === 'Enter' || code === 'Space') {
      // 운영자: 지금 인식된 사람 전원으로 바로 시작
      const present = this._presentSlots();
      if (present.length) { const n = this.app.hub.lock(present.map((s) => s.i)); this.app.go('select', { players: n }); }
    }
  }

  render(ctx, dt, now) {
    const app = this.app;
    app.stage.draw(ctx, { t: now / 1000, beat: (now / 1000) * 1.6, intensity: 0.3, dt, showBand: false, scene: 'carpet', bgImage: lobbyBgImg });
    neonText(ctx, '플레이어 준비', W / 2, 80, { size: 64, color: '#3ee8ff' });
    text(ctx, '카메라에 온몸(머리~발끝)이 보이게 서고, 양손을 들어 준비 완료!', W / 2, 126, { size: 28, color: '#fff', stroke: '#14062b' });

    // 카메라 화면 (미러)
    rrect(ctx, VIEW.x - 8, VIEW.y - 8, VIEW.w + 16, VIEW.h + 16, 24);
    { const g = ctx.createLinearGradient(VIEW.x, 0, VIEW.x + VIEW.w, 0); g.addColorStop(0, '#c98a2a'); g.addColorStop(0.5, '#ffe9a8'); g.addColorStop(1, '#c98a2a'); ctx.fillStyle = g; ctx.fill(); }
    ctx.save();
    rrect(ctx, VIEW.x, VIEW.y, VIEW.w, VIEW.h, 18); ctx.clip();
    const v = app.camera.video;
    if (app.camera.status === 'on' && v.videoWidth) {
      ctx.save();
      if (!app.settings.cameraFlip) { ctx.translate(VIEW.x + VIEW.w, VIEW.y); ctx.scale(-1, 1); } else ctx.translate(VIEW.x, VIEW.y); // 반전 카메라는 이미 거울 영상
      ctx.drawImage(v, 0, 0, VIEW.w, VIEW.h); ctx.restore();
      ctx.fillStyle = 'rgba(20,6,50,0.25)'; ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
    } else {
      ctx.fillStyle = '#14062b'; ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
      text(ctx, app.camera.status === 'error' ? '카메라를 사용할 수 없습니다' : app.visionMsg || '카메라 연결 중…', W / 2, VIEW.y + VIEW.h / 2, { size: 34, color: '#ffb3d1', maxW: VIEW.w - 60 });
      if (app.camera.error) text(ctx, app.camera.error, W / 2, VIEW.y + VIEW.h / 2 + 54, { size: 22, color: '#fff', maxW: VIEW.w - 60 });
    }
    // 이상적인 서 있는 위치 가이드 (바닥선)
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.setLineDash([14, 12]); ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(VIEW.x + 20, VIEW.y + VIEW.h * 0.94); ctx.lineTo(VIEW.x + VIEW.w - 20, VIEW.y + VIEW.h * 0.94); ctx.stroke(); ctx.setLineDash([]);

    const slots = app.hub.slots;
    // 관객(참가 슬롯 밖) 스켈레톤은 흐리게
    const slotTracks = new Set(slots.map((s) => s.trackId));
    for (const tr of app.hub.tracker.tracks) {
      if (slotTracks.has(tr.id) || !tr.confirmed) continue;
      drawSkeleton(ctx, app.hub.trackState.get(tr.id)?.lm, VIEW, { color: '#888', lw: 4, alpha: 0.5 });
    }
    slots.forEach((s) => {
      if (s.trackId === null || !s.lm) return;
      const col = CONFIG.playerColors[s.i];
      drawSkeleton(ctx, s.lm, VIEW, { color: col, active: s.active, lw: 7, alpha: s.status === 'lost' ? 0.3 : 1 });
      const hx = VIEW.x + (1 - s.lm[0].x) * VIEW.w, hy = VIEW.y + s.lm[0].y * VIEW.h - 70;
      const r = this.ready.get(s.trackId);
      rrect(ctx, hx - 44, hy - 24, 88, 48, 16); ctx.fillStyle = col; ctx.fill();
      text(ctx, `P${s.i + 1}`, hx, hy + 1, { size: 30, color: '#14062b', weight: 900 });
      if (r?.ok) text(ctx, '✔', hx + 62, hy, { size: 40, color: '#7dff5a', stroke: '#14062b' });
      else if (r?.p > 0) progressRing(ctx, hx + 66, hy, 18, r.p, '#7dff5a', 6);
    });
    ctx.restore();

    // 하단: 슬롯 카드
    const present = slots.filter((s) => s.trackId !== null);
    const MAXP = CONFIG.vision.maxPlayers; // 최대 3명: 가운데 정렬
    for (let i = 0; i < MAXP; i++) {
      const s = slots[i], x = 960 - (MAXP * 410 - 30) / 2 + i * 410, y = 810;
      const col = CONFIG.playerColors[i];
      rrect(ctx, x, y, 380, 150, 26);
      ctx.fillStyle = s.trackId !== null ? 'rgba(50,12,76,0.92)' : 'rgba(40,10,62,0.5)'; ctx.fill();
      ctx.lineWidth = 4; ctx.strokeStyle = s.trackId !== null ? col : hexA(col, 0.3); ctx.stroke();
      text(ctx, `P${i + 1}`, x + 50, y + 42, { size: 38, color: col, weight: 900 });
      if (s.trackId === null) { text(ctx, '빈 자리', x + 215, y + 75, { size: 30, color: '#887aa8' }); continue; }
      const r = this.ready.get(s.trackId);
      const adv = framingAdvice(s, present);
      const q = s.quality || {};
      text(ctx, r?.ok ? '준비 완료!' : '대기 중', x + 230, y + 42, { size: 30, color: r?.ok ? '#7dff5a' : '#fff', weight: 900 });
      text(ctx, `팔 ${q.arms ? '✔' : '✖'}   다리 ${q.legs ? '✔' : '✖'}`, x + 190, y + 88, { size: 24, color: '#d9ccff' });
      text(ctx, r?.ok ? '다른 친구들을 기다려요' : adv.msg, x + 190, y + 126, { size: 21, color: adv.ok || r?.ok ? '#7dff5a' : '#ffd23e', maxW: 350 });
    }
    // 양옆 안내 (배경 위 글자가 잘 보이도록 패널)
    frostPanel(ctx, 100, 450, 260, 240, { r: 28, alpha: 0.92 });
    frostPanel(ctx, 1560, 250, 320, 240, { r: 28, alpha: 0.92 });
    posePicto(ctx, ['L-UP', 'R-UP'], 230, 620, 150, { hi: '#ffd23e' });
    text(ctx, '양손 들고 1초', 230, 660, { size: 28, color: '#ffd23e', stroke: '#14062b' });
    const n = present.length;
    text(ctx, `인식된 참가자 ${n}명`, 1720, 310, { size: 34, weight: 900, color: '#fff', stroke: '#14062b' });
    text(ctx, n === 1 ? '솔로 공연' : n > 1 ? `${n}인 협동 공연` : '카메라 앞에 서 주세요', 1720, 350, { size: 28, color: '#3ee8ff', stroke: '#14062b' });
    if (app.hub.audienceCount > 0) text(ctx, `(뒤쪽 관객 ${app.hub.audienceCount}명은 제외)`, 1720, 395, { size: 22, color: '#d9ccff' });
    text(ctx, `카메라 ${app.camera.status === 'on' ? '연결됨 ✔' : '연결 안 됨 ✖'}`, 1720, 460, { size: 24, color: app.camera.status === 'on' ? '#7dff5a' : '#ff6aa8', stroke: '#14062b', strokeW: 5 });

    if (this.countdown !== null) {
      ctx.fillStyle = 'rgba(10,2,30,0.55)'; ctx.fillRect(0, 0, 1920, 1080);
      neonText(ctx, String(Math.max(1, Math.ceil(this.countdown))), W / 2, 470, { size: 300, color: '#ffd23e' });
      text(ctx, '곧 시작합니다!', W / 2, 680, { size: 48, stroke: '#14062b' });
    }
    app.button('back', 40, 990, 180, 64, '← 처음', () => app.go('title'), { color: '#d9ccff', size: 26 });
    // 카메라 좌우 반전 (카메라 화면을 보며 바로 켜고 끄기: 손을 든 쪽이 반대로 나오면 누름)
    app.button('flip', 240, 990, 260, 64, (app.settings.cameraFlip ? '● ' : '') + '⇆ 카메라 반전', () => app.setSetting('cameraFlip', !app.settings.cameraFlip), { color: app.settings.cameraFlip ? '#7dff9a' : '#d9ccff', size: 24 });
    if (present.length) app.button('go', W - 300, 990, 260, 64, '바로 시작', () => this.key('Enter'), { color: '#ffd23e', size: 28 });
    app.stage.drawFx(ctx, dt);
  }
}
