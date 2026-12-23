// 리듬 엔진 / 채보 / 판정 / 협동 테스트 — node tests/test-game.mjs
// 검사할 곡: node tests/test-game.mjs songs/zoo.js (기본: 합성 곡 festival) — npm test 가 곡마다 돌림
const SONG_FILE = process.argv[2] || process.env.SONG_FILE;
const SONG = (await import(SONG_FILE ? new URL('../' + SONG_FILE, import.meta.url).href : '../songs/festival.js')).default;
const IS_FESTIVAL = SONG.id === 'zoo-festival';
console.log(`곡: ${SONG.title}`);
import { compileChart, distributeRoles, buildTimeline } from '../js/game/chart.js';
import { feasibleForOne } from '../js/game/actions.js';
import { Judge } from '../js/game/judge.js';
import { ScoreKeeper } from '../js/game/score.js';
import { TempoMap } from '../js/core/tempo.js';
import { GestureRecognizer } from '../js/vision/gestures.js';
import { VirtualPlayer } from '../js/vision/virtualPlayers.js';
import { CONFIG } from '../js/config.js';
import { TurnDetector } from '../js/vision/turn.js';
import { synthLandmarks } from '../js/vision/virtualPlayers.js';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  ✗', m); } };

// --- 템포 맵
{
  const tm = new TempoMap(SONG.tempo, 4);
  // (템포 맵 계산 검사는 템포가 바뀌는 합성 곡 기준)
  if (IS_FESTIVAL) ok(Math.abs(tm.barToTime(18) - 18 * 4 * 0.6) < 1e-9, 'bar18 시간');
  const b = 18 * 4 + 10;
  ok(Math.abs(tm.timeToBeat(tm.beatToTime(b)) - b) < 1e-9, 'beat<->time 왕복');
  if (IS_FESTIVAL) ok(Math.abs(tm.beatToTime(1) - tm.beatToTime(0) - 0.6) < 1e-9, '100BPM 한 박 0.6초');
  else ok(Math.abs(tm.beatToTime(1) - tm.beatToTime(0) - 60 / SONG.tempo[0].bpm) < 1e-9, '한 박 길이 = 60/BPM');
  const dur = tm.barToTime(SONG.endBar);
  console.log(`  곡 길이 ${dur.toFixed(1)}초 (${Math.floor(dur / 60)}분 ${Math.round(dur % 60)}초)`);
  ok(dur >= 120 && dur <= 200, '곡 길이 2분 ~ 3분 20초');
  ok(SONG.sections.length === 4 && SONG.sections.map((x) => x.id).join() === 'opening,groove,challenge,finale', '4단계 구간 (OPENING·GROOVE·CHALLENGE·GRAND FINALE)');
  ok(SONG.sections.every((x, i) => i === 0 || x.startBar === SONG.sections[i - 1].endBar) && SONG.sections[3].endBar === SONG.endBar, '구간이 빈틈없이 곡 끝까지 이어짐');
}

