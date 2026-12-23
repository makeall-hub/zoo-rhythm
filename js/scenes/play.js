// 게임 플레이 (실제 플레이 + 자동 데모 공용)
// 시간 기준은 오직 Conductor(오디오 시계). 렌더링이 느려져도 노트 위치·판정은 어긋나지 않는다.
import { CONFIG } from '../config.js';
import { PLAY_BG } from '../render/playBg.js';

import { W } from '../render/stage.js';
import { text, neonText, rrect, hexA, easeOut, clamp, frostPanel } from '../render/draw.js';
import { compileChart } from '../game/chart.js';
import { Judge } from '../game/judge.js';
import { ScoreKeeper } from '../game/score.js';
import { SynthMusic, FileMusic } from '../audio/synth.js';
import { VirtualPlayer } from '../vision/virtualPlayers.js';
import { drawSkeleton } from '../render/icons.js';
import { AVATAR_COUNT, drawHoldTail, drawHoldHead, laneLayout, drawLaneBase, drawLaneLive, drawNote, drawNoteHit, iconLayout, project, statusMessage, MODE_STYLE, JUDGE_Y } from '../render/lanes.js';

// 플레이 화면 배경 그림 (모든 구간 공통). 불러오기 전에는 예전 무대 그림
const playBgImg = typeof Image !== 'undefined' ? Object.assign(new Image(), { src: PLAY_BG }) : null;

const J_COLORS = { PERFECT: '#ffd23e', GREAT: '#3ee8ff', GOOD: '#7dff5a', MISS: '#ff5a7a', AWAY: '#887aa8', HOLD_OK: '#ffd23e', HOLD_FAIL: '#b9a8e8' };
const J_TEXT = { PERFECT: 'PERFECT', GREAT: 'GREAT', GOOD: 'GOOD', MISS: 'MISS', AWAY: '…', HOLD_OK: '유지 성공!', HOLD_FAIL: '놓쳤어요' };

export class PlayScene {
  constructor(app) { this.app = app; }

