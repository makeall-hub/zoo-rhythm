// 곡 선택 화면 (플레이어 준비 완료 다음)
// - 왼손을 들면 왼쪽 곡, 오른손을 들면 오른쪽 곡. 같은 쪽을 1.5초 유지하면 시작 (여럿이면 손 든 사람이 많은 쪽)
// - 마우스·터치: 카드를 누르면 바로 시작 / 키보드: ←→ 로 고르고 Enter
// - 고른 곡의 후렴 부분을 미리 들려 준다. 20초 동안 정하지 않으면 지금 고른 곡으로 시작
import { W, H } from '../render/stage.js';
import { selectBgImg } from '../render/lobbyImg.js';
import { text, neonText, rrect, frostPanel, hexA, progressRing } from '../render/draw.js';
import { FileMusic } from '../audio/synth.js';

const HOLD = 1.5, AUTO = 20;
const CARD = { w: 700, h: 520, y: 250 };
const cardX = (i, n) => (n === 1 ? W / 2 - CARD.w / 2 : i === 0 ? W / 2 - CARD.w - 60 : W / 2 + 60);

function fmtTime(sec) { const m = Math.floor(sec / 60), s = Math.round(sec % 60); return `${m}:${String(s).padStart(2, '0')}`; }

export function songInfo(song) {
  const bpm = song.tempo[0].bpm;
  const off = song.audio?.offsetSec || 0;
  const barSec = (song.beatsPerBar * 60) / bpm;
  return { bpm: Math.round(bpm), length: fmtTime(off + song.endBar * barSec), sections: song.sections.map((s) => ({ name: s.name, ko: s.ko, sec: (s.endBar - s.startBar) * barSec })) };
}

export class SelectScene {
  constructor(app) { this.app = app; }

  enter(p = {}) {
    this.players = p.players || this.app.hub.numLocked || 1;
    const list = this.app.songs;
    this.sel = Math.max(0, list.indexOf(this.app.song));
    this.hold = 0; this.holdSide = -1;
    this.t = 0; this.done = false;
    this.preview = null; this.previewFor = -1;
    this._startPreview();
  }

  exit() { this._stopPreview(); }

  _stopPreview(fade = 0.4) {
    const pv = this.preview; this.preview = null;
    if (!pv) return;
    const c = this.app.audio.ctx, t = c.currentTime;
    pv.g.gain.cancelScheduledValues(t); pv.g.gain.setValueAtTime(pv.g.gain.value, t); pv.g.gain.linearRampToValueAtTime(0, t + fade);
    try { pv.src.stop(t + fade + 0.05); } catch (_) {}
  }

  /** 고른 곡의 GROOVE(첫 후렴) 시작 부분부터 미리듣기 */
  async _startPreview() {
    const i = this.sel, song = this.app.songs[i];
    if (this.previewFor === i) return;
    this.previewFor = i;
    this._stopPreview();
    if (!song?.audio || this.app.settings.musicMode === 'metronome') return;
    try {
      const buf = await FileMusic.decode(this.app.audio, song.audio.url);
      if (this.previewFor !== i || this.done || this.app.sceneName !== 'select') return;
      const c = this.app.audio.ctx;
      const barSec = (song.beatsPerBar * 60) / song.tempo[0].bpm;
      const from = Math.min(buf.duration - 20, (song.audio.offsetSec || 0) + song.sections[1].startBar * barSec);
      const g = c.createGain(); g.gain.setValueAtTime(0, c.currentTime); g.gain.linearRampToValueAtTime(0.8, c.currentTime + 0.8);
      g.connect(this.app.audio.music);
      const src = c.createBufferSource(); src.buffer = buf; src.connect(g);
      src.start(c.currentTime, Math.max(0, from), 30);
      this.preview = { src, g };
    } catch (e) { console.warn('[select] 미리듣기 실패', e); }
  }

  _choose(i) {
    if (i === this.sel) return;
    this.sel = i; this.hold = 0;
    this.app.sfx.select();
    this._startPreview();
  }

  _confirm() {
    if (this.done) return;
    this.done = true;
    const app = this.app;
    app.song = app.songs[this.sel];
    app.settings.lastSong = this.sel; app.saveSettingsNow?.();
    app.sfx.count(0);
    this._stopPreview(0.6);
    app.go(app.settings.skipTutorial ? 'play' : 'tutorial', { players: this.players });
  }

  update(dt) {
    const app = this.app;
    if (this.done) return;
    this.t += dt;
    const n = app.songs.length;
    // 손 든 쪽 투표 (한 손만 든 사람만 셈: 양손은 준비 동작과 헷갈리므로 제외)
    let L = 0, R = 0;
    for (const s of app.hub.slots) {
      if (s.trackId === null || s.status === 'lost') continue;
      const l = s.active.includes('L-UP'), r = s.active.includes('R-UP');
      if (l && !r) L++; else if (r && !l) R++;
    }
    const side = n < 2 ? (L || R ? 0 : -1) : L > R ? 0 : R > L ? 1 : -1;
    if (side >= 0) {
      if (side !== this.sel) this._choose(side);
      this.hold = this.holdSide === side ? this.hold + dt : dt;
      this.holdSide = side;
      if (this.hold >= HOLD) this._confirm();
    } else { this.hold = Math.max(0, this.hold - dt * 2); if (this.hold === 0) this.holdSide = -1; }
    if (this.t > AUTO) this._confirm();
  }