// --- 난이도별 동작 구성: 쉬움은 팔 뻗기 없음, 보통·어려움은 6동작 모두
for (const diff of ['easy', 'normal', 'hard']) {
  for (const N of [1, 2, 3, 4]) {
    const ch = compileChart(SONG, { players: N, difficulty: diff });
    const used = new Set(ch.events.flatMap((e) => e.notes.flatMap((n) => n.actions)));
    const allowed = new Set([...CONFIG.difficulty[diff].actions, ...(CONFIG.difficulty[diff].turns ? ['TURN'] : [])]);
    ok([...used].every((a) => allowed.has(a)), `${diff} N=${N}: 허용 동작만 사용 (${[...used].join(',')})`);
    if (diff === 'easy') ok(!used.has('L-OUT') && !used.has('R-OUT'), `easy N=${N}: 팔 뻗기 없음`);
    else ok(used.has('L-OUT') && used.has('R-OUT'), `${diff} N=${N}: 팔 뻗기 포함`);
    ok(used.has('L-KNEE') && used.has('R-KNEE') && used.has('L-UP') && used.has('R-UP'), `${diff} N=${N}: 손들기·무릎 포함`);
    if (N === 1) console.log(`  ${diff}: 노트 ${ch.stats.notes}개 · 접근 ${CONFIG.difficulty[diff].approach}초 · 동작 ${[...used].length}종`);
  }
}
// --- 롱노트 판정: 유지 성공 / 중간에 내림 / 잠깐 끊김은 봐줌 · '너무 빨라요'
{
  const runJ = (inputs, note) => {
    const out = []; const j = new Judge([[{ id: 0, slot: 0, t: 2, ...note }]], { onJudge: (n, r, e, info) => out.push(r + (info?.early ? '(빠름)' : '')), onHold: (n, okk) => out.push(okk ? '유지성공' : '유지실패') });
    const ev = [...inputs].sort((a, b) => a[0] - b[0]);
    for (let t = 0, k = 0; t <= 6; t += 0.01) { while (k < ev.length && ev[k][0] <= t) { const [tt, a, ty] = ev[k++]; j.input(0, a, ty, tt); } j.update(t); }
    return out.join(',');
  };
  const H = { actions: ['L-UP', 'R-UP'], hold: 2, endT: 4 };
  ok(runJ([[2, 'L-UP', 'on'], [2.02, 'R-UP', 'on']], H) === 'PERFECT,유지성공', '롱노트 끝까지 유지 → 유지 성공');
  ok(runJ([[2, 'L-UP', 'on'], [2.02, 'R-UP', 'on'], [3.0, 'R-UP', 'off']], H) === 'PERFECT,유지실패', '롱노트 중간에 내림 → 유지 실패');
  ok(runJ([[2, 'L-UP', 'on'], [2.02, 'R-UP', 'on'], [3.0, 'R-UP', 'off'], [3.2, 'R-UP', 'on']], H) === 'PERFECT,유지성공', '0.2초 인식 끊김은 봐줌');
  ok(runJ([], H) === 'MISS,유지실패', '롱노트 시작 못 함 → MISS');
  ok(runJ([[1.0, 'L-UP', 'on']], { actions: ['L-UP'] }) === 'MISS(빠름)', '미리 자세 잡고 기다림 → 너무 빨라요');
  ok(runJ([[2.6, 'L-UP', 'on']], { actions: ['L-UP'] }) === 'MISS', '늦은 MISS 는 빠름 표시 없음');
  // 채보: 롱노트에 무릎 없음, 앞뒤 여유
  for (const diff of ['easy', 'normal', 'hard']) for (const N of [1, 4]) {
    const ch = compileChart(SONG, { players: N, difficulty: diff });
    const hs = ch.events.filter((e) => e.hold);
    ok(hs.length >= 4, `${diff} N=${N}: 롱노트 ${hs.length}개`);
    ok(hs.every((e) => e.notes.every((n) => n.actions.every((a) => !a.endsWith('KNEE')))), `${diff} N=${N}: 무릎 롱노트 없음`);
    ok(hs.every((e) => !ch.events.some((x) => x !== e && x.t > e.t - 0.9 && x.t < e.t + e.hold + 0.5)), `${diff} N=${N}: 롱노트 앞뒤 여유`);
    ok(hs.every((e) => e.hold === CONFIG.difficulty[diff].holds.dur), `${diff}: 유지 시간 ${CONFIG.difficulty[diff].holds.dur}초`);
  }
}