  enter({ demo = false, players, bots } = {}) {
    const app = this.app, S = app.settings;
    this.demo = demo;
    // 데모(사람 없을 때 자동 공연)는 곡을 번갈아 보여 준다
    if (demo && app.songs?.length > 1) app.song = app.songs[(app.songs.indexOf(app.song) + 1) % app.songs.length];
    this.N = demo ? (bots || 2 + Math.floor(Math.random() * (CONFIG.vision.maxPlayers - 1))) : (players || app.hub.numLocked || 1);
    this.diff = S.difficulty;
    const ratio = { solo: S.coopSolo, unison: S.coopUnison, role: S.coopRole };
    // 플레이어 캐릭터: 게임마다 무작위 (같은 게임 안에서는 서로 다른 캐릭터)
    const pool = Array.from({ length: AVATAR_COUNT }, (_, i) => i);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    this.avatars = Array.from({ length: this.N }, (_, i) => pool[i % Math.max(1, pool.length)]);
    this.chart = compileChart(app.song, { players: this.N, difficulty: this.diff, ratio, turns: S.turnNotes !== false, seed: demo ? Math.floor(Math.random() * 1e6) : undefined });
    this.approach = CONFIG.difficulty[this.diff].approach;
    this.lanes = laneLayout(this.N);
    this.results = new Map();      // noteId -> {j, err, at}
    this.holdRefs = new Map();     // 롱노트: noteId -> 판정기 노트 (유지 진행률)
    this.popups = [];              // {lane, j, err, at}
    this.center = [];              // 중앙 알림 {msg, color, at, dur}
    this.laneFx = this.lanes.map(() => 0);
    this.laneMood = this.lanes.map(() => ({ expr: null, until: 0 })); // 마스코트 표정
    this.sectionIdx = -1;
    this.finished = false;
    this.lightBoost = 0;
    this.awayAll = 0;
    this.joinHold = 0;

    this.score = new ScoreKeeper(this.chart, {
      onCombo: (m) => this._combo(m),
      onMission: (ev, ok) => this._mission(ev, ok),
    });
    this.judge = new Judge(this.chart.notesBySlot, {
      windowScale: CONFIG.difficulty[this.diff].windowScale,
      lateMs: this.demo ? CONFIG.judge.lateProcessingMarginMs : (app.settings.judgeDelayMs ?? 700),
      onJudge: (n, j, err, info) => this._onJudge(n, j, err, info),
      onHold: (n, ok, frac) => this._onHold(n, ok, frac),
      isAway: (slot) => app.hub.isSlotAway(slot, performance.now()),
    });

    if (demo) {
      const bots = Array.from({ length: this.N }, (_, i) => new VirtualPlayer({
        slot: i, cx: 1 - (0.14 + (0.72 * (i + 0.5)) / this.N), T: 0.15, aspect: 16 / 9, skill: 0.82 + Math.random() * 0.15, seed: 100 + i + Math.floor(Math.random() * 1000),
      }));
      bots.forEach((b, i) => b.setNotes(this.chart.notesBySlot[i]));
      app.hub.setBots(bots);
    }
    this.offInput = app.hub.on((slot, ev) => {
      if (slot >= this.N) return;
      const t = app.conductor.perfToSong(ev.t) - (this.demo ? 0 : S.latencyMs / 1000);
      this.judge.input(slot, ev.action, ev.type, t);
    });

    // 음악: 곡 파일이 있으면 파일, 없으면 합성 / 메트로놈 테스트 모드
    this.ready = false;
    const start = (music) => {
      this.music = music;
      const startCtx = app.conductor.schedule(1.0);
      music.start(startCtx);
      this.ready = true;
    };
    const song = app.song;
    if (song.audio && S.musicMode !== 'metronome') {
      FileMusic.load(app.audio, song.audio).then(start).catch((e) => {
        app.toast(`${e.message} → 합성 음악으로 대체`, 5000);
        start(new SynthMusic(app.audio, song, this.chart.tempo));
      });
    } else start(new SynthMusic(app.audio, song, this.chart.tempo, { mode: S.musicMode }));
  }

  exit() {
    this.offInput?.();
    this.music?.stop();
    this.app.conductor.stop();
    if (this.demo) this.app.hub.unlock();
  }

  // ---------------- 이벤트 처리 ----------------
  _onHold(n, ok) {
    this.score.holdResult(n, ok);
    if (ok === null) return; // 인식 불가 플레이어
    const r = this.results.get(n.id); if (r) r.holdDone = { ok, at: performance.now() };
    this.popups.push({ lane: n.slot, j: ok ? 'HOLD_OK' : 'HOLD_FAIL', err: null, at: performance.now() });
    if (ok) {
      this.app.sfx.judge('PERFECT');
      const ln = this.lanes[n.slot];
      this.app.stage.burst(ln.cx, JUDGE_Y, 14, ['#ffd23e', '#ffffff', CONFIG.playerColors[n.slot]], 9);
      this.app.stage.cameraFlash(3); // 포즈 유지 성공 → 찰칵!
      const m = this.laneMood[n.slot]; if (m) { m.expr = 'star'; m.until = performance.now() + 900; }
    }
  }

