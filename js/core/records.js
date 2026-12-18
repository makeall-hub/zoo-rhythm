// 공연 기록 (상품 증정 확인용): 결과가 나올 때마다 이 컴퓨터(브라우저)에 저장. 영상·사진은 저장하지 않음.
const KEY = 'zoo-rhythm-records-v1';
const DIFF_KO = { easy: '쉬움', normal: '보통', hard: '어려움' };

export function loadRecords() {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (_) { return []; }
}
function save(list) { try { localStorage.setItem(KEY, JSON.stringify(list.slice(-3000))); } catch (_) { /* 저장 불가 환경 */ } }

/** 결과 1건 저장 → 기록 번호 반환 */
export function addRecord(s) {
  const list = loadRecords();
  const no = (list.length ? list[list.length - 1].no : 0) + 1;
  const rec = {
    no, at: new Date().toISOString(), difficulty: s.difficulty, players: s.players,
    score: s.festivalScore, clear: !!s.clear, gauge: Math.round(s.gauge), grade: s.grade.name,
    accuracy: Math.round(s.accuracy * 10) / 10, maxCombo: s.maxCombo,
  };
  list.push(rec); save(list);
  return rec;
}

export function clearRecords() { save([]); }

const localDay = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const timeOf = (iso) => { const d = new Date(iso); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
export function todayRecords() { const today = localDay(new Date().toISOString()); return loadRecords().filter((r) => localDay(r.at) === today); }

/** 오늘 기록 중 해당 기록의 난이도 내 순위 (1부터) */
export function rankToday(rec) {
  const same = todayRecords().filter((r) => r.difficulty === rec.difficulty).sort((a, b) => b.score - a.score);
  return { rank: same.findIndex((r) => r.no === rec.no) + 1, of: same.length };
}

export function recordsCSV() {
  const head = '번호,날짜,시각,난이도,인원,최종점수,결과,축제열기(%),등급,정확도(%),최고콤보';
  const rows = loadRecords().map((r) => [r.no, localDay(r.at), timeOf(r.at), DIFF_KO[r.difficulty] || r.difficulty, r.players, r.score, r.clear ? 'CLEAR' : 'FAILED', r.gauge, r.grade, r.accuracy, r.maxCombo].join(','));
  return '﻿' + [head, ...rows].join('\n'); // 엑셀에서 한글이 깨지지 않도록 BOM
}
export { DIFF_KO };