// --- 롱노트를 중간에 놓치면 팀 콤보도 끊김 (절반 이상 놓친 경우)
{
  const fake = { players: 2, difficulty: 'normal', holdCount: 2, events: [
    { id: 0, notes: [{ slot: 0, eventId: 0 }, { slot: 1, eventId: 0 }] },
    { id: 1, hold: 2, notes: [{ slot: 0, eventId: 1, hold: 2 }, { slot: 1, eventId: 1, hold: 2 }] }] };
  const run = (r1, r2) => { const sk = new ScoreKeeper(fake); for (const n of fake.events[0].notes) sk.record(n, 'PERFECT'); for (const n of fake.events[1].notes) sk.record(n, 'PERFECT'); const c0 = sk.combo; sk.holdResult(fake.events[1].notes[0], r1); sk.holdResult(fake.events[1].notes[1], r2); return [c0, sk.combo]; };
  ok(run(true, true)[1] === 2, '롱노트 모두 유지 → 콤보 유지');
  ok(run(false, false)[1] === 0, '롱노트 모두 놓침 → 콤보 끊김');
  ok(run(true, false)[1] === 2, '2명 중 1명만 놓침 → 콤보 유지 (MISS 와 같은 절반 규칙)');
  ok(run(false, null)[1] === 0, '1명 놓침 + 1명 인식 불가 → 콤보 끊김');
}

// --- 같은 동작 연속 금지: 플레이어마다 다음 노트에는 직전 노트에 없던 동작이 하나 이상
for (const diff of ['easy', 'normal', 'hard']) for (const N of [1, 2, 3, 4]) for (const seed of [undefined, 5, 77]) {
  const ch = compileChart(SONG, { players: N, difficulty: diff, seed });
  let bad = 0, ex = '';
  for (const notes of ch.notesBySlot) for (let i = 1; i < notes.length; i++) {
    const a = notes[i - 1].actions, b = notes[i].actions;
    if (b.every((x) => a.includes(x))) { bad++; ex = `${a.join('+')}→${b.join('+')} @${notes[i].t.toFixed(1)}`; }
  }
  ok(bad === 0, `${diff} N=${N} seed=${seed}: 연속 같은 동작 ${bad}건 ${ex}`);
}

// --- 턴 노트: 어려움에만, 구간마다 정해진 수, 앞뒤 여유
for (const N of [1, 2, 3, 4]) {
  for (const diff of ['easy', 'normal', 'hard']) {
    const ch = compileChart(SONG, { players: N, difficulty: diff });
    const turns = ch.events.filter((e) => e.notes.some((n) => n.actions.includes('TURN')));
    if (!CONFIG.difficulty[diff].turns) { ok(turns.length === 0, `${diff} N=${N}: 턴 없음`); continue; }
    ok(turns.length === 3 * CONFIG.difficulty[diff].turns, `${diff} N=${N}: 턴 ${turns.length}개`);
    for (const e of turns) {
      ok(e.notes.length === N && e.notes.every((n) => n.actions.length === 1 && n.win > 1), `hard N=${N}: 턴은 모두 함께·단독·넓은 판정 창`);
      ok(e.section !== 'opening', '턴은 OPENING 에 없음');
      const near = ch.events.filter((x) => x !== e && x.t > e.t - 1.5 && x.t < e.t + 0.9);
      ok(near.length === 0, `hard N=${N}: 턴 ${e.t.toFixed(1)}초 앞뒤 여유 (${near.length})`);
    }
    const off = compileChart(SONG, { players: N, difficulty: diff, turns: false });
    ok(off.events.every((e) => !e.notes.some((n) => n.actions.includes('TURN'))), `${diff} N=${N}: 턴 끄기 설정`);
  }
}