  _onJudge(n, j, err, info = {}) {
    this.results.set(n.id, { j, err, at: performance.now(), early: !!info.early });
    if (n.hold) this.holdRefs.set(n.id, n); // 유지 진행률은 판정기가 이 노트에 기록한다
    // 마스코트 표정: PERFECT 환호 / GREAT·GOOD 기쁨 / MISS 앗!
    const m = this.laneMood[n.slot];
    if (j === 'PERFECT') this.app.stage.cameraFlash(1);
    if (m && j !== 'AWAY') { m.expr = { PERFECT: 'joy', GREAT: 'happy', GOOD: 'happy', MISS: 'surprised' }[j]; m.until = performance.now() + (j === 'MISS' ? 550 : 450); }
    this.score.record(n, j);
    if (j !== 'AWAY') this.popups.push({ lane: n.slot, j, err, at: performance.now(), early: !!info.early, hold: !!n.hold && j !== 'MISS' });
    if (j !== 'MISS' && j !== 'AWAY') {
      this.laneFx[n.slot] = 1;
      const ln = this.lanes[n.slot];
      for (const it of iconLayout(n.actions, ln).items) this.app.stage.burst(ln.cx + it.dx, JUDGE_Y, j === 'PERFECT' ? 9 : 5, [J_COLORS[j], CONFIG.playerColors[n.slot], '#fff'], 8);
    }
    this.app.sfx.judge(j);
  }

  _combo(m) {
    const app = this.app;
    app.sfx.combo(m);
    // 콤보 단계별 무대 캐릭터 표정: 10 환호(^^) → 20 윙크 → 30마다 별눈
    app.stage.cameraFlash(m % 30 === 0 ? 14 : 6);
    if (this.sectionIdx === 3) for (let i = 0; i < (m % 30 === 0 ? 4 : 2); i++) app.stage.firework(300 + Math.random() * 1320, 120 + Math.random() * 200);
    app.stage.setMood(m % 30 === 0 ? 'star' : m === 20 ? 'wink' : 'joy', m % 30 === 0 ? 2.6 : 2.0);
    if (m % 30 === 0) for (const lm of this.laneMood) { lm.expr = 'star'; lm.until = performance.now() + 2600; }
    if (m === 10) this._notice('10 COMBO! 축제 열기 UP', '#3ee8ff');
    else if (m === 20) { this.lightBoost = 1; this._notice('20 COMBO! 무대 조명 강화!', '#ff4fd8'); }
    else if (m % 30 === 0) { app.stage.confettiRain(90); app.stage.cheer = 1; app.stage.flash = 1; this._notice(`${m} COMBO! 특별 공연 +${CONFIG.score.combo30Bonus}`, '#ffd23e', 2.2); }
    else if (m % 10 === 0) this._notice(`${m} COMBO!`, '#3ee8ff');
  }

  _mission(ev, ok) {
    if (this.N === 1 && !ev.special) return; // 솔로는 일반 노트와 동일하게 취급 (알림 생략)
    this.app.sfx.mission(ok);
    if (ok) {
      this.app.stage.cheer = 1;
      this.app.stage.setMood('joy', 1.4);
      this._notice(ev.label ? `${ev.label} 성공!` : ev.mode === 'role' ? '팀 공연 완성!' : '모두 함께 성공!', '#ffd23e', 1.3);
      for (const ln of this.lanes) this.app.stage.burst(ln.cx, JUDGE_Y - 40, 14, ['#ffd23e', '#fff', '#b77bff'], 10);
    } else if (ev.special) this._notice('아깝다! 다음엔 다 같이!', '#ff6aa8', 1.2);
  }

  _notice(msg, color, dur = 1.5) { this.center.push({ msg, color, at: performance.now(), dur }); if (this.center.length > 3) this.center.shift(); }

