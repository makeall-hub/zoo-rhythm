// 신체 인식 로직 단위 테스트 (합성 랜드마크 사용) — node tests/test-vision.mjs
import { GestureRecognizer } from '../js/vision/gestures.js';
import { MultiPersonTracker } from '../js/vision/tracker.js';
import { synthLandmarks, amountsFromActions, mulberry32 } from '../js/vision/virtualPlayers.js';
import { ACTIONS } from '../js/config.js';

let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) pass++; else { fail++; console.log('  ✗', msg); } };
const eqSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

const rng = mulberry32(7);
function run(rec, actions, frames, t0, opts = {}) {
  let t = t0; const evs = [];
  for (let i = 0; i < frames; i++) {
    const lm = synthLandmarks(amountsFromActions(actions), { cx: opts.cx ?? 0.5, T: opts.T ?? 0.2, noise: opts.noise ?? 0.002, rng });
    evs.push(...rec.update(lm, t));
    t += 33;
  }
  return { t, evs };
}

// 1) 단일 동작 6종 + 조합 7종: 정확히 그 입력만 활성화
const cases = [
  ...ACTIONS.map((a) => [a]),
  ['L-UP', 'R-UP'], ['L-OUT', 'R-OUT'], ['L-UP', 'R-OUT'], ['L-UP', 'R-KNEE'], ['L-OUT', 'R-KNEE'],
  ['L-UP', 'R-UP', 'L-KNEE'], ['R-UP', 'L-KNEE'], ['L-OUT', 'R-UP', 'R-KNEE'],
];
for (const T of [0.1, 0.16, 0.2, 0.23]) {          // 카메라 거리(신체 크기) 변화
  for (const c of cases) {
    const rec = new GestureRecognizer({ aspect: 16 / 9 });
    let { t } = run(rec, [], 20, 0, { T });
    const r = run(rec, c, 10, t, { T });
    ok(eqSet(rec.activeActions(), c), `T=${T} ${c.join('+')} → ${rec.activeActions().join('+')}`);
    const ons = r.evs.filter((e) => e.type === 'on').map((e) => e.action);
    ok(eqSet(ons, c), `T=${T} ${c.join('+')} 온셋 이벤트 ${ons.join(',')}`);
    const r2 = run(rec, [], 10, r.t, { T });
    ok(rec.activeActions().length === 0, `T=${T} ${c.join('+')} 해제 실패`);
    ok(r2.evs.filter((e) => e.type === 'off').length === c.length, `T=${T} ${c.join('+')} 해제 이벤트 수`);
  }
}

// 2) 떨림(노이즈 큼)에도 반복 입력이 생기지 않음 — 1.5초 유지 동안 온셋 1회
{
  const rec = new GestureRecognizer({});
  run(rec, [], 15, 0);
  const r = run(rec, ['L-UP', 'R-KNEE'], 45, 600, { noise: 0.006 });
  const ons = r.evs.filter((e) => e.type === 'on');
  ok(ons.length === 2, `노이즈 유지 중 온셋 ${ons.length}회 (2회 기대)`);
}

// 3) 경계 근처에서 흔들림 → 히스테리시스로 깜빡임 억제
{
  const rec = new GestureRecognizer({});
  let t = 0;
  for (let i = 0; i < 15; i++) { rec.update(synthLandmarks(amountsFromActions([]), { rng }), t); t += 33; }
  let ons = 0;
  for (let i = 0; i < 60; i++) {
    const amt = { L: { up: i < 5 ? i / 5 : 0.7 + (i % 2 ? 0.04 : -0.04), out: 0, knee: 0 }, R: {} };
    ons += rec.update(synthLandmarks(amt, { rng, noise: 0.002 }), t).filter((e) => e.type === 'on').length;
    t += 33;
  }
  ok(ons === 1, `경계 흔들림 온셋 ${ons}회 (1회 기대)`);
}