// --- 턴 감지기: 합성 자세로 속도·프레임레이트별 감지 / 일반 동작에서 오감지 없음
{
  const run = (yawFn, dur, fps, amtFn = () => ({}), noise = 0.002) => {
    const det = new TurnDetector(); let n = 0; let rngS = 7; const rng = () => ((rngS = (rngS * 16807) % 2147483647) / 2147483647);
    for (let t = 0; t <= dur; t += 1 / fps) if (det.update(synthLandmarks(amtFn(t), { cx: 0.5, T: 0.16, noise, rng, yaw: yawFn(t) }), t)) n++;
    return n;
  };
  const ss = (u) => u * u * (3 - 2 * u);
  for (const d of [0.7, 1.0, 1.4]) for (const fps of [30, 15, 10]) for (const dir of [1, -1]) {
    const n = run((t) => dir * 2 * Math.PI * ss(Math.min(1, Math.max(0, (t - 1.5) / d))), 1.5 + d + 1, fps);
    ok(n === 1, `턴 감지 ${d}초 ${fps}fps 방향${dir}: ${n}회`);
  }
  // 일반 동작 (팔·무릎 조합을 박자마다 바꿈) — 턴으로 잘못 잡히면 안 됨
  const combos = [['L-UP'], ['R-OUT'], ['L-UP', 'R-UP'], ['L-OUT', 'R-OUT'], ['L-KNEE'], ['R-UP', 'L-KNEE'], ['R-KNEE'], []];
  const amt = (t) => { const c = combos[Math.floor(t / 0.5) % combos.length]; const a = { L: {}, R: {} }; for (const x of c) { const [s, k] = x.split('-'); a[s][k.toLowerCase()] = 1; } return a; };
  ok(run(() => 0, 30, 15, amt) === 0, '일반 동작 30초: 턴 오감지 없음');
  ok(run((t) => 0.35 * Math.sin(t * 3), 20, 15, amt) === 0, '몸을 좌우로 살짝 비틀며 춤: 턴 오감지 없음');
  ok(run(() => 0, 20, 15, amt, 0.01) === 0, '랜드마크 흔들림이 큰 경우: 턴 오감지 없음');
}

// 어려움은 조합 노트가 많아야 함 (평균 동시 동작 수 ↑, 단일 동작 비율 ↓)
// 빠른 곡은 같은 동작 반복 간격 때문에 조합 평균 차이가 작을 수 있어, 사람당 초당 동작 수가 20% 이상 많고 조합·단일 비율도 더 어려우면 통과
for (const N of [1, 2, 3, 4]) {
  const st = (d) => { const ch = compileChart(SONG, { players: N, difficulty: d }); const ns = ch.events.filter((e) => !e.intro && !e.turn).flatMap((e) => e.notes); return { avg: ns.reduce((a, n) => a + n.actions.length, 0) / ns.length, single: ns.filter((n) => n.actions.length === 1).length / ns.length, aps: ns.reduce((a, n) => a + n.actions.length, 0) / N / ch.duration }; };
  const n = st('normal'), h = st('hard');
  ok((h.avg >= n.avg + (IS_FESTIVAL ? 0.25 : 0.2) && h.single <= n.single * 0.7) || (h.aps >= n.aps * 1.2 && h.avg > n.avg + 0.15 && h.single < n.single * 0.8), `N=${N} 어려움 조합 노트 (초당 동작 ${h.aps.toFixed(2)} / 보통 ${n.aps.toFixed(2)}): 평균 ${h.avg.toFixed(2)} (보통 ${n.avg.toFixed(2)}) · 단일 ${(h.single * 100).toFixed(0)}% (보통 ${(n.single * 100).toFixed(0)}%)`);
}
ok(CONFIG.difficulty.easy.approach > CONFIG.difficulty.normal.approach && CONFIG.difficulty.normal.approach > CONFIG.difficulty.hard.approach, '노트 속도: 쉬움 < 보통 < 어려움');