  update(dt, now) {
    const app = this.app;
    if (!this.ready) return;
    const songT = app.conductor.songTime();
    this.songT = songT;
    const beat = this.chart.tempo.timeToBeat(songT);
    this.beat = beat;
    if (this.demo) {
      app.hub.tickBots(performance.now(), songT, beat - Math.floor(beat));
      // 데모 중 실제 사람이 양손을 들면 참가
      this.joinHold = app.hub.anyRealBothHandsUp() ? this.joinHold + dt : 0;
      if (this.joinHold > 1.0) { app.sfx.select(); app.go('ready'); return; }
    } else {
      // 모두 자리를 떠나면 게임 종료 (다음 참가자를 위해)
      const allAway = Array.from({ length: this.N }, (_, i) => app.hub.isSlotAway(i, performance.now())).every(Boolean);
      this.awayAll = allAway ? this.awayAll + dt : 0;
      if (this.awayAll > 8) { app.toast('참가자가 모두 자리를 떠나 게임을 종료했어요', 4000); app.go('title'); return; }
    }
    this.judge.update(songT);
    if (this._lastCombo >= 5 && this.score.combo === 0) this.app.stage.setMood('surprised', 0.8);
    this._lastCombo = this.score.combo;
    // 구간 배너
    const si = this.chart.sections.findIndex((s) => songT >= s.t0 && songT < s.t1);
    if (si !== this.sectionIdx && si >= 0) {
      this.sectionIdx = si;
      this.sectionBannerAt = performance.now();
      if (si > 0) { app.stage.flash = 0.8; app.stage.burst(W / 2, 540, 50); }
    }
    // 박마다 조명 플래시 (콤보 20 이상 + 피날레)
    const bi = Math.floor(beat);
    if (bi !== this._lastBeat) {
      this._lastBeat = bi;
      if (this.lightBoost && this.score.combo >= 20 && this.sectionIdx === 3) app.stage.flash = Math.max(app.stage.flash, 0.35);
    }
    if (this.score.combo < 20) this.lightBoost = Math.max(0, this.lightBoost - dt);
    for (let i = 0; i < this.laneFx.length; i++) this.laneFx[i] = Math.max(0, this.laneFx[i] - dt * 4);
    if (!this.finished && songT > this.chart.duration + 0.4) {
      this.finished = true;
      const summary = this.score.summary();
      if (this.demo) app.go('title');
      else app.go('result', { summary });
    }
  }

  key(code) {
    if (code === 'Enter' && this.app.settings.showDebug) { this.finished = true; this.app.go('result', { summary: this.score.summary() }); }
  }

