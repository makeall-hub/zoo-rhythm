// 6가지 기본 입력(L-UP, R-UP, L-OUT, R-OUT, L-KNEE, R-KNEE)을 플레이어별로 독립 인식한다.
// - 같은 팔의 UP/OUT 은 하나의 상태기계(none/up/out)로 관리 → 동시에 활성화될 수 없음
// - 서로 다른 신체 부위의 입력은 독립 → 어떤 조합이든 동시 활성화 가능
// - 히스테리시스(활성화 기준 ≠ 해제 기준) + 프레임 확인으로 떨림에 의한 반복 입력 방지
// - 온셋 시각은 조건을 처음 만족한 프레임의 '촬영 시각'을 사용 (확인 프레임 지연을 보정)
import { CONFIG } from '../config.js';
import { computeFeatures } from './bodyMetrics.js';

export class GestureRecognizer {
  constructor(opts = {}) {
    this.cfg = { ...CONFIG.gesture, ...(opts.gesture || {}) };
    this.sensitivity = opts.sensitivity ?? 1.0;
    this.aspect = opts.aspect ?? 16 / 9;
    this.visMin = opts.visMin ?? CONFIG.vision.visibilityMin;
    this.reset();
  }

  reset() {
    const mkArm = () => ({ state: 'none', onsetT: 0, cand: null, candN: 0, candT: 0, offN: 0, offT: 0, lastVisT: -1e9 });
    const mkLeg = () => ({ active: false, onsetT: 0, candN: 0, candT: 0, offN: 0, offT: 0, lastVisT: -1e9 });
    this.arms = { L: mkArm(), R: mkArm() };
    this.legs = { L: mkLeg(), R: mkLeg() };
    this._suspectN = 0; this.legsSuspect = false; this.confirmN = this.cfg.confirmFrames;
    this.baseline = null;        // 서 있을 때 무릎-엉덩이 수직 거리(몸통 단위)
    this.features = null;
    this.quality = { body: false, arms: false, legs: false };
  }

  setSensitivity(k) { this.sensitivity = Math.max(0.5, Math.min(1.6, k)); }

  /** 현재 활성화된 입력 목록 */
  activeActions() {
    const out = [];
    for (const s of ['L', 'R']) {
      if (this.arms[s].state === 'up') out.push(`${s}-UP`);
      if (this.arms[s].state === 'out') out.push(`${s}-OUT`);
    }
    for (const s of ['L', 'R']) if (this.legs[s].active) out.push(`${s}-KNEE`);
    return out;
  }

  /**
   * @param lm 필터링된 랜드마크 (null 이면 이 프레임에서 사람을 못 찾음)
   * @param tMs 프레임 촬영 시각 (performance.now 기준 ms)
   * @returns events [{action, type:'on'|'off', t}]
   */
  update(lm, tMs) {
    const ev = [];
    // 인식 간격이 길면(초당 11회 미만: 2인·느린 기기) 확인 프레임을 1로 → 짧게 취한 자세도 놓치지 않음.
    // 온셋 시각은 그대로 첫 프레임 촬영 시각이라 판정 정확도는 같다 (떨림 방지는 켜기/끄기 기준 차이가 맡음)
    const dt = this._lastT != null ? tMs - this._lastT : 33;
    this._lastT = tMs;
    this._dtAvg = this._dtAvg == null ? dt : this._dtAvg * 0.8 + Math.min(300, dt) * 0.2;
    this.confirmN = this._dtAvg > 90 ? 1 : this.cfg.confirmFrames;
    const f = lm ? computeFeatures(lm, this.aspect, this.visMin) : { valid: false };
    this.features = f;
    this.quality = {
      body: !!f.valid,
      arms: !!(f.valid && f.arms.L.vis && f.arms.R.vis),
      legs: !!(f.valid && f.legs.L.vis && f.legs.R.vis),
    };
    for (const s of ['L', 'R']) this._updateArm(s, f.valid ? f.arms[s] : { vis: false }, tMs, ev);
    this._updateLegs(f, tMs, ev);
    // 두 다리가 함께 '접혀' 보이면(서 있는데 양 무릎을 든 것처럼) 다리가 화면 밖·가려짐으로 모델이 추정한 값 → 다리 안 보임 안내
    if (this.legsSuspect) this.quality.legs = false;
    return ev;
  }