// --- 채보: 인원/난이도별 규칙 검사
for (const diff of ['easy', 'normal', 'hard']) {
  for (const N of [1, 2, 3, 4]) {
    const ch = compileChart(SONG, { players: N, difficulty: diff });
    const r = ch.stats.ratio;
    if (diff === 'normal') console.log(`  N=${N} ${diff}: 이벤트 ${ch.stats.events}, 노트 ${ch.stats.notes}, 개인 ${(r.solo * 100).toFixed(0)}% 동시 ${(r.unison * 100).toFixed(0)}% 역할 ${(r.role * 100).toFixed(0)}%`);
    // 각 구간 등장 확인
    for (const s of SONG.sections) ok(ch.events.some((e) => e.section === s.id), `${diff} N=${N} 구간 ${s.id} 노트 없음`);
    // 물리적 가능성 + 반복 간격 + 무릎 간격 + 이웃 팔 충돌
    const repeatGap = CONFIG.difficulty[diff].repeatGap;
    for (let p = 0; p < N; p++) {
      const notes = ch.notesBySlot[p];
      const last = {}; let lastKnee = -99;
      for (const n of notes) {
        ok(feasibleForOne(n.actions), `불가능 조합 ${n.actions}`);
        for (const a of n.actions) { if (last[a] !== undefined) ok(n.t - last[a] >= repeatGap - 1e-6, `${diff} N=${N} P${p + 1} ${a} 반복 간격 ${(n.t - last[a]).toFixed(2)}`); last[a] = n.t; }
        if (n.actions.some((a) => a.endsWith('KNEE'))) { ok(n.t - lastKnee >= 0.9 - 1e-6, `무릎 간격 ${(n.t - lastKnee).toFixed(2)}`); lastKnee = n.t; }
      }
      ok(notes.length > 30, `${diff} N=${N} P${p + 1} 노트 수 ${notes.length}`);
    }
    for (const e of ch.events) {
      const bySlot = Array.from({ length: N }, (_, p) => e.notes.find((n) => n.slot === p)?.actions);
      for (let i = 0; i + 1 < N; i++) ok(!(bySlot[i]?.includes('R-OUT') && bySlot[i + 1]?.includes('L-OUT')), `이웃 팔 충돌 ev${e.id}`);
      if (e.mode === 'unison') ok(e.notes.every((n) => n.actions.join() === e.notes[0].actions.join()), '전체 동시인데 동작이 다름');
      if (e.mode === 'solo' && N >= 2 && e.notes.length >= 2 && !e.intro) {
        // 개인별 노트는 가능하면 서로 달라야 한다 (쉬움은 동작이 4가지뿐이라 4명이면 가끔 겹침)
      }
    }
    if (N >= 2) {
      const solo = ch.events.filter((e) => e.mode === 'solo' && e.notes.length >= 2);
      const distinct = solo.filter((e) => new Set(e.notes.map((n) => n.actions.join('+'))).size === e.notes.length).length;
      ok(distinct / solo.length > (diff === 'easy' ? 0.8 : 0.9), `${diff} N=${N} 개인 노트 서로 다름 비율 ${(distinct / solo.length).toFixed(2)}`);
      const roles = ch.events.filter((e) => e.mode === 'role');
      ok(roles.length >= 5, `${diff} N=${N} 역할 분담 이벤트 ${roles.length}`);
      ok(roles.every((e) => new Set(e.notes.map((n) => n.actions.join('+'))).size > 1), '역할 분담인데 모두 같은 동작');
    }
    // 결정성
    const ch2 = compileChart(SONG, { players: N, difficulty: diff });
    ok(JSON.stringify(ch2.events) === JSON.stringify(ch.events), '같은 입력 → 같은 채보');
  }
}

// --- 협동 비율 조정 반영
{
  const a = compileChart(SONG, { players: 3, ratio: { solo: 0.8, unison: 0.1, role: 0.1 } }).stats.ratio;
  const b = compileChart(SONG, { players: 3, ratio: { solo: 0.1, unison: 0.45, role: 0.45 } }).stats.ratio;
  ok(a.solo > b.solo + 0.3, `비율 설정 반영 solo ${a.solo.toFixed(2)} vs ${b.solo.toFixed(2)}`);
}