  // ---------------- 렌더링 ----------------
  render(ctx, dt, now) {
    const app = this.app;
    const songT = this.songT ?? -1;
    const beat = this.beat ?? 0;
    const gauge = this.score.gauge;
    const intensity = clamp(0.2 + (gauge / 100) * 0.6 + this.lightBoost * 0.15 + (this.sectionIdx === 3 ? 0.1 : 0), 0, 1);
    app.stage.draw(ctx, { t: now / 1000, beat: Math.max(0, beat), intensity, dt, scene: ['carpet', 'party', 'spot', 'finale'][Math.max(0, this.sectionIdx)], gate: true, busy: this.N >= 3, fwOverlay: true, bgImage: playBgImg, still: !app.settings.stageMotion });

    const ph = beat - Math.floor(beat);
    const pulse = Math.pow(1 - Math.max(0, ph), 4);
    // 다가오는 박자선 (마디선은 진하게)
    const tempo = this.chart.tempo;
    const beatLines = [];
    const bEnd = tempo.timeToBeat(songT + this.approach);
    for (let b = Math.ceil(Math.max(0, beat)); b <= bEnd; b++) {
      const z = (tempo.beatToTime(b) - songT) / this.approach;
      if (z >= 0 && z <= 1) beatLines.push({ z, bar: b % 4 === 0 });
    }
    // 레인 (원근 트랙)
    this.lanes.forEach((ln, p) => {
      const col = CONFIG.playerColors[p];
      const pp = this.score.perPlayer[p];
      drawLaneBase(ctx, ln, col, `P${p + 1}`, { pulse: Math.max(pulse * 0.4, this.laneFx[p]), sub: `${pp.score.toLocaleString()}`, beatLines });
    });

    // 노트: 먼 것부터 그려서 가까운 노트가 위에 오도록
    const evs = this.chart.events;
    const RING = 0.45; // 도착 직전 링이 조여 오는 시간(초)
    for (let k = evs.length - 1; k >= 0; k--) {
      const e = evs[k];
      const dtn = e.t - songT;
      if (dtn > this.approach || dtn < -0.3 - (e.hold || 0)) continue;
      const z = dtn / this.approach;
      const { y, s } = project(z);
      const mode = this.N > 1 ? e.mode : 'solo';
      // 협동 노트: 레인을 가로지르는 띠 + 이름
      if (mode !== 'solo' && dtn > -0.05) {
        const st = MODE_STYLE[mode];
        const slots = e.notes.map((n) => n.slot);
        const a = this.lanes[Math.min(...slots)], b = this.lanes[Math.max(...slots)];
        const h = iconLayout(['L-UP'], a).size * s * 1.5;
        ctx.save(); ctx.globalAlpha = Math.min(1, 0.3 + (1 - z));
        ctx.fillStyle = st.band; ctx.fillRect(a.x, y - h / 2, b.x + b.w - a.x, h);
        ctx.fillStyle = st.color; ctx.fillRect(a.x, y - h / 2 - 2, b.x + b.w - a.x, 3); ctx.fillRect(a.x, y + h / 2 - 1, b.x + b.w - a.x, 3);
        text(ctx, e.label || st.title, (a.x + b.x + b.w) / 2, y - h / 2 - 16 * Math.max(0.6, s), { size: Math.max(14, 28 * s), color: st.color, stroke: '#14062b', weight: 900 });
        ctx.restore();
      } else if (e.label && dtn > -0.05) {
        text(ctx, e.label, this.lanes[e.notes[0].slot].cx, y - 70 * s, { size: Math.max(14, 26 * s), color: '#ffd23e', stroke: '#14062b' });
      }
      for (const n of e.notes) {
        const r = this.results.get(n.id);
        const ln = this.lanes[n.slot];
        if (n.hold) { // 롱노트: 꼬리 + (유지 중이면) 판정선에 고정된 머리와 진행 링
          const z1 = (n.endT - songT) / this.approach;
          const hit = r && r.j !== 'MISS' && r.j !== 'AWAY';
          const holding = hit && !r.holdDone;
          if (!(r?.holdDone) && z1 > -0.05) drawHoldTail(ctx, n, ln, holding ? 0 : z, z1, { active: holding, dim: r && !hit });
          if (holding) { drawHoldHead(ctx, n, ln, this.holdRefs.get(n.id)?.holdFrac ?? 0, now / 1000); continue; }
          if (hit) { const age = (now - (r.holdDone?.at ?? r.at)) / 260; if (age < 1) drawNoteHit(ctx, n, ln, age); continue; }
          if (dtn < -0.3) continue;
        }
        if (r && r.j !== 'MISS' && r.j !== 'AWAY') {
          const age = (now - r.at) / 260;
          if (age < 1) drawNoteHit(ctx, n, ln, age);
          continue;
        }
        drawNote(ctx, n, ln, z, {
          mode,
          alpha: r ? 0.3 : 1,
          ring: !r && dtn > 0 && dtn < RING ? dtn / RING : undefined,
          picto: e.section === 'opening', // 자세 그림은 OPENING 구간에서만
        });
      }
    }

    // 레인 하단 실시간 입력 + 상태 안내
    this.lanes.forEach((ln, p) => {
      const slot = app.hub.slots[p];
      const lm = this.laneMood[p];
      const expr = lm.expr && now < lm.until ? lm.expr : this.score.combo >= 10 ? 'happy' : 'normal';
      drawLaneLive(ctx, ln, slot, CONFIG.playerColors[p], this.demo ? 16 / 9 : app.camera.aspect, { beat: Math.max(0, beat), cheer: this.laneFx[p], t: now / 1000, expr, avatar: this.avatars?.[p] ?? p });
      const msg = this.demo ? null : statusMessage(slot);
      if (msg) {
        rrect(ctx, ln.x + 12, JUDGE_Y + 70, ln.w - 24, 64, 16); ctx.fillStyle = 'rgba(200,20,90,0.88)'; ctx.fill();
        text(ctx, msg, ln.cx, JUDGE_Y + 102, { size: 21, maxW: ln.w - 40 });
      }
    });

    // 판정 팝업
    this.popups = this.popups.filter((p) => now - p.at < (p.early ? 1100 : 650));
    for (const p of this.popups) {
      const ln = this.lanes[p.lane];
      const k = (now - p.at) / (p.early ? 1100 : 650);
      const yy = JUDGE_Y - 80 - easeOut(k) * 50;
      const big = p.j === 'HOLD_OK' || p.j === 'HOLD_FAIL';
      text(ctx, J_TEXT[p.j], ln.cx, big ? yy - 60 : yy, { size: (big ? 40 : 52) - k * 8, color: J_COLORS[p.j], stroke: '#14062b', strokeW: 8, weight: 900, alpha: 1 - k * k });
      if (p.early) text(ctx, '너무 빨라요! 노트가 닿을 때 자세를 잡아요', ln.cx, yy + 44, { size: 24, color: '#ffd23e', stroke: '#14062b', strokeW: 6, alpha: 1 - k * k, maxW: ln.w - 20 });
      else if (p.hold) text(ctx, '그대로 유지!', ln.cx, yy + 42, { size: 26, color: '#ffd23e', stroke: '#14062b', strokeW: 6, alpha: 1 - k });
      else if (p.err !== null && p.j !== 'PERFECT') text(ctx, p.err < 0 ? '빨라요' : '늦어요', ln.cx, yy + 40, { size: 22, color: '#fff', stroke: '#14062b', alpha: 1 - k });
    }

    this._hud(ctx, now, songT);
    // 카운트인
    const firstT = evs[0]?.t ?? 0;
    if (songT < firstT && this.ready) {
      const tb = this.chart.tempo.timeToBeat(songT);
      const remain = Math.ceil(this.chart.tempo.timeToBeat(firstT) - tb);
      if (songT < 0) neonText(ctx, 'READY', W / 2, 700, { size: 140, color: '#ff4fd8' });
      else if (remain <= 4 && remain >= 1) neonText(ctx, String(remain), W / 2, 700, { size: 200, color: '#ffd23e', alpha: 1 - (tb % 1) * 0.6 });
      else neonText(ctx, '음악에 맞춰 준비!', W / 2, 700, { size: 80, color: '#3ee8ff' });
    }
    // 구간 배너
    if (this.sectionBannerAt && now - this.sectionBannerAt < 2400) {
      const s = this.chart.sections[this.sectionIdx];
      const k = (now - this.sectionBannerAt) / 2400;
      const a = k < 0.15 ? k / 0.15 : k > 0.8 ? (1 - k) / 0.2 : 1;
      ctx.fillStyle = `rgba(10,2,30,${0.55 * a})`; ctx.fillRect(0, 400, W, 220);
      neonText(ctx, `STAGE ${this.sectionIdx + 1} · ${s.name}`, W / 2, 480, { size: 96, color: ['#3ee8ff', '#ff4fd8', '#ffd23e', '#7dff5a'][this.sectionIdx], alpha: a });
      text(ctx, s.ko, W / 2, 570, { size: 40, alpha: a, stroke: '#14062b' });
    }
    // 중앙 알림
    this.center = this.center.filter((c) => now - c.at < c.dur * 1000);
    this.center.forEach((c, i) => {
      const k = (now - c.at) / (c.dur * 1000);
      neonText(ctx, c.msg, W / 2, 262 + i * 58 - easeOut(k) * 20, { size: 48, color: c.color, alpha: 1 - k * k });
    });
    if (this.demo) {
      frostPanel(ctx, 560, 128, 800, 60, { tint: ['rgba(255,106,138,0.92)', 'rgba(212,42,90,0.92)'] });
      text(ctx, 'DEMO · 카메라 앞에서 양손을 들면 참가할 수 있어요!', W / 2, 159, { size: 28, color: '#ffffff', weight: 400, stroke: '#26173d', strokeW: 5 });
    }
    app.stage.drawFx(ctx, dt);
    this._quitUI(ctx); // 닫기 버튼·확인 창은 맨 위에 (구간 안내·카운트다운보다 위)
  }

