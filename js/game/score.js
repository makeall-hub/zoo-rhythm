// 팀 점수 · 팀 콤보 · 축제 게이지 · 통계
// 개인 정확도도 기록하지만, 화면에는 팀 성취 위주로 보여준다.
// 최종 점수(festivalScore, 0 ~ 1,000,000): 상품 기준으로 쓰도록 인원수·노트 수와 무관하게 만든 점수
//   노트 판정 80만 (PERFECT 100% · GREAT 85% · GOOD 60%) + 롱노트 유지 10만 + 협동 미션 5만 + 최고 콤보 5만
//   같은 실력이면 1명이든 4명이든 비슷한 점수가 나온다. 난이도마다 노트가 달라서 상품 기준은 난이도별로 따로 정하는 것을 권장.
import { CONFIG } from '../config.js';

export class ScoreKeeper {
  constructor(chart, hooks = {}) {
    this.chart = chart;
    this.N = chart.players;
    this.hooks = hooks; // onCombo(milestone), onMission(event, success), onGauge
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.gauge = CONFIG.gauge.start;
    this.counts = { PERFECT: 0, GREAT: 0, GOOD: 0, MISS: 0, AWAY: 0 };
    this.perPlayer = Array.from({ length: this.N }, () => ({ score: 0, hits: 0, total: 0, PERFECT: 0, GREAT: 0, GOOD: 0, MISS: 0 }));
    this.missions = { success: 0, total: 0 };
    this.holds = { ok: 0, fail: 0 };
    this.totalNotes = chart.events.reduce((a, e) => a + e.notes.length, 0);
    this.totalHolds = chart.holdCount || 0;
    this.totalMissions = chart.events.filter((e) => e.mission).length;
    this.totalEvents = chart.events.filter((e) => !e.intro).length;
    this.notePts = 0; // 판정 점수 합 (PERFECT=1)
    this.eventState = new Map(chart.events.map((e) => [e.id, { left: e.notes.length, hits: 0, judged: 0, results: [] }]));
    this.milestones = new Set();
  }

  _gaugeUp(w) { this.gauge = Math.min(100, this.gauge + (100 - this.gauge) * CONFIG.gauge.rate * w); }
  _gaugeDown(w) { this.gauge = Math.max(0, this.gauge - this.gauge * CONFIG.gauge.rate * w); }

  /** Judge 에서 호출 */
  record(note, j) {
    const C = CONFIG;
    const P = this.perPlayer[note.slot];
    this.counts[j]++;
    if (j !== 'AWAY') {
      const pts = C.score.points[j];
      this.score += pts;
      this.notePts += { PERFECT: 1, GREAT: 0.85, GOOD: 0.6, MISS: 0 }[j];
      P.score += pts; P.total++; P[j]++;
      if (j !== 'MISS') P.hits++;
      if (j === 'MISS') this._gaugeDown(C.gauge.missWeight / this.N);
      else this._gaugeUp(C.gauge.weight[j] / this.N);
    }
    const es = this.eventState.get(note.eventId);
    if (!es) return;
    es.left--;
    if (j !== 'AWAY') es.judged++;
    if (j !== 'MISS' && j !== 'AWAY') es.hits++;
    es.results.push({ slot: note.slot, j });
    if (es.left === 0) this._eventDone(this.chart.events[note.eventId], es);
  }

  _eventDone(ev, es) {
    const C = CONFIG;
    if (es.judged === 0) return; // 전원 보류
    const ratio = es.hits / es.judged;
    if (ratio >= C.score.comboSuccessRatio) {
      this.combo++;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      for (const m of [10, 20, 30, 40, 50, 60, 70, 80, 90, 100]) {
        if (this.combo === m) {
          if (m % 10 === 0) this._gaugeUp(C.gauge.combo10Weight);
          if (m % 30 === 0) this.score += C.score.combo30Bonus;
          this.hooks.onCombo?.(m);
        }
      }
    } else this.combo = 0;

    if (ev.mission) {
      this.missions.total++;
      const success = es.hits === es.judged && es.judged === ev.notes.length;
      if (success) {
        this.missions.success++;
        this.score += C.score.missionBonusPerPlayer * ev.notes.length;
        this._gaugeUp(C.gauge.missionWeight);
      }
      this.hooks.onMission?.(ev, success);
    }
  }

  /** 롱노트 유지 결과 (Judge.onHold) */
  holdResult(note, ok) {
    const P = this.perPlayer[note.slot];
    // 같은 롱노트 이벤트의 결과를 모아, 다 나오면 콤보 판정 (MISS 와 같은 규칙: 절반 이상 놓치면 팀 콤보 끊김)
    const ev = this.chart.events[note.eventId];
    let hs = this.holdEvents?.get(note.eventId);
    if (!this.holdEvents) this.holdEvents = new Map();
    if (!hs) { hs = { left: ev ? ev.notes.length : 1, ok: 0, judged: 0 }; this.holdEvents.set(note.eventId, hs); }
    hs.left--;
    if (ok !== null) { hs.judged++; if (ok) hs.ok++; }
    if (hs.left === 0 && hs.judged > 0 && CONFIG.score.holdBreaksCombo && hs.ok / hs.judged < CONFIG.score.comboSuccessRatio) this.combo = 0;
    if (ok === null) return;
    if (ok) {
      this.holds.ok++; P.holdOk = (P.holdOk || 0) + 1;
      this.score += CONFIG.score.holdBonus; P.score += CONFIG.score.holdBonus;
      this._gaugeUp(CONFIG.gauge.weight.PERFECT / this.N);
    } else this.holds.fail++;
  }

  /** 상품용 최종 점수 (진행 중에는 지금까지 얻은 만큼 올라간다) */
  get festivalScore() {
    const notes = this.totalNotes ? this.notePts / this.totalNotes : 0;
    const holds = this.totalHolds ? this.holds.ok / this.totalHolds : notes;
    const miss = this.totalMissions ? this.missions.success / this.totalMissions : notes;
    const combo = this.totalEvents ? Math.min(1, this.maxCombo / this.totalEvents) : 0;
    return Math.round(800000 * notes + 100000 * holds + 50000 * miss + 50000 * combo);
  }

  /** 클리어: 곡이 끝났을 때 축제 게이지가 난이도별 기준 이상 */
  isClear() { return this.gauge >= (CONFIG.clear[this.chart.difficulty] ?? 50); }

  get accuracy() {
    const total = this.counts.PERFECT + this.counts.GREAT + this.counts.GOOD + this.counts.MISS;
    if (!total) return 0;
    const pts = this.counts.PERFECT * 100 + this.counts.GREAT * 80 + this.counts.GOOD * 50;
    return pts / total;
  }

  grade() {
    return CONFIG.grades.find((g) => this.gauge >= g.min) || CONFIG.grades[CONFIG.grades.length - 1];
  }

  summary() {
    return {
      score: this.score, gauge: this.gauge, grade: this.grade(), accuracy: this.accuracy,
      festivalScore: this.festivalScore, clear: this.isClear(), clearLine: CONFIG.clear[this.chart.difficulty] ?? 50,
      difficulty: this.chart.difficulty, holds: { ...this.holds, total: this.totalHolds },
      maxCombo: this.maxCombo, counts: { ...this.counts }, missions: { ...this.missions },
      perPlayer: this.perPlayer.map((p) => ({ ...p, accuracy: p.total ? (p.PERFECT * 100 + p.GREAT * 80 + p.GOOD * 50) / p.total : 0 })),
      players: this.N,
    };
  }
}