// --- 역할 분배
{
  const four = ['L-UP', 'R-UP', 'L-KNEE', 'R-KNEE'];
  const d4 = distributeRoles(four, 4, 3); ok(d4.map((s) => s[0]).join() === four.join(), '4인 역할 = 1인 1역할 (P1 왼손, P2 오른손, P3 왼무릎, P4 오른무릎)');
  const d2 = distributeRoles(four, 2, 3); ok(d2 && d2.every((g) => feasibleForOne(g)) && d2.flat().length === 4, `2인 분배 ${JSON.stringify(d2)}`);
  const d3 = distributeRoles(four, 3, 3); ok(d3 && d3.every((g) => feasibleForOne(g)) && d3.flat().length === 4, `3인 분배 ${JSON.stringify(d3)}`);
  const d1 = distributeRoles(four, 1, 3); ok(d1 && feasibleForOne(d1[0]) && d1[0].length === 3, `1인 변환 ${JSON.stringify(d1)}`);
}

// --- 판정 창
{
  const notes = [[{ id: 0, slot: 0, actions: ['L-UP'], t: 10, eventId: 0 }, { id: 1, slot: 0, actions: ['L-UP', 'R-KNEE'], t: 12, eventId: 1 }, { id: 2, slot: 0, actions: ['R-UP'], t: 14, eventId: 2 }]];
  const got = [];
  const j = new Judge(notes, { onJudge: (n, r, e) => got.push([n.id, r, e]) });
  j.input(0, 'L-UP', 'on', 10.08); // PERFECT
  j.input(0, 'L-UP', 'off', 10.5);
  j.input(0, 'R-KNEE', 'on', 11.7);
  j.input(0, 'L-UP', 'on', 11.85); // 완성 11.85 → -150ms GREAT
  j.input(0, 'R-UP', 'on', 13.0);   // 너무 이름 → 아무것도 아님
  j.update(14.6);                   // 노트2 MISS
  ok(got[0][1] === 'PERFECT', `판정1 ${got[0]}`);
  ok(got[1][1] === 'GREAT' && Math.abs(got[1][2] + 0.15) < 1e-9, `판정2 ${got[1]}`);
  ok(got[2][1] === 'MISS', `판정3 ${got[2]}`);
  // 같은 입력을 계속 들고 있으면 다음 노트에 재사용 안 됨
  const got2 = [];
  const j2 = new Judge([[{ id: 0, slot: 0, actions: ['L-UP'], t: 1, eventId: 0 }, { id: 1, slot: 0, actions: ['L-UP'], t: 2, eventId: 1 }]], { onJudge: (n, r) => got2.push(r) });
  j2.input(0, 'L-UP', 'on', 1.0); j2.update(3);
  ok(got2.join() === 'PERFECT,MISS', `홀드 재사용 금지 ${got2}`);
  // 보류(인식 불가) 처리
  const got3 = [];
  const j3 = new Judge([[{ id: 0, slot: 0, actions: ['L-UP'], t: 1, eventId: 0 }]], { onJudge: (n, r) => got3.push(r), isAway: () => true });
  j3.update(3); ok(got3[0] === 'AWAY', 'AWAY 처리');
  // 판정 기다림: 인식 결과가 0.9초 늦게 도착(동작 시각은 노트 시각 +0.05초)해도 기다림 0.7초면 성공, 0.18초면 이미 MISS
  for (const [lateMs, want] of [[700, 'PERFECT'], [180, 'MISS']]) {
    const g = [];
    const jl = new Judge([[{ id: 0, slot: 0, actions: ['L-UP'], t: 1, eventId: 0 }]], { lateMs, onJudge: (n, r) => g.push(r) });
    for (let t = 0; t <= 1.9; t += 1 / 60) jl.update(t); // 화면은 계속 흘러가고
    jl.input(0, 'L-UP', 'on', 1.05);                         // 0.9초 늦게 도착한 입력 (시각은 동작한 순간)
    jl.update(3);
    ok(g.join() === want, `판정 기다림 ${lateMs}ms → ${want} (${g})`);
  }
}

