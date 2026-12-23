// 판정 엔진: 동작 인식과 완전히 분리되어 '입력 이벤트(곡 시간 타임스탬프)'만 받는다.
// 노트 = (플레이어, 필요한 입력 집합, 목표 시각)
// 완성 시각 = 필요한 입력이 모두 활성화된 순간 (그중 하나 이상은 판정 창 안에서 새로 시작된 입력이어야 함)
// 오차 = 완성 시각 - 목표 시각 → PERFECT / GREAT / GOOD / MISS
// 롱노트(hold): 시작은 위와 같이 판정하고, 이어서 hold 초 동안 자세를 유지하면 '유지 성공' (onHold)
//   인식이 잠깐 끊겨도 holdGraceSec 까지는 봐준다. 끝날 때 정확히 내릴 필요는 없다.
// '너무 빨라요': 판정 창보다 일찍 자세를 잡고 기다려서 MISS 가 된 경우 info.early = true
import { CONFIG } from '../config.js';

export const JUDGMENTS = ['PERFECT', 'GREAT', 'GOOD', 'MISS'];

export class Judge {
  /**
   * @param notesBySlot 컴파일된 플레이어별 노트 배열
   * @param o { windowScale, onJudge(note, judgment, errSec), isAway(slot)->bool }
   */
  constructor(notesBySlot, o = {}) {
    const s = o.windowScale ?? 1;
    this.w = {
      perfect: (CONFIG.judge.perfect * s) / 1000,
      great: (CONFIG.judge.great * s) / 1000,
      good: (CONFIG.judge.good * s) / 1000,
    };
    // MISS 확정 전 기다림: 인식 결과가 늦게 도착해도(동작한 순간의 시각으로) 성공 처리할 수 있게
    this.margin = (o.lateMs ?? CONFIG.judge.lateProcessingMarginMs) / 1000;
    this.onJudge = o.onJudge || (() => {});
    this.onHold = o.onHold || (() => {});
    this.grace = CONFIG.score.holdGraceSec ?? 0.35;
    this.isAway = o.isAway || (() => false);
    this.slots = notesBySlot.map((notes) => ({
      pending: notes.map((n) => ({ ...n, judged: false })),
      cursor: 0,
      act: {}, // action -> { active, onset, consumed }
      holds: [], // 유지 중인 롱노트
    }));
  }

  classify(err, k = 1) {
    const a = Math.abs(err);
    if (a <= this.w.perfect * k) return 'PERFECT';
    if (a <= this.w.great * k) return 'GREAT';
    if (a <= this.w.good * k) return 'GOOD';
    return 'MISS';
  }
  /** 노트별 판정 창 배율 (턴 노트는 넓게) */
  _k(n) { return n.win || 1; }

  /** 입력 이벤트 (t = 곡 시간, 지연 보정 완료값) */
  input(slot, action, type, t) {
    const S = this.slots[slot];
    if (!S) return;
    const st = S.act[action] || (S.act[action] = { active: false, onset: -1e9, consumed: true });
    if (type === 'off') { st.active = false; return; }
    if (st.active) return;
    st.active = true; st.onset = t; st.consumed = false;
    this._tryHit(slot, t);
  }

  _tryHit(slot, tNow) {
    const S = this.slots[slot];
    const WMAX = this.w.good * Math.max(1, CONFIG.judge.turnWindowScale || 1);
    let best = null;
    for (let i = S.cursor; i < S.pending.length; i++) {
      const n = S.pending[i];
      if (n.judged) continue;
      const W = this.w.good * this._k(n);
      if (n.t - WMAX > tNow) break;
      if (n.t - W > tNow) continue;
      if (n.t + W < tNow - 1e-9) continue; // 이미 창 밖 (update 에서 MISS 처리)
      // 모든 필요 입력이 활성 + 하나 이상은 창 안의 새 입력
      let complete = -1e9, fresh = false, okAll = true;
      for (const a of n.actions) {
        const st = S.act[a];
        if (!st || !st.active) { okAll = false; break; }
        complete = Math.max(complete, st.onset);
        if (!st.consumed && st.onset >= n.t - W) fresh = true;
      }
      if (!okAll || !fresh) continue;
      const err = complete - n.t;
      if (Math.abs(err) > W) continue;
      if (!best || Math.abs(err) < Math.abs(best.err)) best = { n, err, W };
    }
    if (!best) return;
    const { n, err, W } = best;
    n.judged = true;
    for (const a of n.actions) { const st = S.act[a]; if (st.onset >= n.t - W) st.consumed = true; }
    this.onJudge(n, this.classify(err, this._k(n)), err);
    if (n.hold) { n.holdState = { start: tNow, dropAt: null, held: 0, last: tNow }; S.holds.push(n); }
    this._advance(S);
  }

  _advance(S) { while (S.cursor < S.pending.length && S.pending[S.cursor].judged) S.cursor++; }

  /** 매 프레임: 창이 지난 노트를 MISS (또는 인식 불가 플레이어는 '보류') */
  update(songT) {
    this.slots.forEach((S, slot) => {
      for (let i = S.cursor; i < S.pending.length; i++) {
        const n = S.pending[i];
        if (n.judged) continue;
        if (n.t + this.w.good * this._k(n) + this.margin > songT) break;
        n.judged = true;
        const away = this.isAway(slot);
        // 판정 창보다 일찍 자세를 잡은 채 기다렸는지 (모든 필요 동작이 창 시작 전부터 켜져 있음)
        const early = !away && n.actions.every((a) => S.act[a]?.active && S.act[a].onset < n.t - this.w.good * this._k(n));
        this.onJudge(n, away ? 'AWAY' : 'MISS', null, { early });
        if (n.hold) this.onHold(n, away ? null : false, 0); // null = 인식 불가(보류)로 제외
      }
      this._advance(S);
      // 롱노트 유지 검사
      for (const n of S.holds) {
        const h = n.holdState;
        const end = n.t + n.hold;
        const allOn = n.actions.every((a) => S.act[a]?.active);
        const now = Math.min(songT, end);
        if (allOn) { if (h.dropAt === null) h.held += Math.max(0, now - h.last); h.dropAt = null; }
        else if (h.dropAt === null) h.dropAt = songT;
        h.last = now;
        const frac = Math.min(1, h.held / Math.max(0.01, end - Math.max(n.t, h.start)));
        n.holdFrac = frac;
        if (h.dropAt !== null && songT - h.dropAt > this.grace) { h.done = true; this.onHold(n, false, frac); }
        else if (songT >= end) { h.done = true; this.onHold(n, true, 1); }
      }
      S.holds = S.holds.filter((n) => !n.holdState.done);
    });
  }

  /** 다음에 올 노트 (렌더링/미리보기용) */
  nextNote(slot, songT) {
    const S = this.slots[slot];
    if (!S) return null;
    for (let i = S.cursor; i < S.pending.length; i++) if (!S.pending[i].judged && S.pending[i].t > songT - this.w.good) return S.pending[i];
    return null;
  }

  isDone() { return this.slots.every((S) => S.cursor >= S.pending.length && !S.holds.length); }
}