// 4) 같은 팔 UP→OUT 전환: 동시에 활성화되지 않음
{
  const rec = new GestureRecognizer({});
  run(rec, [], 15, 0);
  let r = run(rec, ['L-UP'], 8, 600);
  let both = false;
  let t = r.t;
  for (let i = 0; i <= 10; i++) {
    const k = i / 10;
    const amt = { L: { up: 1 - k, out: k, knee: 0 }, R: {} };
    rec.update(synthLandmarks(amt, { rng }), t); t += 33;
    const a = rec.activeActions();
    if (a.includes('L-UP') && a.includes('L-OUT')) both = true;
  }
  run(rec, ['L-OUT'], 6, t);
  ok(!both, 'L-UP 과 L-OUT 동시 활성화 발생');
  ok(eqSet(rec.activeActions(), ['L-OUT']), `전환 후 ${rec.activeActions()}`);
}

// 5) 재입력: 해제 후 다시 하면 새 온셋
{
  const rec = new GestureRecognizer({});
  let { t } = run(rec, [], 15, 0);
  let n = 0;
  for (let k = 0; k < 3; k++) {
    let r = run(rec, ['R-KNEE'], 8, t); n += r.evs.filter((e) => e.type === 'on').length;
    r = run(rec, [], 8, r.t); t = r.t;
  }
  ok(n === 3, `무릎 3회 반복 → 온셋 ${n}회`);
}

// 6) 가려짐: 짧은 가려짐은 유지, 긴 가려짐은 해제
{
  const rec = new GestureRecognizer({});
  let { t } = run(rec, [], 15, 0);
  ({ t } = run(rec, ['R-UP'], 6, t));
  for (let i = 0; i < 6; i++) { rec.update(null, t); t += 33; } // 200ms
  ok(rec.activeActions().includes('R-UP'), '짧은 가려짐에서 해제됨');
  for (let i = 0; i < 10; i++) { rec.update(null, t); t += 33; }
  ok(!rec.activeActions().includes('R-UP'), '긴 가려짐에서 해제 안 됨');
}

// 7) 온셋 시각은 첫 조건 만족 프레임
{
  const rec = new GestureRecognizer({});
  let { t } = run(rec, [], 15, 0);
  const first = t;
  const r = run(rec, ['L-UP'], 4, t);
  const on = r.evs.find((e) => e.type === 'on');
  ok(on && on.t === first, `온셋 시각 ${on?.t} (기대 ${first})`);
}

// 8) 다중 인물 추적: 4명이 조금씩 움직이고 순서가 섞여 들어와도 ID 유지
{
  const tr = new MultiPersonTracker({ aspect: 16 / 9 });
  const xs = [0.15, 0.38, 0.62, 0.85];
  const idOf = new Map();
  let stable = true;
  for (let f = 0; f < 300; f++) {
    const poses = xs.map((x, i) => synthLandmarks(amountsFromActions(f % 40 < 20 && i % 2 ? ['L-OUT'] : []),
      { cx: x + Math.sin(f / 30 + i) * 0.03, T: 0.16, noise: 0.002, rng }));
    // 순서 섞기 + 가끔 한 명 누락(가려짐)
    const shuffled = poses.map((p, i) => ({ p, i })).sort(() => rng() - 0.5);
    const drop = f % 50 === 25 ? 2 : -1;
    const input = shuffled.filter((o) => o.i !== drop);
    tr.update(input.map((o) => o.p), f * 33);
    for (const t of tr.tracks) {
      // 어떤 사람인지: 가장 가까운 원래 위치
      const who = xs.map((x, i) => [Math.abs(x - t.x), i]).sort((a, b) => a[0] - b[0])[0][1];
      if (!idOf.has(t.id)) idOf.set(t.id, who);
      else if (idOf.get(t.id) !== who) stable = false;
    }
  }
  ok(stable, '트랙 ID 가 다른 사람으로 바뀜');
  ok(tr.tracks.length === 4, `트랙 수 ${tr.tracks.length} (4 기대)`);
  ok(idOf.size === 4, `생성된 ID 수 ${idOf.size} (4 기대: 잠깐 가려져도 새 ID 안 생김)`);
}

