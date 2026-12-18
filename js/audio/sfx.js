// 효과음 (판정, 콤보, 미션, 카운트다운, UI)
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class Sfx {
  constructor(engine) { this.e = engine; this.ctx = engine.ctx; this.last = {}; }

  _tone(midi, t, dur, { type = 'triangle', v = 0.2, a = 0.004 } = {}) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = mtof(midi);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.e.sfx); o.start(t); o.stop(t + dur + 0.02);
  }

  // 같은 소리가 한 프레임에 여러 번(4명 동시 판정) 겹쳐 커지지 않도록 제한
  _gate(key, ms = 40) {
    const now = performance.now();
    if (this.last[key] && now - this.last[key] < ms) return false;
    this.last[key] = now; return true;
  }

  judge(j) {
    if (!this._gate('j' + j)) return;
    const t = this.ctx.currentTime;
    if (j === 'PERFECT') { this._tone(91, t, 0.18, { v: 0.12 }); this._tone(96, t + 0.02, 0.22, { v: 0.08, type: 'sine' }); }
    else if (j === 'GREAT') this._tone(88, t, 0.15, { v: 0.1 });
    else if (j === 'GOOD') this._tone(84, t, 0.12, { v: 0.08, type: 'sine' });
    else if (j === 'MISS') this._tone(45, t, 0.12, { v: 0.06, type: 'square' });
  }

  mission(success) {
    const t = this.ctx.currentTime;
    if (success) [79, 83, 86, 91].forEach((m, i) => this._tone(m, t + i * 0.05, 0.3, { v: 0.09 }));
    else this._tone(52, t, 0.2, { v: 0.05, type: 'sawtooth' });
  }

  combo(m) {
    const t = this.ctx.currentTime;
    const base = m >= 30 ? 79 : 74;
    [0, 4, 7, 12, 16].forEach((d, i) => this._tone(base + d, t + i * 0.045, 0.25, { v: 0.08, type: 'square' }));
  }

  count(n) { const t = this.ctx.currentTime; this._tone(n === 0 ? 84 : 72, t, n === 0 ? 0.4 : 0.15, { v: 0.15, type: 'square' }); }
  select() { const t = this.ctx.currentTime; this._tone(79, t, 0.08, { v: 0.1 }); this._tone(86, t + 0.06, 0.12, { v: 0.1 }); }
  tick() { if (this._gate('tick', 80)) this._tone(90, this.ctx.currentTime, 0.04, { v: 0.05, type: 'sine' }); }
  fanfare(grade) {
    const t = this.ctx.currentTime;
    const seqs = {
      legend: [67, 71, 74, 79, 83, 86, 91],
      great: [67, 71, 74, 79, 83],
      fun: [67, 72, 76, 79],
      sad: [67, 65, 64, 60],
    };
    (seqs[grade] || seqs.fun).forEach((m, i) => this._tone(m, t + i * 0.11, 0.5, { v: 0.1, type: i % 2 ? 'triangle' : 'square' }));
  }
}