// --- 통합 시뮬레이션: 가상 플레이어(합성 랜드마크) → 인식기 → 판정 → 점수
function simulate(N, skill, diff = 'normal', latencyErrMs = 0) {
  const ch = compileChart(SONG, { players: N, difficulty: diff });
  const bots = Array.from({ length: N }, (_, i) => new VirtualPlayer({ slot: i, cx: 1 - (0.15 + (0.7 * (i + 0.5)) / N), T: 0.15, skill, seed: 11 + i }));
  bots.forEach((b, i) => b.setNotes(ch.notesBySlot[i]));
  const recs = bots.map(() => new GestureRecognizer({}));
  const turns = bots.map(() => ({ det: new TurnDetector(), off: 0 }));
  const sk = new ScoreKeeper(ch);
  const judge = new Judge(ch.notesBySlot, { windowScale: CONFIG.difficulty[diff].windowScale, onJudge: (n, j) => sk.record(n, j), onHold: (n, ok) => sk.holdResult(n, ok) });
  const errs = [];
  const origOnJudge = judge.onJudge;
  judge.onJudge = (n, j, e) => { if (e !== null) errs.push(e); origOnJudge(n, j, e); };
  for (let t = -1; t < ch.duration + 1; t += 1 / 30) {
    bots.forEach((b, i) => {
      const lm = b.landmarks(t, 0);
      const evs = recs[i].update(lm, t * 1000);
      const tu = turns[i];
      if (tu.off && t >= tu.off) { evs.push({ action: 'TURN', type: 'off', t: t * 1000 }); tu.off = 0; }
      if (tu.det.update(lm, t)) { evs.push({ action: 'TURN', type: 'on', t: t * 1000 }); tu.off = t + 0.3; }
      for (const ev of evs) judge.input(i, ev.action, ev.type, ev.t / 1000 + latencyErrMs / 1000);
    });
    judge.update(t);
  }
  const s = sk.summary();
  const meanErr = errs.reduce((a, b) => a + b, 0) / (errs.length || 1);
  return { s, meanErr, done: judge.isDone() };
}
for (const N of [1, 2, 3, 4]) {
  const { s, meanErr, done } = simulate(N, 0.97);
  ok(s.holds.total > 0 && s.holds.ok >= s.holds.total * 0.8, `N=${N} 롱노트 유지 성공 ${s.holds.ok}/${s.holds.total}`);
  ok(s.festivalScore > 850000 && s.festivalScore <= 1000000, `N=${N} 최종 점수 ${s.festivalScore}`);
  ok(s.clear, `N=${N} 숙련봇 클리어`);
  console.log(`    최종 점수 ${s.festivalScore.toLocaleString()} · 롱노트 ${s.holds.ok}/${s.holds.total} · ${s.clear ? 'CLEAR' : 'FAILED'}`);
  console.log(`  시뮬 N=${N} 숙련봇: 점수 ${s.score} 정확도 ${s.accuracy.toFixed(1)}% 게이지 ${s.gauge.toFixed(0)} 등급 ${s.grade.name} 최고콤보 ${s.maxCombo} 미션 ${s.missions.success}/${s.missions.total} P/G/G/M ${s.counts.PERFECT}/${s.counts.GREAT}/${s.counts.GOOD}/${s.counts.MISS} 평균오차 ${(meanErr * 1000).toFixed(0)}ms`);
  ok(done, '모든 노트 판정 완료');
  ok(s.accuracy > 80, `N=${N} 숙련봇 정확도 ${s.accuracy.toFixed(1)}`);
  ok(Math.abs(meanErr) < 0.06, `N=${N} 평균 오차 ${(meanErr * 1000).toFixed(0)}ms`);
}
{
  // 어려움 (턴 포함): 가상 플레이어가 실제로 몸을 돌리는 합성 자세 → 턴 감지기 → 판정
  for (const N of [1, 4]) {
    const turnJ = [];
    const ch = compileChart(SONG, { players: N, difficulty: 'hard' });
    const { s } = simulate(N, 0.97, 'hard');
    console.log(`  시뮬 N=${N} 어려움(턴 포함): 정확도 ${s.accuracy.toFixed(1)}% 등급 ${s.grade.name} P/G/G/M ${s.counts.PERFECT}/${s.counts.GREAT}/${s.counts.GOOD}/${s.counts.MISS}`);
    ok(s.accuracy > 75, `N=${N} 어려움 숙련봇 정확도 ${s.accuracy.toFixed(1)}`);
  }
}
{
  const weak = simulate(3, 0.6);
  ok(weak.s.festivalScore < simulate(3, 0.97).s.festivalScore, '최종 점수: 초보봇 < 숙련봇');
  // 인원수와 무관: 같은 실력이면 1명과 4명의 최종 점수 차이가 작아야 함 (상품 기준 공정성)
  { const a = simulate(1, 0.9).s.festivalScore, b = simulate(4, 0.9).s.festivalScore; ok(Math.abs(a - b) < 60000, `최종 점수 인원수 영향 작음: 1명 ${a} / 4명 ${b}`); console.log(`  같은 실력 최종 점수: 1명 ${a.toLocaleString()} · 4명 ${b.toLocaleString()}`); }
  { const v = simulate(2, 0.2); console.log(`  시뮬 N=2 서툰봇: 게이지 ${v.s.gauge.toFixed(0)} → ${v.s.clear ? 'CLEAR' : 'FAILED'} · 점수 ${v.s.festivalScore.toLocaleString()}`); ok(!v.s.clear, '서툰 플레이는 FAILED'); }
  console.log(`  시뮬 N=3 초보봇: 정확도 ${weak.s.accuracy.toFixed(1)}% 게이지 ${weak.s.gauge.toFixed(0)} 등급 ${weak.s.grade.name} MISS ${weak.s.counts.MISS}`);
  ok(weak.s.accuracy < simulate(3, 0.97).s.accuracy, '초보봇 < 숙련봇');
}