  key(code) {
    if (code === 'ArrowLeft') this._choose(0);
    else if (code === 'ArrowRight') this._choose(Math.min(this.app.songs.length - 1, 1));
    else if (code === 'Enter' || code === 'Space') this._confirm();
    else if (code === 'Escape') this.app.go('ready');
  }

  render(ctx, dt, now) {
    const app = this.app;
    app.stage.draw(ctx, { t: now / 1000, beat: 0, intensity: 0.3, dt, showBand: false, scene: 'party', bgImage: selectBgImg });
    neonText(ctx, '곡 선택', W / 2, 92, { size: 70, color: '#ffd23e' });
    text(ctx, '왼손을 들면 왼쪽 곡 · 오른손을 들면 오른쪽 곡 — 그대로 1.5초 유지하면 시작!', W / 2, 160, { size: 30, color: '#fff', stroke: '#14062b', strokeW: 6 });
    const list = app.songs;
    list.forEach((song, i) => {
      const x = cardX(i, list.length), y = CARD.y, on = i === this.sel;
      const info = songInfo(song);
      if (on) { // 선택된 카드: 금색 테두리
        rrect(ctx, x - 10, y - 10, CARD.w + 20, CARD.h + 20, 34);
        ctx.fillStyle = '#ffd23e'; ctx.fill();
      }
      frostPanel(ctx, x, y, CARD.w, CARD.h, { r: 28, tint: on ? ['rgba(90,30,130,0.92)', 'rgba(30,8,60,0.95)'] : ['rgba(50,20,80,0.75)', 'rgba(20,6,40,0.85)'] });
      ctx.save(); ctx.globalAlpha = on ? 1 : 0.7;
      text(ctx, i === 0 ? '◀ 왼손' : '오른손 ▶', x + CARD.w / 2, y + 46, { size: 28, color: on ? '#ffd23e' : '#d9ccff', weight: 800 });
      text(ctx, song.title, x + CARD.w / 2, y + 128, { size: 72, color: '#fff', weight: 900, stroke: '#26173d', strokeW: 8, maxW: CARD.w - 60 });
      text(ctx, song.artist, x + CARD.w / 2, y + 196, { size: 28, color: '#cfc2ff', weight: 600, maxW: CARD.w - 60 });
      text(ctx, `${info.bpm} BPM · ${info.length}`, x + CARD.w / 2, y + 250, { size: 30, color: '#ffe9a8', weight: 700 });
      // 4단계 구성 (구간 길이 비율 막대)
      const bx = x + 50, bw = CARD.w - 100, by = y + 300;
      const total = info.sections.reduce((a, s) => a + s.sec, 0);
      const cols = ['#3ee8ff', '#7dff9a', '#ff4fd8', '#ffd23e'];
      let cx = bx;
      info.sections.forEach((s, k) => {
        const w = (bw * s.sec) / total;
        rrect(ctx, cx + 2, by, w - 4, 26, 10); ctx.fillStyle = cols[k]; ctx.fill();
        text(ctx, s.name, cx + w / 2, by + 50, { size: 18, color: cols[k], weight: 800, maxW: w - 6 });
        text(ctx, fmtTime(s.sec), cx + w / 2, by + 76, { size: 18, color: '#d9ccff', weight: 600 });
        cx += w;
      });
      ctx.restore();
      // 유지 게이지
      if (on && this.hold > 0) {
        progressRing(ctx, x + CARD.w / 2, y + CARD.h - 70, 44, Math.min(1, this.hold / HOLD), '#ffd23e');
        text(ctx, '시작!', x + CARD.w / 2, y + CARD.h - 70, { size: 22, color: '#fff', weight: 800 });
      } else if (on) text(ctx, '선택됨 · 미리듣기 중', x + CARD.w / 2, y + CARD.h - 70, { size: 24, color: '#ffd23e', weight: 700 });
      app.hitArea(`song${i}`, x, y, CARD.w, CARD.h, () => { this._choose(i); this._confirm(); });
    });
    const left = Math.max(0, Math.ceil(AUTO - this.t));
    text(ctx, `${this.players}명 · ${left}초 뒤 선택된 곡으로 시작 · 키보드 ←→ / Enter`, W / 2, H - 150, { size: 26, color: '#d9ccff', stroke: '#14062b', strokeW: 5 });
    app.button('back', 40, 990, 180, 64, '← 준비', () => app.go('ready'), { color: '#d9ccff', size: 26 });
    app.button('go', W - 300, 975, 260, 72, '시작하기', () => this._confirm(), { color: '#ffd23e' });
  }
}