  // ---------------- 팔 ----------------
  _armConds(a) {
    const k = this.sensitivity;
    const U = this.cfg.up, O = this.cfg.out;
    // 손이 어깨보다 확실히 높으면 '만세(골대)' 자세도 손 들기로 본다.
    // 실제 교실 사진(2인)에서 손을 머리 높이로 든 팔이 손 높이 0.3~0.45·상승각 30~55° 로 잡힘 →
    // 팔꿈치를 굽혔으면(< 140°) 상승각 20° 이상, 팔을 폈으면 40° 이상 (곧게 편 대각선 팔은 '옆으로 뻗기'와 구분)
    const highUp = a.rise > (U.highRise ?? 0.28) / k && (a.elev > (U.highElev ?? 40) || (a.elbow < 140 && a.elev > 20));
    const upOn = (a.rise > U.onRise / k && a.elev > U.onElev - (k - 1) * 15) || highUp;
    const upOff = a.rise < U.offRise / k || (a.elev < U.offElev - (k - 1) * 15 && !(a.rise > 0.3 / k && a.elev > 22));
    const outOn = a.reach > O.onReach / k && a.elev <= O.onElevMax && a.elev >= O.onElevMin && a.elbow > O.onElbow - (k - 1) * 30;
    const outOff = a.reach < O.offReach / k || a.elev > O.offElevMax || a.elev < O.offElevMin || a.elbow < O.offElbow - (k - 1) * 30;
    // 강한 동작(임계값을 크게 넘음)은 1프레임만에 확정해 지연을 줄인다
    const upStrong = a.rise > (U.onRise / k) * 2.2 && a.elev > 65;
    const outStrong = a.reach > (O.onReach / k) * 1.35 && Math.abs(a.elev) < 20 && a.elbow > 155;
    return { upOn, upOff, outOn, outOff, upStrong, outStrong };
  }

  _updateArm(side, a, t, ev) {
    const st = this.arms[side];
    const C = this.cfg;
    if (!a.vis) {
      // 가려짐: 일정 시간 상태 유지 후 강제 해제
      if (st.state !== 'none' && t - st.lastVisT > C.occlusionHoldMs) {
        ev.push({ action: `${side}-${st.state.toUpperCase()}`, type: 'off', t });
        st.state = 'none';
      }
      st.cand = null; st.candN = 0;
      return;
    }
    st.lastVisT = t;
    const c = this._armConds(a);

    // 1) 현재 상태 유지/해제
    if (st.state !== 'none') {
      const off = st.state === 'up' ? c.upOff : c.outOff;
      if (off) {
        if (st.offN === 0) st.offT = t;
        st.offN++;
        // 반대 상태의 강한 조건이 나오면 즉시 전환 (위↔옆)
        const switchNow = (st.state === 'up' && c.outOn) || (st.state === 'out' && c.upOn);
        if (st.offN >= C.releaseFrames || switchNow) {
          ev.push({ action: `${side}-${st.state.toUpperCase()}`, type: 'off', t: st.offT });
          st.state = 'none';
          st.offN = 0;
        }
      } else st.offN = 0;
    }

    // 2) 새 입력 후보
    const cand = c.upOn ? 'up' : (c.outOn ? 'out' : null);
    if (cand && cand !== st.state) {
      if (st.cand === cand) st.candN++;
      else { st.cand = cand; st.candN = 1; st.candT = t; }
    } else { st.cand = null; st.candN = 0; }

    if (st.state === 'none' && st.cand) {
      const strong = st.cand === 'up' ? c.upStrong : c.outStrong;
      if (st.candN >= this.confirmN || strong) {
        st.state = st.cand;
        st.onsetT = st.candT;
        ev.push({ action: `${side}-${st.state.toUpperCase()}`, type: 'on', t: st.candT });
        st.cand = null; st.candN = 0;
      }
    }
  }