  /** 플레이 중 닫기 (오른쪽 아래 · 오른쪽 위는 카메라 미리보기): 버튼 → 확인 창 (터치 화면에서 실수로 눌려도 바로 끝나지 않게, 6초 안에 고르지 않으면 닫힘) */
  _quitUI(ctx) {
    const app = this.app;
    if (this.finished) return;
    const asking = this.quitAsk && performance.now() - this.quitAsk < 6000;
    if (!asking) this.quitAsk = 0;
    app.button('quit', W - 206, 1012, 186, 58, '✕ 닫기', () => { this.quitAsk = performance.now(); app.sfx.select(); }, { color: '#ff7ab8', size: 28 });
    if (!asking) return;
    ctx.save();
    ctx.fillStyle = 'rgba(10,2,25,0.6)'; ctx.fillRect(0, 0, W, 1080);
    frostPanel(ctx, W / 2 - 380, 360, 760, 330, { r: 30, tint: ['rgba(70,24,110,0.96)', 'rgba(24,6,48,0.98)'] });
    text(ctx, '게임을 끝내고 처음 화면으로 갈까요?', W / 2, 440, { size: 40, color: '#fff', weight: 800, stroke: '#14062b', strokeW: 7 });
    text(ctx, `${Math.ceil((6000 - (performance.now() - this.quitAsk)) / 1000)}초 뒤 자동으로 계속합니다`, W / 2, 500, { size: 24, color: '#d9ccff' });
    ctx.restore();
    app.button('quit-yes', W / 2 - 330, 560, 300, 90, '끝내기', () => this.quit(), { color: '#ff7ab8', size: 34 });
    app.button('quit-no', W / 2 + 30, 560, 300, 90, '계속하기', () => { this.quitAsk = 0; }, { color: '#7dff9a', size: 34 });
  }