// 9) 중복 검출 억제 (같은 사람이 2번 검출)
{
  const tr = new MultiPersonTracker({ aspect: 16 / 9 });
  for (let f = 0; f < 10; f++) {
    const a = synthLandmarks(amountsFromActions([]), { cx: 0.5, T: 0.2, rng, noise: 0.001 });
    const b = synthLandmarks(amountsFromActions([]), { cx: 0.505, T: 0.2, rng, noise: 0.001 });
    tr.update([a, b], f * 33);
  }
  ok(tr.tracks.length === 1, `중복 검출 트랙 ${tr.tracks.length}`);
}

// 10) 발이 화면 밖(다리 일부만 보임) → 무릎 입력이 생기지 않고 '다리 안 보임' 상태
{
  const rec = new GestureRecognizer({});
  let t = 0, kneeOn = 0;
  for (let i = 0; i < 60; i++) {
    const lm = synthLandmarks(amountsFromActions(i % 20 < 10 ? ['L-KNEE'] : []), { cx: 0.5, hipY: 0.8, T: 0.2, noise: 0.004, rng });
    kneeOn += rec.update(lm, t).filter((e) => e.action.endsWith('KNEE')).length; t += 33;
  }
  ok(kneeOn === 0, `발이 안 보이는데 무릎 입력 ${kneeOn}회`);
  ok(rec.quality.legs === false && rec.quality.arms === true, '다리 안 보임 상태 표시');
}

// 11) 카메라가 약간 기울어져도(몸 기준 좌표계) 정상 인식
{
  const rot = (lm, a) => lm.map((p) => { const dx = (p.x - 0.5) * 16 / 9, dy = p.y - 0.5; return { ...p, x: 0.5 + (dx * Math.cos(a) - dy * Math.sin(a)) * 9 / 16, y: 0.5 + dx * Math.sin(a) + dy * Math.cos(a) }; });
  for (const c of [['L-UP'], ['R-OUT'], ['L-KNEE'], ['L-UP', 'R-KNEE']]) {
    const rec = new GestureRecognizer({});
    let t = 0;
    for (let i = 0; i < 15; i++) { rec.update(rot(synthLandmarks(amountsFromActions([]), { T: 0.17, rng }), 0.17), t); t += 33; }
    for (let i = 0; i < 8; i++) { rec.update(rot(synthLandmarks(amountsFromActions(c), { T: 0.17, rng }), 0.17), t); t += 33; }
    ok(eqSet(rec.activeActions(), c), `10° 기울기 ${c} → ${rec.activeActions()}`);
  }
}

// --- 카메라 좌우 반전: 좌표 뒤집기 + 왼쪽/오른쪽 관절 맞바꿈
{
  const { flipPose } = await import('../js/vision/inputHub.js');
  const lm = Array.from({ length: 33 }, (_, i) => ({ x: 0.3 + i * 0.001, y: 0.5, z: 0, visibility: 1 }));
  lm[15] = { x: 0.2, y: 0.1, z: 0, visibility: 1 }; // 왼손목(15)을 높이 든 상태
  const f = flipPose(lm);
  ok(Math.abs(f[16].x - 0.8) < 1e-9 && f[16].y === 0.1, '반전: 왼손목 → 오른손목 자리, x 좌우 뒤집힘');
  ok(Math.abs(f[0].x - (1 - lm[0].x)) < 1e-9, '반전: 코(0)는 같은 번호, x 만 뒤집힘');
  ok(flipPose(f).every((p, i) => Math.abs(p.x - lm[i].x) < 1e-9 && p.y === lm[i].y), '반전 두 번 = 원래대로');
}

console.log(`vision tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
