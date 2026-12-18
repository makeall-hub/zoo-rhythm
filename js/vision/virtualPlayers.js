// 가상 플레이어: 실제 MediaPipe 랜드마크와 같은 형식(33점, 정규화 좌표)의 자세를 합성한다.
// 용도 ① 참가자가 없을 때 자동 데모 모드  ② 카메라 없이 전체 파이프라인(인식→판정) 테스트
// 합성된 랜드마크도 실제 사람과 똑같이 GestureRecognizer 를 거쳐 입력이 만들어진다.

// 몸 좌표계 (X: 사람의 왼쪽 = +, Y: 위 = +, 단위 = 몸통 길이)
const REST = {
  arm: { E: [0.5, 0.45], W: [0.55, -0.05] },
  leg: { K: [0.21, -0.9], A: [0.22, -1.8] },
};
const TARGET = {
  up: { E: [0.55, 1.5], W: [0.62, 2.0] },
  out: { E: [0.97, 1.02], W: [1.47, 1.05] },
  knee: { K: [0.24, -0.3], A: [0.27, -1.05] },
};
const lerp = (a, b, t) => a + (b - a) * t;
const lerp2 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

/**
 * @param amt { L:{up,out,knee}, R:{up,out,knee} } 0..1
 * @param o { cx, hipY, T, aspect, noise, rng, bob }
 */
export function synthLandmarks(amt, o) {
  const { cx = 0.5, hipY = 0.55, T = 0.2, aspect = 16 / 9, noise = 0, rng = Math.random, bob = 0, yaw = 0 } = o;
  const cy = Math.cos(yaw); // 몸을 돌리면 좌우 폭이 cos(각도)로 줄고, 등을 보이면 좌우가 뒤집혀 보인다
  const lm = new Array(33);
  const put = (i, X, Y, vis = 0.98) => {
    const nx = noise ? (rng() - 0.5) * 2 * noise : 0;
    const ny = noise ? (rng() - 0.5) * 2 * noise : 0;
    lm[i] = { x: cx + (X * cy * T) / aspect + nx, y: hipY - bob - Y * T + ny, z: 0, visibility: vis, presence: vis };
  };
  // 머리 (0~10)
  put(0, 0, 1.38);
  for (let i = 1; i <= 10; i++) {
    const s = i <= 3 || i === 7 || i === 9 ? 1 : -1;
    put(i, s * (i >= 9 ? 0.05 : 0.07 + (i % 3) * 0.02), i >= 9 ? 1.27 : 1.43);
  }
  for (const side of ['L', 'R']) {
    const sg = side === 'L' ? 1 : -1;
    const a = amt[side] || {};
    const up = a.up || 0, out = a.out || 0, knee = a.knee || 0;
    // 팔: up/out 중 큰 쪽으로 보간 (같은 팔이 두 방향을 동시에 할 수는 없음)
    const tgt = up >= out ? TARGET.up : TARGET.out;
    const k = Math.max(up, out);
    const E = lerp2(REST.arm.E, tgt.E, k), W = lerp2(REST.arm.W, tgt.W, k);
    const K = lerp2(REST.leg.K, TARGET.knee.K, knee), A = lerp2(REST.leg.A, TARGET.knee.A, knee);
    const i0 = side === 'L' ? 0 : 1;
    put(11 + i0, sg * 0.42, 1.0);
    put(13 + i0, sg * E[0], E[1]);
    put(15 + i0, sg * W[0], W[1]);
    put(17 + i0, sg * (W[0] + 0.03), W[1] - 0.08);
    put(19 + i0, sg * (W[0] + 0.01), W[1] - 0.1);
    put(21 + i0, sg * (W[0] - 0.02), W[1] - 0.06);
    put(23 + i0, sg * 0.2, 0);
    put(25 + i0, sg * K[0], K[1]);
    put(27 + i0, sg * A[0], A[1]);
    put(29 + i0, sg * (A[0] - 0.03), A[1] - 0.06);
    put(31 + i0, sg * (A[0] + 0.05), A[1] - 0.1);
  }
  return lm;
}

export function amountsFromActions(actions) {
  const amt = { L: { up: 0, out: 0, knee: 0 }, R: { up: 0, out: 0, knee: 0 } };
  for (const a of actions) {
    const [s, t] = a.split('-');
    amt[s][t.toLowerCase()] = 1;
  }
  return amt;
}

// 결정적 난수 (재현 가능한 데모/테스트)
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gauss(rng) {
  const u = 1 - rng(), v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** 채보를 보고 박자에 맞춰 움직이는 가상 플레이어 */
export class VirtualPlayer {
  constructor({ slot, cx, T = 0.17, aspect = 16 / 9, skill = 0.85, seed = 1 }) {
    this.slot = slot; this.cx = cx; this.T = T; this.aspect = aspect;
    this.rng = mulberry32(seed);
    this.skill = skill;
    this.plan = []; // [{start, end, actions}]
  }

  /** notes: [{t, actions}] (이 플레이어에게 배정된 노트) */
  setNotes(notes) {
    this.plan = notes.map((n) => {
      const miss = this.rng() > this.skill + 0.08;
      const err = gauss(this.rng) * (0.05 + (1 - this.skill) * 0.15);
      // 임계값 통과가 목표 시각과 맞도록 약간 일찍 움직이기 시작
      const start = n.t - 0.09 + err;
      if (n.actions.includes('TURN')) { const s0 = n.t - 0.95 + err; return { start: s0, end: s0 + 0.95 + (this.rng() - 0.5) * 0.2, actions: miss ? [] : n.actions, turn: true }; }
      // 롱노트는 끝까지 유지 (실력이 낮으면 가끔 일찍 내림)
      if (n.hold) return { start, end: start + n.hold * (this.rng() > this.skill ? 0.5 : 1) + 0.2, actions: miss ? [] : n.actions };
      return { start, end: start + 0.32, actions: miss ? [] : n.actions };
    });
  }

  amountsAt(t) {
    const amt = { L: { up: 0, out: 0, knee: 0 }, R: { up: 0, out: 0, knee: 0 } };
    const RAMP = 0.14;
    for (const p of this.plan) {
      if (p.turn) continue;
      if (t < p.start - 0.01 || t > p.end + RAMP) continue;
      const k = t < p.start + RAMP ? (t - p.start) / RAMP : t > p.end ? 1 - (t - p.end) / RAMP : 1;
      const v = Math.max(0, Math.min(1, k));
      for (const a of p.actions) {
        const [s, ty] = a.split('-');
        const key = ty.toLowerCase();
        amt[s][key] = Math.max(amt[s][key], v);
      }
    }
    // 같은 팔에서 up/out 이 겹치면 큰 쪽만
    for (const s of ['L', 'R']) {
      if (amt[s].up && amt[s].out) { if (amt[s].up >= amt[s].out) amt[s].out = 0; else amt[s].up = 0; }
    }
    return amt;
  }

  landmarks(t, beatPhase = 0) {
    const bob = Math.abs(Math.sin(beatPhase * Math.PI)) * 0.008;
    let yaw = 0;
    for (const p of this.plan) if (p.turn && p.actions.length && t >= p.start && t <= p.end) { const u = (t - p.start) / (p.end - p.start); yaw = 2 * Math.PI * u * u * (3 - 2 * u); }
    return synthLandmarks(this.amountsAt(t), { cx: this.cx, hipY: 0.56, T: this.T, aspect: this.aspect, noise: 0.0015, rng: this.rng, bob, yaw });
  }
}
