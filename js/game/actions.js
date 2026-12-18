// 6가지 기본 입력의 정의와 물리적 조합 가능 여부
import { ACTIONS } from '../config.js';

export const ACTION_INFO = {
  'L-UP':   { side: 'L', limb: 'LA', kind: 'up',   name: '왼손 들기',       short: '왼손 위' },
  'R-UP':   { side: 'R', limb: 'RA', kind: 'up',   name: '오른손 들기',     short: '오른손 위' },
  'L-OUT':  { side: 'L', limb: 'LA', kind: 'out',  name: '왼팔 옆으로 뻗기', short: '왼팔 옆' },
  'R-OUT':  { side: 'R', limb: 'RA', kind: 'out',  name: '오른팔 옆으로 뻗기', short: '오른팔 옆' },
  'L-KNEE': { side: 'L', limb: 'LL', kind: 'knee', name: '왼쪽 무릎 들기',   short: '왼무릎' },
  'R-KNEE': { side: 'R', limb: 'RL', kind: 'knee', name: '오른쪽 무릎 들기', short: '오른무릎' },
  // 어려움 전용: 제자리 한 바퀴 (다른 동작과 함께 나오지 않음)
  'TURN':   { side: 'C', limb: 'BODY', kind: 'turn', name: '제자리 한 바퀴 돌기', short: '턴' },
};

export { ACTIONS };

/** 한 사람이 동시에 할 수 있는 조합인가? (같은 팔 위+옆 불가, 양무릎은 점프라서 기본 불허) */
export function feasibleForOne(set, { allowBothKnees = false } = {}) {
  if (set.includes('TURN')) return set.length === 1; // 턴은 혼자
  const limbs = new Set();
  let knees = 0;
  for (const a of set) {
    const info = ACTION_INFO[a];
    if (!info) return false;
    if (limbs.has(info.limb)) return false;
    limbs.add(info.limb);
    if (info.kind === 'knee') knees++;
  }
  return allowBothKnees || knees <= 1;
}

export const mirrorAction = (a) => (a === 'TURN' ? a : (a[0] === 'L' ? 'R' : 'L') + a.slice(1));

/** 표시 순서 정렬 (왼쪽 → 오른쪽, 팔 → 다리) */
export function sortActions(set) {
  const order = ['L-UP', 'L-OUT', 'L-KNEE', 'TURN', 'R-KNEE', 'R-OUT', 'R-UP'];
  return [...set].sort((a, b) => order.indexOf(a) - order.indexOf(b));
}
