// 포즈 랜드마크 → 신체 크기에 정규화된 특징값.
// 카메라 거리/키 차이를 없애기 위해 모든 길이는 '몸통 길이' 단위, 방향은 몸 기준 좌표계(위/바깥)로 계산한다.

export const LM = {
  NOSE: 0,
  L_SHOULDER: 11, R_SHOULDER: 12, L_ELBOW: 13, R_ELBOW: 14, L_WRIST: 15, R_WRIST: 16,
  L_HIP: 23, R_HIP: 24, L_KNEE: 25, R_KNEE: 26, L_ANKLE: 27, R_ANKLE: 28,
};

const DEG = 180 / Math.PI;

function visOf(p, useVis) {
  if (!p) return 0;
  const inside = p.x > -0.03 && p.x < 1.03 && p.y > -0.03 && p.y < 1.03;
  if (!useVis) return inside ? 1 : 0;
  const v = (typeof p.visibility === 'number' && !Number.isNaN(p.visibility)) ? p.visibility : 1;
  return inside ? v : Math.min(v, 0.2);
}

const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
const dot = (a, b) => a.x * b.x + a.y * b.y;
const len = (a) => Math.hypot(a.x, a.y);
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const norm = (a) => { const l = len(a) || 1; return { x: a.x / l, y: a.y / l }; };

function angleAt(a, b, c) { // b 에서의 각도
  const u = sub(a, b), v = sub(c, b);
  const d = (len(u) * len(v)) || 1;
  return Math.acos(Math.max(-1, Math.min(1, dot(u, v) / d))) * DEG;
}

/**
 * @param lm  NormalizedLandmark[33]
 * @param aspect 영상 가로/세로 비 (x 를 정사각 좌표로 보정)
 * @param visMin 관절 가시성 최소값
 */
export function computeFeatures(lm, aspect = 16 / 9, visMin = 0.5) {
  if (!lm || lm.length < 29) return { valid: false };
  // 일부 런타임에서 visibility 가 전부 0 으로 나오는 경우 → 화면 내부 여부로 대체
  let maxVis = 0;
  for (const i of [11, 12, 23, 24, 25, 26]) maxVis = Math.max(maxVis, lm[i]?.visibility || 0);
  const useVis = maxVis > 0;
  const P = (i) => ({ x: lm[i].x * aspect, y: lm[i].y, v: visOf(lm[i], useVis) });
  const ok = (...ps) => ps.every((p) => p.v >= visMin);

  const LS = P(LM.L_SHOULDER), RS = P(LM.R_SHOULDER);
  const LH = P(LM.L_HIP), RH = P(LM.R_HIP);
  if (!ok(LS, RS)) return { valid: false, reason: 'shoulders' };

  const mSh = mid(LS, RS);
  const hipsOk = ok(LH, RH);
  const mHip = hipsOk ? mid(LH, RH) : null;
  const shoulderW = len(sub(LS, RS));
  let up = { x: 0, y: -1 };
  let scale = shoulderW / 0.7;
  if (hipsOk) {
    const tv = sub(mSh, mHip);
    const torso = len(tv);
    if (torso > shoulderW * 0.6) { scale = torso; up = norm(tv); }
  }
  if (scale < 1e-4) return { valid: false, reason: 'scale' };

  // 몸의 왼쪽 바깥 방향: 오른어깨→왼어깨 벡터를 위 방향에 직교화
  let outL = { x: -up.y, y: up.x }; // 카메라를 정면으로 볼 때 사람의 왼쪽 = 영상 +x
  const side = sub(LS, RS);
  const sp = { x: side.x - dot(side, up) * up.x, y: side.y - dot(side, up) * up.y };
  if (len(sp) > 0.25 * scale) outL = norm(sp);
  const outR = { x: -outL.x, y: -outL.y };

  const arm = (S, E, W, out) => {
    if (!ok(S, E, W)) return { vis: false };
    const a = sub(W, S);
    const rise = dot(a, up) / scale;
    const reach = dot(a, out) / scale;
    return {
      vis: true,
      rise,                                 // 손목이 어깨보다 얼마나 위인가
      reach,                                // 손목이 어깨보다 얼마나 바깥인가
      elev: Math.atan2(rise, reach) * DEG,  // 팔의 상승각 (0=수평 바깥, 90=위)
      elbow: angleAt(S, E, W),              // 팔꿈치 펴짐 각도 (180=완전히 폄)
    };
  };
  const down = { x: -up.x, y: -up.y };
  const leg = (H, K, A) => {
    // 다리가 화면 밖일 때 모델이 '추정'한 가짜 무릎으로 입력이 생기지 않도록 무릎·발목이 화면 안에 보여야 함
    if (!ok(H, K, A) || !hipsOk || K.y > 0.985 || A.y > 0.995) return { vis: false };
    const drop = dot(sub(K, H), down) / scale;           // 무릎이 엉덩이보다 얼마나 아래인가
    const ankleVis = true;
    const ankleDrop = ankleVis ? dot(sub(A, H), down) / scale : null;
    return { vis: true, drop, ankleVis, ankleDrop, kneeAngle: ankleVis ? angleAt(H, K, A) : null };
  };

  const LE = P(LM.L_ELBOW), RE = P(LM.R_ELBOW), LW = P(LM.L_WRIST), RW = P(LM.R_WRIST);
  const LK = P(LM.L_KNEE), RK = P(LM.R_KNEE), LA = P(LM.L_ANKLE), RA = P(LM.R_ANKLE);

  return {
    valid: true,
    scale,
    up, outL,
    center: { x: (hipsOk ? (mSh.x + mHip.x) / 2 : mSh.x) / aspect, y: hipsOk ? (mSh.y + mHip.y) / 2 : mSh.y },
    hipsVisible: hipsOk,
    arms: { L: arm(LS, LE, LW, outL), R: arm(RS, RE, RW, outR) },
    legs: { L: leg(LH, LK, LA), R: leg(RH, RK, RA) },
  };
}