  /** 게임을 끝내고 처음 화면으로 (음악·시계는 exit() 에서 정리) */
  quit() {
    if (this.finished) return;
    this.finished = true;
    this.quitAsk = 0;
    this.app.hub.unlock();
    this.app.go('title');
  }

  _hud(ctx, now, songT) {
    const app = this.app, sc = this.score;
    // 팀 점수
    frostPanel(ctx, 24, 18, 380, 94);
    text(ctx, 'SCORE', 50, 44, { size: 20, align: 'left', color: '#bfe6ff', weight: 400 });
    text(ctx, sc.festivalScore.toLocaleString(), 50, 84, { size: 46, align: 'left', weight: 400, color: '#fff', stroke: '#26173d', strokeW: 6 });
    // 축제 게이지
    const gx = 440, gy = 26, gw = 860, gh = 46;
    frostPanel(ctx, gx - 10, 12, gw + 20, 100);
    rrect(ctx, gx, gy, gw, gh, 22); ctx.fillStyle = 'rgba(30,8,48,0.88)'; ctx.fill();
    const g = ctx.createLinearGradient(gx, 0, gx + gw, 0); // 오로라 색 게이지
    g.addColorStop(0, '#5dffb0'); g.addColorStop(0.4, '#6ad1ff'); g.addColorStop(0.75, '#c78bff'); g.addColorStop(1, '#ffd23e');
    ctx.save(); rrect(ctx, gx, gy, gw, gh, 22); ctx.clip();
    ctx.fillStyle = g; ctx.fillRect(gx, gy, (gw * sc.gauge) / 100, gh);
    ctx.restore();
    for (const m of [75, 90]) { ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(gx + (gw * m) / 100 - 2, gy - 4, 4, gh + 8); }
    // 클리어 선 (곡이 끝날 때 이 선을 넘어 있으면 CLEAR)
    const cl = CONFIG.clear[this.diff] ?? 50, cx = gx + (gw * cl) / 100;
    ctx.fillStyle = sc.gauge >= cl ? '#7dff9a' : '#ff6aa8'; ctx.fillRect(cx - 3, gy - 8, 6, gh + 16);
    text(ctx, 'CLEAR', cx, gy - 2, { size: 14, color: sc.gauge >= cl ? '#7dff9a' : '#ff9ac4', stroke: '#14062b', strokeW: 4 });
    const grade = sc.grade();
    text(ctx, `축제 열기 ${Math.round(sc.gauge)}%`, gx + 16, gy + gh / 2 + 1, { size: 24, align: 'left', color: '#fff', stroke: '#14062b', strokeW: 5 });
    text(ctx, sc.gauge >= cl ? `클리어 중 · ${grade.name}` : `클리어까지 ${Math.ceil(cl - sc.gauge)}%`, gx + gw - 16, gy + gh / 2 + 1, { size: 24, align: 'right', color: '#fff', stroke: '#14062b', strokeW: 5 });
    // 구간 진행 점
    this.chart.sections.forEach((s, i) => {
      const x = gx + 40 + i * ((gw - 230) / 3);
      const on = i <= this.sectionIdx;
      ctx.beginPath(); ctx.arc(x, 92, 8, 0, Math.PI * 2); ctx.fillStyle = on ? ['#3ee8ff', '#ff4fd8', '#ffd23e', '#7dff5a'][i] : '#4a3a70'; ctx.fill();
      text(ctx, s.name, x + 14, 93, { size: 16, align: 'left', color: on ? '#fff' : '#7a6aa0' });
    });
    // 남은 시간
    const remain = Math.max(0, this.chart.duration - Math.max(0, songT));
    frostPanel(ctx, 1330, 18, 340, 94);
    text(ctx, '남은 시간', 1356, 44, { size: 20, align: 'left', color: '#bfe6ff', weight: 400 });
    text(ctx, `${Math.floor(remain / 60)}:${String(Math.floor(remain % 60)).padStart(2, '0')}`, 1356, 84, { size: 44, align: 'left', weight: 400, stroke: '#26173d', strokeW: 6 });
    text(ctx, `${this.N}인 · ${{ easy: '쉬움', normal: '보통', hard: '어려움' }[this.diff]}`, 1650, 84, { size: 22, align: 'right', color: '#bfe6ff', weight: 400 });
    // 카메라 PiP
    if (app.settings.showCamera && !this.demo && app.camera.status === 'on' && app.camera.video.videoWidth) {
      const r = { x: 1700, y: 10, w: 200, h: 112 };
      ctx.save();
      if (!app.settings.cameraFlip) { ctx.translate(r.x + r.w, r.y); ctx.scale(-1, 1); } else ctx.translate(r.x, r.y); // 반전 카메라는 이미 거울 영상
      ctx.drawImage(app.camera.video, 0, 0, r.w, r.h); ctx.restore();
      app.hub.slots.forEach((s, i) => { if (i < this.N && s.lm) drawSkeleton(ctx, s.lm, r, { color: CONFIG.playerColors[i], lw: 2, head: false }); });
      ctx.lineWidth = 3; ctx.strokeStyle = '#ff4fd8'; ctx.strokeRect(r.x, r.y, r.w, r.h);
    }
    // 하단: 콤보
    if (sc.combo >= 2) {
      const big = 1 + Math.pow(1 - ((this.beat ?? 0) % 1), 6) * 0.08;
      frostPanel(ctx, W / 2 - 170, 1010, 340, 64, { r: 30 });
      text(ctx, `${sc.combo} COMBO`, W / 2, 1044, { size: 42 * big, weight: 400, color: sc.combo >= 30 ? '#ffd23e' : sc.combo >= 20 ? '#ffb0e0' : '#ffffff', stroke: '#26173d', strokeW: 6 });
    }
  }
}

export { hexA };
