// 채보 컴파일러: 곡 정의(리듬/구간/특별 미션) + 참가 인원 + 난이도 → 플레이어별 노트
// 같은 입력이면 항상 같은 결과(시드 고정). 규칙:
//  - 협동 방식(개인/전체 동시/역할 분담)은 구간별 가중치 × 운영자 비율 설정으로 배분
//  - 한 사람이 물리적으로 불가능한 조합(같은 팔 위+옆, 양무릎) 금지
//  - 같은 동작은 '내렸다가 다시 하기'가 가능한 간격 이상, 무릎 동작은 안전을 위해 간격 확보
//  - 2인 이상: 이웃끼리 서로를 향해 팔을 뻗는 배치 금지 (부딪힘·가림 방지)
//  - 인원이 많을수록 빠른 구간의 개인 노트를 번갈아 배정(콜&리스폰스)해 화면과 동작 부담을 조절
import { CONFIG } from '../config.js';
import { TempoMap } from '../core/tempo.js';
import { feasibleForOne, mirrorAction, sortActions } from './actions.js';
import { mulberry32 } from '../vision/virtualPlayers.js';

export const VOCAB = {
  single: [['L-UP'], ['R-UP'], ['L-OUT'], ['R-OUT'], ['L-KNEE'], ['R-KNEE']],
  arms2: [['L-UP', 'R-UP'], ['L-OUT', 'R-OUT'], ['L-UP', 'R-OUT'], ['L-OUT', 'R-UP']],
  armLeg: [['L-UP', 'R-KNEE'], ['R-UP', 'L-KNEE'], ['L-OUT', 'R-KNEE'], ['R-OUT', 'L-KNEE'], ['L-UP', 'L-KNEE'], ['R-UP', 'R-KNEE']],
  triple: [['L-UP', 'R-UP', 'L-KNEE'], ['L-UP', 'R-UP', 'R-KNEE'], ['L-OUT', 'R-OUT', 'L-KNEE'], ['L-OUT', 'R-OUT', 'R-KNEE']],
};

// 역할 분담 템플릿: 여러 사람이 나눠서 하나의 '완성된 동작'을 만든다
export const ROLE_TEMPLATES = {
  R_ARMS_UP: ['L-UP', 'R-UP'],
  R_SPREAD: ['L-OUT', 'R-OUT'],
  R_FOUR: ['L-UP', 'R-UP', 'L-KNEE', 'R-KNEE'],
  R_MIX: ['L-OUT', 'L-KNEE', 'R-KNEE', 'R-OUT'],
  R_CROSS: ['L-UP', 'R-KNEE', 'L-KNEE', 'R-UP'],
};

const KNEE_GAP = 0.9; // 같은 사람의 무릎 동작 사이 최소 간격(초)

function weightedPick(list, rng) {
  const total = list.reduce((s, [, w]) => s + w, 0);
  let r = rng() * total;
  for (const [k, w] of list) { if ((r -= w) <= 0) return k; }
  return list[list.length - 1][0];
}

