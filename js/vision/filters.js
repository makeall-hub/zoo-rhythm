// One Euro Filter: 느린 움직임에서는 떨림을 강하게 줄이고, 빠른 동작에서는 지연을 최소화한다.
class LowPass {
  constructor() { this.y = null; }
  filter(x, a) { this.y = this.y === null ? x : this.y + a * (x - this.y); return this.y; }
}

function alpha(cutoff, dt) {
  const tau = 1 / (2 * Math.PI * cutoff);
  return 1 / (1 + tau / dt);
}

export class OneEuro {
  constructor({ minCutoff = 1.5, beta = 0.3, dCutoff = 1.0 } = {}) {
    this.minCutoff = minCutoff; this.beta = beta; this.dCutoff = dCutoff;
    this.x = new LowPass(); this.dx = new LowPass(); this.tPrev = null;
  }
  reset() { this.x = new LowPass(); this.dx = new LowPass(); this.tPrev = null; }
  filter(value, tSec) {
    if (this.tPrev === null || tSec <= this.tPrev) {
      this.tPrev = tSec;
      this.dx.filter(0, 1);
      return this.x.filter(value, 1);
    }
    const dt = Math.min(0.2, tSec - this.tPrev);
    this.tPrev = tSec;
    const prev = this.x.y;
    const d = (value - prev) / dt;
    const ed = this.dx.filter(d, alpha(this.dCutoff, dt));
    const cutoff = this.minCutoff + this.beta * Math.abs(ed);
    return this.x.filter(value, alpha(cutoff, dt));
  }
}

/** 33개 포즈 랜드마크 (x, y) 를 각각 필터링 */
export class LandmarkFilterBank {
  constructor(opts) { this.opts = opts; this.fx = []; this.fy = []; }
  filter(lm, tSec) {
    const out = new Array(lm.length);
    for (let i = 0; i < lm.length; i++) {
      if (!this.fx[i]) { this.fx[i] = new OneEuro(this.opts); this.fy[i] = new OneEuro(this.opts); }
      const p = lm[i];
      out[i] = { x: this.fx[i].filter(p.x, tSec), y: this.fy[i].filter(p.y, tSec), z: p.z, visibility: p.visibility, presence: p.presence };
    }
    return out;
  }
}
