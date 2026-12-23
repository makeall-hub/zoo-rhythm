// 오리지널 축제 음악을 Web Audio 로 실시간 합성한다 (음원 파일 불필요, 저작권 문제 없음).
// 모든 음은 템포 맵의 정확한 박 시각에 '미리 예약(look-ahead scheduling)'되므로 노트 타이밍과 샘플 단위로 일치한다.
// mode: 'music' (전체 편곡) | 'metronome' (박자 기반 테스트 모드: 클릭음만)

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// 코드 진행 (루트 MIDI, 장/단)
const PROG_A = [[53, 'M'], [48, 'M'], [50, 'm'], [46, 'M']];      // F  C  Dm Bb
const PROG_B = [[50, 'm'], [46, 'M'], [53, 'M'], [48, 'M']];      // Dm Bb F  C
const PROG_F = [[55, 'M'], [50, 'M'], [52, 'm'], [48, 'M']];      // G  D  Em C (피날레 전조)
const triad = (root, q) => [root, root + (q === 'M' ? 4 : 3), root + 7];

export class SynthMusic {
  constructor(engine, song, tempo, { mode = 'music' } = {}) {
    this.e = engine; this.ctx = engine.ctx; this.song = song; this.tempo = tempo; this.mode = mode;
    this.out = this.ctx.createGain(); this.out.gain.value = 0.85; this.out.connect(engine.music);
    this.timer = null;
    this.nextStep = 0;
    this.totalSteps = song.endBar * 16;
    this.voices = new Set();
  }

  start(startCtx) {
    this.startCtx = startCtx;
    this.nextStep = 0;
    const tick = () => this._schedule();
    this.timer = setInterval(tick, 25);
    tick();
  }

  stop(fade = 0.3) {
    clearInterval(this.timer); this.timer = null;
    const t = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setValueAtTime(this.out.gain.value, t);
    this.out.gain.linearRampToValueAtTime(0, t + fade);
    for (const v of this.voices) { try { v.stop(t + fade + 0.05); } catch (_) {} }
    this.voices.clear();
  }

  _stepTime(step) { return this.startCtx + this.tempo.beatToTime(step / 4); }

  _schedule() {
    // 0.4초 앞까지 미리 예약: 메인 스레드가 잠깐 막혀도(카메라 연결·모델 교체 등) 음악이 끊기지 않게 (판정과 무관)
    const horizon = this.ctx.currentTime + 0.4;
    while (this.nextStep < this.totalSteps) {
      const ts = this._stepTime(this.nextStep);
      if (ts > horizon) break;
      if (ts >= this.ctx.currentTime - 0.02) {
        const bar = Math.floor(this.nextStep / 16), s = this.nextStep % 16;
        const dur16 = this._stepTime(this.nextStep + 1) - ts;
        if (this.mode === 'metronome') this._metro(bar, s, ts);
        else this._play(bar, s, ts, dur16);
      }
      this.nextStep++;
    }
  }

  _track(src, stopAt) {
    this.voices.add(src);
    src.onended = () => this.voices.delete(src);
    src.stop(stopAt);
  }