function shuffle(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** 이웃끼리 마주 보고 팔을 뻗는지: 왼쪽 사람의 R-OUT + 오른쪽 사람의 L-OUT */
function facingOutConflict(setsBySlot) {
  for (let i = 0; i + 1 < setsBySlot.length; i++) {
    const a = setsBySlot[i], b = setsBySlot[i + 1];
    if (a && b && a.includes('R-OUT') && b.includes('L-OUT')) return true;
  }
  return false;
}

/** 리듬 정의 → 이벤트 시각 목록 */
export function buildTimeline(song) {
  const bpb = song.beatsPerBar;
  const slots = new Map();
  const key = (bar, beat) => `${bar}:${beat}`;
  for (const r of song.rhythm) {
    for (let bar = r.from; bar <= r.to; bar++) {
      const p = r.patterns[(bar - r.from) % r.patterns.length];
      const step = bpb / p.length;
      for (let i = 0; i < p.length; i++) if (p[i] === 'x') slots.set(key(bar, 1 + i * step), { bar, beat: 1 + i * step });
    }
  }
  for (const it of song.intro || []) slots.set(key(it.bar, it.beat), { bar: it.bar, beat: it.beat, mode: 'unison', actions: it.actions, intro: true, label: 'LEARN' });
  for (const sp of song.specials || []) slots.set(key(sp.bar, sp.beat), { ...sp, special: true });
  return [...slots.values()].map((e) => ({ ...e, absBeat: e.bar * bpb + (e.beat - 1) })).sort((a, b) => a.absBeat - b.absBeat);
}

/**
 * @param song 곡 정의
 * @param o { players: 1..4, difficulty: 'easy'|'normal'|'hard', ratio: {solo,unison,role}, seed }
 */
export function compileChart(song, o = {}) {
  const N = Math.max(1, Math.min(4, o.players || 1));
  const diff = CONFIG.difficulty[o.difficulty || 'normal'];
  const ratio = o.ratio || CONFIG.coopRatio;
  // 난이도별로 나오는 동작만 사용 (쉬움: 팔 뻗기 없음)
  const allowed = new Set(diff.actions || ['L-UP', 'R-UP', 'L-OUT', 'R-OUT', 'L-KNEE', 'R-KNEE']);
  const okSet = (set) => set.every((a) => allowed.has(a));
  // 정해진 동작(도입부·특별 미션)에 없는 동작이 있으면 비슷한 동작으로 바꿈 (팔 옆 → 팔 위)
  const adapt = (set) => { const m = [...new Set(set.map((a) => (allowed.has(a) ? a : a.replace('OUT', 'UP'))))].filter((a) => allowed.has(a)); return m.length ? m : null; };
  const rng = mulberry32((o.seed ?? 20261212) + N * 101);
  const tempo = new TempoMap(song.tempo, song.beatsPerBar, song.audio?.offsetSec || 0);
  const timeline = buildTimeline(song);

  const sectionOf = (bar) => song.sections.find((s) => bar >= s.startBar && bar < s.endBar) || song.sections[song.sections.length - 1];
  const VOC = (sec) => ({ ...sec.vocab, ...(diff.vocab?.[sec.id] || {}) }); // 난이도별 어휘 덮어쓰기
  const maxComboFor = (sec, mode) => {
    let m = Math.min(diff.vocab?.[sec.id]?.maxCombo ?? sec.maxCombo, diff.maxCombo);
    if (o.difficulty === 'easy') m = Math.min(m, 2);
    if (mode === 'solo' && sec.id === 'finale' && o.difficulty !== 'hard') m = Math.min(m, 2);
    if (sec.id === 'challenge' && o.difficulty === 'hard') m = 3;
    return Math.max(1, m);
  };

  // 플레이어별 최근 사용 기록
  const hist = Array.from({ length: N }, () => ({ last: {}, lastKnee: -99, lastNote: -99, prevSet: null }));
  // 정해진 동작(특별 미션)이 곧 나오면, 그 직전 노트가 그 동작을 모두 포함하지 않게 (자세를 유지한 채로는 못 맞히므로)
  const fixedAhead = [];
  const canDo = (p, set, t, maxC, fixed = false, ahead = 3.0) => {
    if (set.length > maxC || !feasibleForOne(set)) return false;
    const h = hist[p];
    // 직전 노트의 동작만으로 이루어진 노트 금지 = 다음 노트에는 새로 시작하는 동작이 반드시 하나 이상
    if (!fixed && h.prevSet && set.every((a) => h.prevSet.includes(a))) return false;
    if (!fixed && fixedAhead.some((f) => f.t > t && f.t - t < ahead && f.actions.every((a) => set.includes(a)))) return false;
    for (const a of set) if (h.last[a] !== undefined && t - h.last[a] < diff.repeatGap) return false;
    if (set.some((a) => a.endsWith('KNEE')) && t - h.lastKnee < KNEE_GAP) return false;
    return true;
  };
  const commit = (p, set, t) => {
    const h = hist[p];
    for (const a of set) h.last[a] = t;
    if (set.some((a) => a.endsWith('KNEE'))) h.lastKnee = t;
    h.lastNote = t; h.prevSet = set;
  };

  // 구간별 모드 쿼터: 결정적 '누적 오차' 방식 (비율을 정확히 맞춘다)
  const quota = new Map();
  const pickMode = (sec) => {
    if (N === 1) {
      // 혼자일 때: 역할 분담은 '혼자 여러 역할' 콤보로 변환되므로 비율은 그대로 사용
    }
    let q = quota.get(sec.id);
    if (!q) { q = { solo: 0, unison: 0, role: 0 }; quota.set(sec.id, q); }
    const w = {};
    let tot = 0;
    for (const m of ['solo', 'unison', 'role']) {
      w[m] = (sec.modeWeights[m] || 0) * ((ratio[m] ?? 0) / (CONFIG.coopRatio[m] || 1e-6));
      tot += w[m];
    }
    let best = 'solo', bestV = -Infinity;
    for (const m of ['solo', 'unison', 'role']) {
      q[m] += (w[m] / (tot || 1));
      if (q[m] > bestV) { bestV = q[m]; best = m; }
    }
    q[best] -= 1;
    return best;
  };

  // ---- 보통·어려움: 턴 노트 위치를 먼저 정한다 (구간마다 diff.turns 개, 마디 첫 박, 특별 미션과 떨어진 곳)
  // 턴은 약 1초 걸리는 큰 동작이라 앞 1.5초 · 뒤 0.9초에는 다른 노트를 두지 않는다 (준비 + 회전 + 자세 회복)
  const TURN_BEFORE = 1.5, TURN_AFTER = 0.9;
  const turnTimes = [];
  if (diff.turns && o.turns !== false) {
    const specialT = timeline.filter((x) => x.special).map((x) => tempo.beatToTime(x.absBeat));
    for (const sec of song.sections.filter((x) => ['groove', 'challenge', 'finale'].includes(x.id))) {
      const bars = sec.endBar - sec.startBar;
      for (let k = 1; k <= diff.turns; k++) {
        let bar = sec.startBar + Math.round((bars * k) / (diff.turns + 1));
        for (let tries = 0; tries < 6; tries++, bar++) {
          const tt = tempo.beatToTime(bar * song.beatsPerBar);
          if (specialT.every((x) => Math.abs(x - tt) > 2.5) && bar < sec.endBar - 1) { turnTimes.push(tt); break; }
        }
      }
    }
  }
  const turnSlots = new Set();
  for (const tt of turnTimes) { // 해당 시각과 가장 가까운 리듬 칸을 턴 칸으로
    let best = null;
    for (const x of timeline) { const d = Math.abs(tempo.beatToTime(x.absBeat) - tt); if (!x.special && !x.intro && (!best || d < best.d)) best = { x, d }; }
    if (best) turnSlots.add(best.x);
  }
  const turnTs = [...turnSlots].map((x) => tempo.beatToTime(x.absBeat));

  // ---- 롱노트(팔 자세 유지): 구간마다 정해진 수. 무릎은 넣지 않음(균형·안전)
  // 롱노트 앞 0.9초 ~ 끝난 뒤 0.5초에는 다른 노트를 두지 않는다
  const HOLD_BEFORE = Math.max(0.9, diff.repeatGap + 0.15), HOLD_AFTER = 0.5;
  // 다 같이 하는 롱노트 자세 (구간 순서대로): 만세(V) → 한 팔 위·한 팔 옆 → 반대 → 만세
  const UNISON_POSES = okSet(['L-OUT']) ? [['L-UP', 'R-UP'], ['L-UP', 'R-OUT'], ['L-OUT', 'R-UP'], ['L-UP', 'R-UP']] : [['L-UP', 'R-UP'], ['L-UP'], ['R-UP'], ['L-UP', 'R-UP']];
  const holdSlots = new Map(); // slot → { dur, unison }
  if (diff.holds && o.holds !== false) {
    const avoid = [...timeline.filter((x) => x.special).map((x) => tempo.beatToTime(x.absBeat)), ...turnTs];
    for (const sec of song.sections) {
      const n = sec.id === 'opening' ? 1 : diff.holds.perSection;
      const bars = sec.endBar - sec.startBar;
      for (let k = 0; k < n; k++) {
        // 구간 안에서 턴(1/3, 2/3 지점)과 겹치지 않는 위치: 1/6, 5/6 지점 (OPENING 은 도입부 뒤쪽)
        const bar0 = sec.id === 'opening' ? sec.startBar + Math.round(bars * 0.7) : sec.startBar + Math.round(bars * (n === 1 ? 0.5 : k === 0 ? 0.17 : 0.83));
        for (const off of [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5]) {
          const bar = bar0 + off;
          if (bar <= sec.startBar) continue;
          const tt = tempo.beatToTime(bar * song.beatsPerBar);
          const ok = bar < sec.endBar - 1 && avoid.every((x) => x < tt - HOLD_BEFORE - 1.2 || x > tt + diff.holds.dur + HOLD_AFTER + 1.2);
          if (!ok) continue;
          const slot = timeline.find((x) => !x.special && !x.intro && Math.abs(tempo.beatToTime(x.absBeat) - tt) < 1e-6);
          if (!slot) continue;
          const unison = k === 0 || N === 1;
          const set = unison ? UNISON_POSES[song.sections.indexOf(sec) % UNISON_POSES.length] : null;
          holdSlots.set(slot, { dur: diff.holds.dur, unison, set });
          if (set) fixedAhead.push({ t: tt, actions: set }); // 바로 앞 노트가 이 자세를 미리 포함하지 않도록
          avoid.push(tt);
          break;
        }
      }
    }
  }
  const holdWins = [...holdSlots].map(([x, h]) => { const t0 = tempo.beatToTime(x.absBeat); return [t0 - HOLD_BEFORE, t0 + h.dur + HOLD_AFTER, t0]; });
  const nearHold = (t) => holdWins.some(([a, b, t0]) => t > a && t < b && Math.abs(t - t0) > 1e-6);
  const HOLD_SETS = [['L-UP', 'R-UP'], ['L-UP', 'R-OUT'], ['L-OUT', 'R-UP'], ['L-UP'], ['R-UP'], ['L-OUT'], ['R-OUT'], ['L-OUT', 'R-OUT']];
  const nearTurn = (t) => turnTs.some((tt) => t > tt - TURN_BEFORE && t < tt + TURN_AFTER && Math.abs(t - tt) > 1e-6);

  for (const x of timeline) if (x.special && x.actions && x.mode === 'unison') { const a = okSet(x.actions) ? x.actions : adapt(x.actions); if (a) fixedAhead.push({ t: tempo.beatToTime(x.absBeat), actions: a }); }

  const events = [];
  let prevT = -99;
  let idx = 0;
  let noteId = 0;
  for (const slot0 of timeline) {
    let slot = slot0;
    if (slot.actions && !okSet(slot.actions)) {
      const a = adapt(slot.actions);
      if (!a || (slot.intro && timeline.some((s) => s.intro && s !== slot0 && s.absBeat < slot0.absBeat && s.actions && okSet(s.actions) && sortActions(s.actions).join() === sortActions(a).join()))) continue; // 도입부에서 이미 배운 동작이면 건너뜀
      slot = { ...slot, actions: a };
    }
    const t = tempo.beatToTime(slot.absBeat);
    const gap = t - prevT;
    const sec = sectionOf(slot.bar);
    if (turnSlots.has(slot0)) { // 다 같이 한 바퀴!
      const notes = [];
      for (let p = 0; p < N; p++) { commit(p, ['TURN'], t); notes.push({ id: noteId++, slot: p, actions: ['TURN'], t, win: CONFIG.judge.turnWindowScale }); }
      events.push({ id: events.length, t, bar: slot.bar, beat: slot.beat, absBeat: slot.absBeat, section: sec.id, mode: 'unison', label: 'TURN!', template: null, intro: false, special: false, turn: true, mission: N >= 2, notes });
      for (const n of notes) n.eventId = events.length - 1;
      prevT = t; idx++;
      continue;
    }
    if (holdSlots.has(slot0)) { // 자세 유지 노트
      const H = holdSlots.get(slot0);
      const cands = HOLD_SETS.filter((c) => okSet(c) && !(N >= 2 && c.includes('L-OUT') && c.includes('R-OUT')));
      const sets = new Array(N).fill(null);
      if (H.unison) {
        const AH = 3.0 + H.dur + HOLD_AFTER; // 롱노트 뒤에 바로 오는 특별 미션과도 겹치지 않게
        const c = [H.set, ...cands].find((c) => c && hist.every((_, p) => canDo(p, c, t, 3, false, AH)));
        if (c) sets.fill(c);
      } else {
        const used = new Set();
        for (let p = 0; p < N; p++) {
          const AH = 3.0 + H.dur + HOLD_AFTER;
          const c = shuffle(cands, rng).find((c) => !used.has(c.join('+')) && canDo(p, c, t, 3, false, AH) && !facingOutConflict(Object.assign(sets.slice(), { [p]: c })))
            || cands.find((c) => canDo(p, c, t, 3, false, AH) && !facingOutConflict(Object.assign(sets.slice(), { [p]: c })));
          if (c) { sets[p] = c; used.add(c.join('+')); }
        }
      }
      const notes = [];
      sets.forEach((set, p) => { if (!set) return; commit(p, set, t); notes.push({ id: noteId++, slot: p, actions: sortActions(set), t, hold: H.dur, endT: t + H.dur }); });
      if (notes.length) {
        const mode = H.unison && N >= 2 ? 'unison' : 'solo';
        events.push({ id: events.length, t, bar: slot.bar, beat: slot.beat, absBeat: slot.absBeat, section: sec.id, mode, label: H.unison ? (N >= 2 ? '다 같이 포즈 유지!' : '포즈 유지!') : '포즈 유지!', template: null, intro: false, special: false, hold: H.dur, mission: mode === 'unison', notes });
        for (const n of notes) n.eventId = events.length - 1;
        prevT = t; idx++;
        continue;
      }
    }
    if (nearHold(t) && !slot.special) continue;
    if (nearTurn(t) && !slot.special) continue;
    // 쉬운 난이도: 빽빽한 노트 솎아내기 (특별 미션/도입부는 유지)
    if (!slot.special && !slot.intro && gap < diff.minGap) continue;
    let mode = slot.mode || pickMode(sec);
    const label = slot.label || null;
    let sets = new Array(N).fill(null);
    let template = null;

    const fixOut = (set) => (N >= 2 && set.includes('L-OUT') && set.includes('R-OUT')) ? set.map((a) => a.replace('OUT', 'UP')) : set;

    if (mode === 'unison') {
      const maxC = slot.special ? 3 : maxComboFor(sec, 'unison');
      let cands;
      if (slot.actions) cands = [fixOut(slot.actions)];
      else {
        const vk = weightedPick(VOC(sec).unison, rng);
        const mid = diff.comboFirst ? [...shuffle(VOCAB.armLeg, rng), ...shuffle(VOCAB.arms2, rng)] : [];
        cands = [...shuffle(VOCAB[vk], rng), ...mid, ...shuffle(VOCAB.single, rng)].filter(okSet);
      }
      let chosen = null;
      for (const c of cands) {
        if (N >= 2 && c.includes('L-OUT') && c.includes('R-OUT')) continue;
        if (c.length > maxC && !slot.special) continue;
        if (hist.every((_, p) => canDo(p, c, t, slot.special ? 3 : maxC, !!slot.actions))) { chosen = c; break; }
      }
      if (!chosen && slot.actions) chosen = cands[0].filter((a) => hist.every((_, p) => canDo(p, [a], t, 3, true))).slice(0, maxC);
      if (chosen && chosen.length) sets = sets.map(() => chosen);
      else mode = 'solo';
    }

    if (mode === 'role') {
      const maxC = maxComboFor(sec, 'role');
      const names = (slot.template ? [slot.template] : shuffle(sec.vocab.role.map(([k]) => k), rng)).filter((nm) => okSet(ROLE_TEMPLATES[nm]));
      let done = false;
      for (const name of names) {
        const parts = ROLE_TEMPLATES[name];
        const asg = distributeRoles(parts, N, Math.max(2, maxC), (p, set) => canDo(p, set, t, Math.max(2, maxC)));
        if (asg && !facingOutConflict(asg)) { sets = asg; template = name; done = true; break; }
      }
      if (!done) mode = 'solo';
    }

    if (mode === 'solo') {
      const maxC = maxComboFor(sec, 'solo');
      // 인원이 많고 간격이 짧으면 번갈아 배정
      const active = [];
      for (let p = 0; p < N; p++) {
        if (N >= 3 && gap < 0.65 && (p + idx) % 2 === 1) continue;
        if (t - hist[p].lastNote < diff.minGap) continue;
        active.push(p);
      }
      const used = new Set();
      for (const p of active) {
        const vk = weightedPick(VOC(sec).solo, rng);
        let cands = shuffle(VOCAB[vk], rng);
        // 빠른 연속 구간: 직전 동작의 좌우 반전을 우선 (좌우 연속 입력)
        const h = hist[p];
        if (h.prevSet && t - h.lastNote < 0.8) cands.unshift(h.prevSet.map(mirrorAction));
        const mid = diff.comboFirst ? [...shuffle(VOCAB.armLeg, rng), ...shuffle(VOCAB.arms2, rng)] : [];
        cands = [...cands, ...mid, ...shuffle(VOCAB.single, rng)].filter(okSet);
        let chosen = null;
        for (const pass of [0, 1]) {
          for (const c of cands) {
            const k = sortActions(c).join('+');
            if (pass === 0 && used.has(k)) continue; // 개인별로 서로 다른 노트
            const trial = sets.slice(); trial[p] = c;
            if (facingOutConflict(trial)) continue;
            if (canDo(p, c, t, maxC)) { chosen = c; break; }
          }
          if (chosen) break;
        }
        if (chosen) { sets[p] = chosen; used.add(sortActions(chosen).join('+')); }
      }
    }

    const notes = [];
    sets.forEach((set, p) => {
      if (!set || !set.length) return;
      commit(p, set, t);
      notes.push({ id: noteId++, slot: p, actions: sortActions(set), t });
    });
    if (!notes.length) continue;
    events.push({
      id: events.length, t, bar: slot.bar, beat: slot.beat, absBeat: slot.absBeat,
      section: sec.id, mode, label, template, intro: !!slot.intro, special: !!slot.special,
      // 미션 판정 대상: 전체 동시/역할 분담 (도입부 학습 노트는 제외)
      mission: (mode === 'unison' || mode === 'role') && !slot.intro,
      notes,
    });
    for (const n of notes) n.eventId = events.length - 1;
    prevT = t;
    idx++;
  }

  const sections = song.sections.map((s) => ({ ...s, t0: tempo.barToTime(s.startBar), t1: tempo.barToTime(s.endBar) }));
  return {
    players: N, difficulty: o.difficulty || 'normal', tempo, events, sections,
    holdCount: events.reduce((a, e) => a + e.notes.filter((n) => n.hold).length, 0),
    duration: tempo.barToTime(song.endBar),
    notesBySlot: Array.from({ length: N }, (_, p) => events.flatMap((e) => e.notes.filter((n) => n.slot === p))),
    stats: modeStats(events),
  };
}

/** 역할 템플릿을 N명에게 나눠준다 (각자 물리적으로 가능한 조합만) */
export function distributeRoles(parts, N, maxPer, canDo = () => true) {
  const k = parts.length;
  if (N >= k) {
    // 인원이 더 많으면 이웃끼리 같은 역할 (왼쪽 사람들은 왼쪽 동작부터)
    const sets = [];
    for (let p = 0; p < N; p++) sets.push([parts[Math.floor((p * k) / N)]]);
    return sets.every((s, p) => canDo(p, s)) ? sets : null;
  }
  // 인원이 적으면: 부분집합으로 묶기 (완전 탐색, 최대 4^4)
  let best = null, bestCost = Infinity;
  const asg = new Array(k).fill(0);
  const rec = (i) => {
    if (i === k) {
      const groups = Array.from({ length: N }, () => []);
      asg.forEach((p, j) => groups[p].push(parts[j]));
      if (groups.some((g) => !g.length || g.length > maxPer || !feasibleForOne(g))) return;
      if (!groups.every((g, p) => canDo(p, g))) return;
      // 균형 + 순서 유지(왼쪽 부위 → 왼쪽 사람) 선호
      const sizes = groups.map((g) => g.length);
      let cost = (Math.max(...sizes) - Math.min(...sizes)) * 10;
      for (let j = 1; j < k; j++) if (asg[j] < asg[j - 1]) cost += 1;
      if (cost < bestCost) { bestCost = cost; best = groups; }
      return;
    }
    for (let p = 0; p < N; p++) { asg[i] = p; rec(i + 1); }
  };
  rec(0);
  if (best) return best;
  if (N === 1) {
    // 혼자: 가능한 가장 큰 부분집합을 혼자 수행
    for (let size = Math.min(maxPer, k); size >= 1; size--) {
      const combos = subsets(parts, size);
      for (const c of combos) if (feasibleForOne(c) && canDo(0, c)) return [c];
    }
  }
  return null;
}

function subsets(arr, size) {
  const out = [];
  const rec = (start, cur) => {
    if (cur.length === size) { out.push(cur.slice()); return; }
    for (let i = start; i < arr.length; i++) { cur.push(arr[i]); rec(i + 1, cur); cur.pop(); }
  };
  rec(0, []);
  return out;
}

function modeStats(events) {
  const c = { solo: 0, unison: 0, role: 0 };
  for (const e of events) if (!e.intro) c[e.mode]++;
  const tot = c.solo + c.unison + c.role || 1;
  return { counts: c, ratio: { solo: c.solo / tot, unison: c.unison / tot, role: c.role / tot }, events: events.length, notes: events.reduce((s, e) => s + e.notes.length, 0) };
}
