// 동작 아이콘 · 자세 그림 · 스켈레톤
// 화면은 거울처럼(미러) 보이므로 '왼손' 아이콘은 화면 왼쪽을 가리킨다.
import { CONFIG } from '../config.js';
import { ACTION_INFO } from '../game/actions.js';
import { rrect } from './draw.js';

const SIDE = CONFIG.sideColors;

/**
 * 동작 아이콘 — 단순·직관형
 *  · 색 = 몸의 쪽 (왼쪽 파랑 / 오른쪽 분홍), 화면은 거울처럼 보이므로 왼쪽 동작은 화면 왼쪽을 향함
 *  · 모양 = 신체 부위 (팔 = 둥근 사각형, 무릎 = 원)
 *  · 기호 = 동작 (↑ 들기, ←/→ 옆으로 뻗기, ㄱ자 다리 = 무릎 들기)
 */
export function actionIcon(ctx, action, x, y, r, { lit = true, alpha = 1 } = {}) {
  const info = ACTION_INFO[action];
  const col = SIDE[info.side];
  const dir = info.side === 'L' ? -1 : 1; // 화면 기준 바깥 방향
  ctx.save();
  ctx.globalAlpha *= alpha;
  // 타일
  ctx.beginPath();
  if (info.kind === 'knee') ctx.arc(x, y, r, 0, Math.PI * 2);
  else if (info.kind === 'turn') { for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2 - Math.PI / 2, rr = k % 2 ? r * 0.9 : r * 1.12; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } ctx.closePath(); }
  else rrect(ctx, x - r, y - r, r * 2, r * 2, r * 0.34);
  ctx.fillStyle = lit ? col : 'rgba(30,14,64,0.9)';
  ctx.fill();
  ctx.lineWidth = Math.max(2, r * 0.12);
  ctx.strokeStyle = lit ? '#ffffff' : col;
  ctx.stroke();
  // 기호
  const fg = lit ? '#160733' : col;
  ctx.strokeStyle = fg; ctx.fillStyle = fg;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.lineWidth = r * 0.28;
  ctx.beginPath();
  if (info.kind === 'turn') {
    // 한 바퀴 도는 화살표 (시계 방향, 끝에 화살촉)
    ctx.lineWidth = r * 0.22;
    ctx.beginPath(); ctx.arc(x, y, r * 0.5, -Math.PI * 0.35, Math.PI * 1.45); ctx.stroke();
    const a = Math.PI * 1.45, hx = x + Math.cos(a) * r * 0.5, hy = y + Math.sin(a) * r * 0.5;
    ctx.beginPath(); ctx.moveTo(hx + r * 0.32, hy - r * 0.04); ctx.lineTo(hx - r * 0.08, hy - r * 0.34); ctx.lineTo(hx - r * 0.12, hy + r * 0.2); ctx.closePath(); ctx.fill();
  } else if (info.kind === 'up') {
    ctx.moveTo(x, y + r * 0.52); ctx.lineTo(x, y - r * 0.05); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y - r * 0.66); ctx.lineTo(x - r * 0.46, y - r * 0.08); ctx.lineTo(x + r * 0.46, y - r * 0.08); ctx.closePath(); ctx.fill();
  } else if (info.kind === 'out') {
    ctx.moveTo(x - dir * r * 0.52, y); ctx.lineTo(x + dir * r * 0.05, y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + dir * r * 0.66, y); ctx.lineTo(x + dir * r * 0.08, y - r * 0.46); ctx.lineTo(x + dir * r * 0.08, y + r * 0.46); ctx.closePath(); ctx.fill();
  } else {
    // 무릎 들기: 굵은 한 획 '들어 올린 다리' (허벅지는 바깥쪽으로 수평, 정강이는 아래로)
    ctx.lineWidth = r * 0.3;
    const kx = x + dir * r * 0.22;
    ctx.moveTo(x - dir * r * 0.46, y - r * 0.22);   // 엉덩이
    ctx.lineTo(kx, y - r * 0.22);                    // 무릎
    ctx.lineTo(kx, y + r * 0.42);                    // 발목
    ctx.lineTo(kx + dir * r * 0.26, y + r * 0.42);   // 발끝
    ctx.stroke();
  }
  ctx.restore();
}

