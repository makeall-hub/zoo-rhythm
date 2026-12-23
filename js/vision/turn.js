// 제자리 한 바퀴 돌기(턴) 감지
// 원리: 정면일 때 어깨 폭(몸통 길이 대비)이 넓고, 옆으로 돌면 거의 0 으로 줄어든다.
//  - 정면 어깨 폭 기준값을 사람마다 자동으로 잡고 (최근 몇 초의 상위값)
//  - '옆모습(폭이 기준의 35% 이하)' → 다시 '정면(75% 이상, 원래 좌우 방향)' 으로 돌아오면 한 바퀴로 본다.
//  - strict 모드: 반 바퀴만 돌다 돌아온 것과 구분하려고 '등 쪽 증거'(옆모습 2번, 좌우 뒤집힘, 잠깐 놓침 중 하나)를 추가로 요구
// 손발 스무딩 필터를 거치지 않은 원래 랜드마크를 써야 짧은 옆모습 순간을 놓치지 않는다.
export const TURN_DEFAULTS = {
  sideRatio: 0.35,    // 기준 폭 대비 이 이하면 옆모습
  frontRatio: 0.75,   // 이 이상 + 원래 방향이면 정면 복귀
  midRatio: 0.5,      // 두 번째 옆모습을 세기 위한 중간 복귀
  maxDur: 2.4,        // 첫 옆모습부터 정면 복귀까지 최대 시간(초)
  baselineSec: 4,     // 기준 폭 계산 구간
  cooldown: 0.8,      // 턴 인정 후 다음 턴까지 최소 간격
  strict: true,
  minVis: 0.3,
};

export class TurnDetector {
  constructor(o = {}) { this.o = { ...TURN_DEFAULTS, ...o }; this.reset(); }
  reset() { this.hist = []; this.state = 'front'; this.t0 = 0; this.dips = 0; this.flip = false; this.lost = false; this.lastTurn = -99; this.sign = 0; this.signVotes = 0; this.lastSeen = null; this.raw = null; this._bSig = null; this._bVal = null; this._bT = -1; }

  /** 기준 폭: 최근 baselineSec 동안 |폭| 의 상위 80% 값 (턴 중에는 갱신 안 함) */
  _baseline() {
    if (this.hist.length < 5) return null;
    // 기준값은 천천히 변하는 값이라 0.2초마다만 다시 계산한다 (매 프레임 정렬 제거).
    // 기록이 바뀌지 않았으면(턴 도중 등) 지난번 값을 그대로 쓴다.
    const h = this.hist, last = h[h.length - 1].t, sig = h.length + ':' + h[0].t + ':' + last;
    if (sig === this._bSig || (this._bVal != null && last - this._bT < 0.2 && last >= this._bT)) return this._bVal;
    this._bT = last;
    const v = h.map((e) => e.w).sort((a, b) => a - b);
    this._bSig = sig;
    return (this._bVal = v[Math.floor(v.length * 0.8)]);
  }

  /**
   * @param lm 33개 랜드마크 [{x,y,z,visibility}] (정규화 좌표, 원본) 또는 null(놓침)
   * @param t  초
   * @param aspect 화면 가로/세로 비
   * @returns true 면 이 프레임에 한 바퀴 완료
   */
  update(lm, t, aspect = 16 / 9) {
    const o = this.o;
    if (!lm) { if (this.state !== 'front') this.lost = true; this._timeout(t); return false; }
    const g = (i) => lm[i];
    const ls = g(11), rs = g(12), lh = g(23), rh = g(24);
    if (!ls || !rs || !lh || !rh) return false;
    const msx = (ls.x + rs.x) / 2 * aspect, msy = (ls.y + rs.y) / 2, mhx = (lh.x + rh.x) / 2 * aspect, mhy = (lh.y + rh.y) / 2;
    const T = Math.hypot(msx - mhx, msy - mhy);
    if (T < 1e-4) return false;
    const sw = ((ls.x - rs.x) * aspect) / T;     // 부호: 정면이면 (거울 아님 기준) 양수
    const hw = ((lh.x - rh.x) * aspect) / T;
    const w = Math.abs(sw) * 0.7 + Math.abs(hw) * 0.3 * 1.9; // 엉덩이 폭은 어깨보다 좁아서 보정
    const s = Math.sign(sw * 0.7 + hw * 0.3);
    this.raw = { sw, hw, w };
    const B = this._baseline();
    if (this.state === 'front') {
      // 정면일 때만 기준값·정면 방향 학습
      this.hist.push({ t, w }); while (this.hist.length && t - this.hist[0].t > o.baselineSec) this.hist.shift();
      if (B && w > B * 0.6) { this.signVotes += s; this.signVotes = Math.max(-30, Math.min(30, this.signVotes)); this.sign = Math.sign(this.signVotes) || s; }
    }
    if (!B) return false;
    const r = w / B;
    this.ratio = r;
    switch (this.state) {
      case 'front':
        if (r < o.sideRatio && t - this.lastTurn > o.cooldown) { this.state = 'side'; this.t0 = t; this.dips = 1; this.flip = false; this.lost = false; }
        break;
      case 'side':
        if (r > o.midRatio) this.state = 'mid';
        break;
      case 'mid':
        if (r < o.sideRatio) { this.dips++; this.state = 'side'; }
        else if (s !== this.sign && r > o.midRatio * 0.8) this.flip = true;
        break;
    }
    if ((this.state === 'mid' || this.state === 'side') && r >= o.frontRatio && s === this.sign) {
      const ok = !o.strict || this.dips >= 2 || this.flip || this.lost;
      const dur = t - this.t0;
      this.state = 'front';
      if (ok && dur <= o.maxDur) { this.lastTurn = t; return true; }
      return false;
    }
    this._timeout(t);
    return false;
  }
  _timeout(t) { if (this.state !== 'front' && t - this.t0 > this.o.maxDur) this.state = 'front'; }
}