  // ---------------- 악기 ----------------
  _env(g, t, a, peak, d, sustain = 0) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(sustain, 0.0001), t + a + d);
  }
  kick(t, v = 1) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.12);
    this._env(g, t, 0.002, 0.9 * v, 0.28);
    o.connect(g).connect(this.out); o.start(t); this._track(o, t + 0.32);
  }
  noiseHit(t, { v = 0.3, type = 'highpass', f = 7000, q = 0.7, d = 0.05 } = {}) {
    const c = this.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.e.noise; fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    this._env(g, t, 0.001, v, d);
    s.connect(fl).connect(g).connect(this.out);
    s.start(t, Math.random() * 0.5); this._track(s, t + d + 0.05);
  }
  clap(t, v = 0.5) {
    for (let i = 0; i < 3; i++) this.noiseHit(t + i * 0.009, { v: v * (i === 2 ? 1 : 0.6), type: 'bandpass', f: 1600, q: 1.2, d: i === 2 ? 0.16 : 0.02 });
  }
  hat(t, v = 0.18, open = false) { this.noiseHit(t, { v, f: 8000, d: open ? 0.22 : 0.045 }); }
  crash(t, v = 0.25) { this.noiseHit(t, { v, f: 5000, q: 0.4, d: 1.4 }); }
  tone(t, midi, dur, { type = 'sawtooth', v = 0.15, cutoff = 2000, a = 0.01, rel = 0.12, detune = 0, q = 1, sweep = 0 } = {}) {
    const c = this.ctx, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    o.type = type; o.frequency.value = mtof(midi); o.detune.value = detune;
    f.type = 'lowpass'; f.frequency.setValueAtTime(cutoff, t); f.Q.value = q;
    if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(80, cutoff * sweep), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + a);
    g.gain.setValueAtTime(v, t + Math.max(a, dur - 0.01));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + rel);
    o.connect(f).connect(g).connect(this.out); o.start(t); this._track(o, t + dur + rel + 0.05);
  }
  pad(t, notes, dur, v = 0.05, bright = 1200) {
    for (const n of notes) for (const d of [-8, 8]) this.tone(t, n, dur, { type: 'sawtooth', v, cutoff: bright, a: 0.25, rel: 0.4, detune: d });
  }
  riser(t, dur, v = 0.22) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.e.noise; s.loop = true; f.type = 'bandpass'; f.Q.value = 2;
    f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(9000, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + dur);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.05);
    s.connect(f).connect(g).connect(this.out); s.start(t); this._track(s, t + dur + 0.1);
  }

  // ---------------- 편곡 ----------------
  _section(bar) {
    if (bar >= this.song.endBar - 2) return 'end';
    const s = this.song.sections.find((x) => bar >= x.startBar && bar < x.endBar);
    return s ? s.id : 'end';
  }

  _metro(bar, s, t) {
    if (s % 4 !== 0) return;
    this.tone(t, s === 0 ? 84 : 77, 0.03, { type: 'square', v: s === 0 ? 0.2 : 0.12, cutoff: 6000, a: 0.001, rel: 0.03 });
  }

  _play(bar, s, t, d16) {
    const sec = this._section(bar);
    const beatStep = s % 4 === 0;
    const beat = s / 4;
    const prog = sec === 'challenge' ? PROG_B : sec === 'finale' || sec === 'end' ? PROG_F : PROG_A;
    const [root, q] = prog[bar % 4];
    const ch = triad(root, q);
    const barDur = d16 * 16;

    if (sec === 'end') {
      if (bar === this.song.endBar - 2 && s === 0) {
        this.kick(t); this.crash(t, 0.35);
        this.pad(t, [55, 59, 62, 67, 71].map((n) => n + 12), barDur * 1.8, 0.05, 3000);
        this.tone(t, 43, barDur * 1.5, { type: 'sawtooth', v: 0.22, cutoff: 500 });
      }
      return;
    }

    // 카운트인 (0~1 마디): 스틱 소리
    if (bar < 2) {
      if (beatStep) this.tone(t, bar === 1 && beat === 0 ? 88 : 81, 0.025, { type: 'square', v: 0.12, cutoff: 7000, a: 0.001, rel: 0.02 });
      if (bar === 1 && s === 8) this.riser(t, barDur / 2, 0.08);
      return;
    }

    // 패드 (매 마디)
    if (s === 0) {
      const bright = { opening: 900, groove: 1300, challenge: 1700, finale: 2600 }[sec];
      this.pad(t, ch.map((n) => n + 12), barDur * 0.95, sec === 'opening' ? 0.035 : 0.03, bright);
    }

    // 드럼
    if (sec === 'opening') {
      if (s === 0 || s === 8) this.kick(t, 0.8);
      if (bar >= 8 && (s === 4 || s === 12)) this.clap(t, 0.32);
      if (bar >= 8 && s % 4 === 2) this.hat(t, 0.1);
    } else {
      if (beatStep) this.kick(t, sec === 'groove' ? 0.85 : 1);
      if (s === 4 || s === 12) this.clap(t, sec === 'finale' ? 0.55 : 0.45);
      if (s % 4 === 2) this.hat(t, 0.16, sec !== 'groove' && s === 14);
      if (sec !== 'groove' && s % 2 === 1) this.hat(t, 0.06);
      if (sec === 'finale' && s === 0 && bar % 4 === 2) this.crash(t, 0.2);
      if (s === 0 && this.song.sections.some((x) => x.startBar === bar)) this.crash(t, 0.3);
    }

    // 베이스
    const bassNote = root - 12;
    if (sec === 'opening' && bar >= 8 && beatStep) this.tone(t, bassNote, d16 * 3, { v: 0.2, cutoff: 500, rel: 0.05 });
    if (sec === 'groove' && [0, 3, 6, 8, 10, 14].includes(s)) this.tone(t, bassNote + (s === 14 ? 7 : 0), d16 * 1.6, { v: 0.2, cutoff: 650, rel: 0.04, q: 3 });
    if ((sec === 'challenge' || sec === 'finale') && s % 2 === 0) this.tone(t, bassNote + (s % 4 === 2 ? 12 : 0), d16 * 1.4, { v: 0.19, cutoff: sec === 'finale' ? 900 : 700, rel: 0.03, q: 4, sweep: 0.5 });

    // 아르페지오 / 리드
    const arp = [ch[0] + 24, ch[1] + 24, ch[2] + 24, ch[1] + 24];
    if (sec === 'groove' && s % 2 === 0) this.tone(t, arp[(s / 2) % 4], d16 * 0.9, { type: 'square', v: 0.045, cutoff: 2600, a: 0.003, rel: 0.06 });
    if (sec === 'challenge') this.tone(t, arp[s % 4] + (s >= 8 ? 12 : 0), d16 * 0.7, { type: 'square', v: 0.035, cutoff: 3200, a: 0.002, rel: 0.04 });
    if (sec === 'finale') {
      // 2마디짜리 오리지널 멜로디 모티프 (코드톤 기반)
      const motif = [0, null, 2, null, 1, null, 2, 3, null, 2, 1, null, 0, null, 1, null];
      const idx = motif[s];
      if (idx !== null) {
        const tones = [ch[0] + 24, ch[1] + 24, ch[2] + 24, ch[0] + 36];
        this.tone(t, tones[idx], d16 * 1.7, { type: 'sawtooth', v: 0.06, cutoff: 3500, a: 0.005, rel: 0.1, detune: 6 });
        this.tone(t, tones[idx] + 12, d16 * 1.2, { type: 'triangle', v: 0.03, cutoff: 6000, a: 0.005, rel: 0.1 });
      }
    }
    // 오프닝 멜로디 힌트 (벨)
    if (sec === 'opening' && bar >= 8 && (s === 0 || s === 6 || s === 10)) this.tone(t, ch[(s / 2) % 3] + 24, d16 * 3, { type: 'triangle', v: 0.06, cutoff: 5000, a: 0.002, rel: 0.4 });

    // 구간 전환 직전 라이저 + 스네어 롤
    const ends = this.song.sections.slice(0, -1).map((x) => x.endBar - 1);
    if (ends.includes(bar) && s === 0) this.riser(t, barDur, 0.12);
    if (bar === ends[ends.length - 1] && s >= 8) this.noiseHit(t, { v: 0.12 + (s - 8) * 0.02, type: 'bandpass', f: 1800, q: 1, d: 0.06 });
  }
}