  // ---------------- 무릎 ----------------
  _updateLegs(f, t, ev) {
    const C = this.cfg, K = C.knee, k = this.sensitivity;
    const L = f.valid ? f.legs.L : { vis: false };
    const R = f.valid ? f.legs.R : { vis: false };
    const legs = { L, R };

    // 기준(서 있는 자세) 갱신: 두 무릎이 모두 내려가 있을 때만 천천히 적응
    if (L.vis && R.vis && !this.legs.L.active && !this.legs.R.active) {
      const m = Math.max(L.drop, R.drop);
      if (m > 0.45 && m < 1.6) {
        if (this.baseline === null) this.baseline = m;
        else if (m > this.baseline * 0.85) this.baseline += (m - this.baseline) * 0.04;
      }
    }
    const base = this.baseline ?? 0.9;
    const onR = 1 - (1 - K.onRatio) * k;
    const offR = Math.max(onR + 0.06, 1 - (1 - K.offRatio) * k);
    const diffOn = K.diffOn / k;
    const ratio = (g) => (g.vis ? g.drop / base : null);
    const r = { L: ratio(L), R: ratio(R) };
    // 양 무릎 동시 입력은 게임에 없다(점프 금지). 두 다리가 함께 짧게 보이는 건 대개 다리가 화면 밖이거나 가려져
    // 모델이 '추정'한 자세 → 그 동안은 무릎 입력을 새로 만들지 않고, 켜져 있던 무릎도 끈다 (예전: '양무릎 계속 든 상태'로 굳음)
    const suspectNow = r.L !== null && r.R !== null && r.L < onR && r.R < onR; // 서 있는 다리는 이만큼 접히지 않음
    this._suspectN = suspectNow ? (this._suspectN || 0) + 1 : 0;
    this.legsSuspect = this._suspectN >= 3;

    for (const s of ['L', 'R']) {
      const o = s === 'L' ? 'R' : 'L';
      const st = this.legs[s];
      const g = legs[s], go = legs[o];
      if (!g.vis) {
        if (st.active && t - st.lastVisT > C.occlusionHoldMs) {
          ev.push({ action: `${s}-KNEE`, type: 'off', t });
          st.active = false;
        }
        st.candN = 0;
        continue;
      }
      st.lastVisT = t;
      const rs = r[s], ro = r[o];
      // 반대쪽 무릎과의 차이: 한쪽만 들어야 활성화 (반대쪽 오인식 방지)
      const diffOk = ro === null ? rs < onR - 0.08 : (ro - rs) > diffOn;
      // 발목 근거: 든 쪽 발목이 반대쪽보다 올라가 있어야 함 (발목이 보일 때만)
      let ankleOk = true;
      if (g.ankleVis && go.vis && go.ankleVis) ankleOk = (go.ankleDrop - g.ankleDrop) > K.ankleDiffOn / k;
      // 한 번에 한쪽 무릎만: 반대쪽 무릎이 켜져 있으면 새로 켜지 않음 · 두 다리가 함께 접혀 보이면(추정 자세) 켜지 않음
      const otherOn = this.legs[o].active;
      const on = rs < onR && diffOk && ankleOk && !otherOn && !suspectNow;
      // 끄기: 다리를 내렸거나, 두 다리가 계속 함께 접혀 보이는 추정 자세일 때
      const off = rs > offR || this.legsSuspect;

      if (st.active) {
        if (off) {
          if (st.offN === 0) st.offT = t;
          st.offN++;
          if (st.offN >= C.releaseFrames) {
            ev.push({ action: `${s}-KNEE`, type: 'off', t: st.offT });
            st.active = false; st.offN = 0;
          }
        } else st.offN = 0;
      } else if (on) {
        if (st.candN === 0) st.candT = t;
        st.candN++;
        const strong = rs < onR - 0.2 && (ro === null || ro - rs > diffOn * 2);
        if (st.candN >= this.confirmN || strong) {
          st.active = true; st.onsetT = st.candT; st.candN = 0;
          ev.push({ action: `${s}-KNEE`, type: 'on', t: st.candT });
        }
      } else st.candN = 0;
    }
    this.kneeDebug = { base, rL: r.L, rR: r.R, onR, offR };
  }
}