/** 자세 그림 (스틱 피겨). actions 에 해당하는 팔다리를 강조 */
export function posePicto(ctx, actions, x, y, h, { color = '#fff', hi = null, alpha = 1, lineW } = {}) {
  const set = new Set(actions);
  const T = h * 0.3;
  if (set.has('TURN')) {
    ctx.save(); ctx.globalAlpha *= alpha; ctx.strokeStyle = hi || SIDE.C; ctx.fillStyle = hi || SIDE.C; ctx.lineWidth = Math.max(3, h * 0.05); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.ellipse(x, y - T * 0.5, T * 0.95, T * 0.32, 0, 0.15, Math.PI * 1.85); ctx.stroke();
    const ax = x + Math.cos(Math.PI * 1.85) * T * 0.95, ay = y - T * 0.5 + Math.sin(Math.PI * 1.85) * T * 0.32;
    ctx.beginPath(); ctx.moveTo(ax + T * 0.22, ay + T * 0.02); ctx.lineTo(ax - T * 0.05, ay - T * 0.16); ctx.lineTo(ax - T * 0.02, ay + T * 0.18); ctx.closePath(); ctx.fill(); ctx.restore();
  }
  const lw = lineW ?? Math.max(3, h * 0.055);
  ctx.save(); ctx.globalAlpha *= alpha;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const P = (X, Y) => [x + X * T, y - Y * T]; // 화면 좌표 (X: 화면 오른쪽 +)
  const hip = P(0, 0), neck = P(0, 1);
  // 화면 왼쪽 = 사람의 왼쪽 (거울)
  const limb = (pts, side, on) => {
    ctx.strokeStyle = on ? (hi || SIDE[side]) : color;
    ctx.lineWidth = on ? lw * 1.35 : lw;
    ctx.beginPath(); ctx.moveTo(...pts[0]); for (const p of pts.slice(1)) ctx.lineTo(...p); ctx.stroke();
  };
  for (const side of ['L', 'R']) {
    const s = side === 'L' ? -1 : 1;
    const sh = P(s * 0.38, 0.98);
    let arm;
    if (set.has(`${side}-UP`)) arm = [sh, P(s * 0.5, 1.5), P(s * 0.58, 2.0)];
    else if (set.has(`${side}-OUT`)) arm = [sh, P(s * 0.92, 1.02), P(s * 1.42, 1.05)];
    else arm = [sh, P(s * 0.48, 0.48), P(s * 0.52, 0.02)];
    limb(arm, side, set.has(`${side}-UP`) || set.has(`${side}-OUT`));
    const hp = P(s * 0.18, 0);
    const leg = set.has(`${side}-KNEE`) ? [hp, P(s * 0.3, -0.12), P(s * 0.34, -0.9)] : [hp, P(s * 0.22, -0.9), P(s * 0.24, -1.8)];
    if (set.has(`${side}-KNEE`)) { leg[1] = P(s * 0.25, -0.05); leg[1][1] = hip[1] - T * 0.05; leg[1][0] = hip[0] + s * T * 0.7; leg[2] = [leg[1][0], leg[1][1] + T * 0.8]; }
    limb(leg, side, set.has(`${side}-KNEE`));
  }
  ctx.strokeStyle = color; ctx.lineWidth = lw;
  ctx.beginPath(); ctx.moveTo(...hip); ctx.lineTo(...neck); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(...P(-0.38, 0.98)); ctx.lineTo(...P(0.38, 0.98)); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(...P(-0.18, 0)); ctx.lineTo(...P(0.18, 0)); ctx.stroke();
  ctx.fillStyle = color;
  const head = P(0, 1.33);
  ctx.beginPath(); ctx.arc(head[0], head[1], T * 0.24, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];

/** 랜드마크 스켈레톤 (미러 표시). rect = 영상 전체가 매핑될 화면 영역 */
export function drawSkeleton(ctx, lm, rect, { color = '#3ee8ff', active = [], lw = 6, alpha = 1, head = true } = {}) {
  if (!lm) return;
  const act = new Set(active);
  const M = (p) => [rect.x + (1 - p.x) * rect.w, rect.y + p.y * rect.h];
  const vis = (p) => p && (p.visibility === undefined || p.visibility > 0.35);
  ctx.save(); ctx.globalAlpha *= alpha;
  ctx.lineCap = 'round';
  const limbAct = (a, b) => {
    if ([13, 15].includes(b) || (a === 11 && b === 13)) return act.has('L-UP') || act.has('L-OUT') ? 'L' : null;
    if ([14, 16].includes(b) || (a === 12 && b === 14)) return act.has('R-UP') || act.has('R-OUT') ? 'R' : null;
    if ([25, 27].includes(b)) return act.has('L-KNEE') ? 'L' : null;
    if ([26, 28].includes(b)) return act.has('R-KNEE') ? 'R' : null;
    return null;
  };
  // 인식된 동작의 팔·다리: 그 플레이어 색 그대로 두껍게 + 흰 심 (예전엔 왼쪽=하늘색·오른쪽=분홍이라
  // 2인 플레이에서 P2 의 왼팔이 P1 색으로 보여 '두 사람이 섞여 인식된 것'처럼 보였음)
  for (const [a, b] of BONES) {
    const pa = lm[a], pb = lm[b];
    if (!vis(pa) || !vis(pb)) continue;
    const s = limbAct(a, b);
    ctx.strokeStyle = color;
    ctx.lineWidth = s ? lw * 1.8 : lw;
    ctx.beginPath(); ctx.moveTo(...M(pa)); ctx.lineTo(...M(pb)); ctx.stroke();
    if (s) {
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = lw * 0.6;
      ctx.beginPath(); ctx.moveTo(...M(pa)); ctx.lineTo(...M(pb)); ctx.stroke();
    }
  }
  if (head && vis(lm[0])) {
    const [hx, hy] = M(lm[0]);
    const sw = Math.hypot((lm[11].x - lm[12].x) * rect.w, (lm[11].y - lm[12].y) * rect.h);
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(hx, hy, Math.max(6, sw * 0.28), 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

/** 스켈레톤을 특정 상자 안에 맞춰서 (사람 중심·크기 정규화) 그리기 */
export function drawSkeletonFit(ctx, lm, box, opts = {}) {
  if (!lm) return;
  const ids = [0, 11, 12, 15, 16, 23, 24, 27, 28];
  let minY = Infinity, maxY = -Infinity, cx = 0, n = 0;
  for (const i of ids) { const p = lm[i]; if (!p) continue; minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
  for (const i of [11, 12, 23, 24]) { if (lm[i]) { cx += lm[i].x; n++; } }
  cx /= n || 1;
  const hNorm = Math.max(0.2, maxY - minY);
  const scale = (box.h * 0.92) / hNorm;
  const aspect = opts.aspect || 16 / 9;
  const rect = { w: scale * aspect, h: scale };
  rect.x = box.x + box.w / 2 - (1 - cx) * rect.w;
  rect.y = box.y + box.h * 0.04 - minY * rect.h;
  drawSkeleton(ctx, lm, rect, opts);
}