/** 외부 음원 파일 재생 (song.audio.url) */
// 한 번 풀어 둔 음원은 기억해 두고 다시 쓴다 (다시 하기·곡 미리듣기에서 기다리지 않게)
const DECODED = new Map();

export class FileMusic {
  /** @param offsetSec 음원 파일에서 0마디(곡 시간 0)가 시작되는 시각 */
  constructor(engine, buffer, offsetSec = 0) { this.e = engine; this.buffer = buffer; this.offset = offsetSec; this.src = null; }

  /** 음원 데이터: 단일 HTML 이면 내장 데이터, 아니면 파일 */
  static async _bytes(url) {
    const E = globalThis.__ZR_EMBED__;
    const emb = E?.audio?.(url);
    if (emb) return emb.buffer.slice(emb.byteOffset, emb.byteOffset + emb.byteLength);
    const r = await fetch(url);
    if (!r.ok) throw new Error(`음원 파일을 불러올 수 없습니다: ${url}`);
    return r.arrayBuffer();
  }

  static async decode(engine, url) {
    if (!DECODED.has(url)) {
      const p = FileMusic._bytes(url).then((b) => engine.ctx.decodeAudioData(b));
      DECODED.set(url, p);
      p.catch(() => DECODED.delete(url));
    }
    return DECODED.get(url);
  }

  static async load(engine, audio) {
    const a = typeof audio === 'string' ? { url: audio } : audio;
    return new FileMusic(engine, await FileMusic.decode(engine, a.url), a.offsetSec || 0);
  }

  /**
   * startCtx: 곡 시간 0 이 울릴 오디오 시각 = 음원 파일 0초.
   * (첫 마디 위치 offsetSec 은 TempoMap 이 이미 노트 시각에 더해 두므로 여기서 또 당기면 노트가 offsetSec 만큼 늦게 도착한다)
   */
  start(startCtx) {
    const c = this.e.ctx;
    this.g = c.createGain(); this.g.connect(this.e.music);
    this.src = c.createBufferSource(); this.src.buffer = this.buffer; this.src.connect(this.g);
    const when = startCtx;
    if (when >= c.currentTime) this.src.start(when);
    else this.src.start(c.currentTime, Math.min(this.buffer.duration, c.currentTime - when));
  }
  stop(fade = 0.3) {
    if (!this.src) return;
    const t = this.e.ctx.currentTime;
    this.g.gain.setValueAtTime(this.g.gain.value, t); this.g.gain.linearRampToValueAtTime(0, t + fade);
    try { this.src.stop(t + fade + 0.05); } catch (_) {}
    this.src = null;
  }
}