// --- 음원과 노트의 박자 맞춤 (음원 파일 곡): 노트 시각 = 음원 파일 시각. 파일 0초를 곡 시간 0초에 재생해야 한다
if (SONG.audio?.url) {
  const { FileMusic } = await import('../js/audio/synth.js');
  // FileMusic.start 가 파일 0초를 startCtx 에 재생하는지 (offsetSec 을 또 당기면 노트가 그만큼 늦게 도착함)
  let started = null;
  const fake = { ctx: { currentTime: 10, createGain: () => ({ connect() {}, gain: {} }), createBufferSource: () => ({ connect() {}, start: (when, at = 0) => { started = { when, at }; } }) }, music: {} };
  new FileMusic(fake, { duration: 200 }, SONG.audio.offsetSec).start(11);
  ok(started && Math.abs(started.when - 11) < 1e-9 && started.at === 0, `음원 파일 0초가 곡 시간 0초에 재생 (${JSON.stringify(started)})`);
  // 노트가 음원 박자 격자(8분음표) 위에 오는지: 노트 시각 - 첫 마디 위치 를 박 길이로 나누면 0.5 의 배수
  const spb = 60 / SONG.tempo[0].bpm, off = SONG.audio.offsetSec || 0;
  for (const diff of ['easy', 'normal', 'hard']) {
    const ch = compileChart(SONG, { players: 2, difficulty: diff });
    const offGrid = ch.events.filter((e) => { const b = (e.t - off) / spb; return Math.abs(b * 2 - Math.round(b * 2)) > 0.01; });
    ok(offGrid.length === 0, `${diff}: 노트가 모두 음원 박자 격자 위 (어긋난 노트 ${offGrid.length}개)`);
    const onBeat = ch.events.filter((e) => { const b = (e.t - off) / spb; return Math.abs(b - Math.round(b)) < 0.01; }).length;
    ok(onBeat / ch.events.length >= 0.9, `${diff}: 정박 노트 비율 ${(onBeat / ch.events.length * 100).toFixed(0)}% ≥ 90%`);
  }
}

console.log(`game tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
