// 플레이어 영역(레인): '앞에서 다가오는' 원근 트랙 + 노트 아이콘
//  - 노트는 먼 곳(지평선)에서 작게 나타나 음악에 맞춰 점점 커지며 다가오고, 판정선에 닿는 순간 동작한다.
//  - 각 레인은 왼쪽(파랑)/오른쪽(분홍) 두 줄: 왼쪽 동작은 왼쪽 줄, 오른쪽 동작은 오른쪽 줄로 온다.
//  - 팔 아이콘은 바깥쪽, 무릎 아이콘은 안쪽. 동시에 해야 하는 아이콘은 막대로 이어진다.
import { CONFIG } from '../config.js';
import { ACTION_INFO } from '../game/actions.js';
import { actionIcon, posePicto, drawSkeletonFit } from './icons.js';
import { rrect, text, hexA, FONT, frostPanel, cachedRegion } from './draw.js';
import { drawCritter, CAST, MASCOTS, poseFromActions } from './rig.js';
import { drawHD, hdReady } from './hd/cast.js';
import { PLAYER_SPRITES } from './playerSprites.js';

// 플레이어 캐릭터 그림들 (수달·병아리·곰·펭귄, 브라우저에 한 번만 불러 둠). 게임마다 플레이어별로 무작위 (play.js)
const avatarImgs = typeof Image !== 'undefined' ? PLAYER_SPRITES.map((s) => Object.assign(new Image(), { src: s.png })) : [];
export const AVATAR_COUNT = PLAYER_SPRITES.length;

/**
 * 플레이어 캐릭터(수달·병아리·곰·펭귄 중 하나). 그림은 한 장이므로 동작은 몸 전체의 움직임으로 보여 준다.
 *  - 박자: 살짝 통통 / 팔 올리기(UP): 깡충 + 그쪽 앞발 (그림은 오른쪽 앞발을 든 모습, 왼쪽 동작이면 좌우 반전)
 *  - 팔 뻗기(OUT): 그쪽으로 기울기 / 무릎(KNEE): 꾹 웅크리기 / 환호(cheer): 더 크게 뜀
 */
function drawAvatar(ctx, cx, footY, active, beat, cheer, color, idx = 0, h = 118) {
  const n = avatarImgs.length;
  const img = n ? avatarImgs[((idx % n) + n) % n] : null;
  if (!img || !img.complete || !img.naturalWidth) return false;
  const has = (a) => active.has(a);
  const up = (has('L-UP') ? 1 : 0) + (has('R-UP') ? 1 : 0);
  const left = has('L-UP') || has('L-OUT') || has('L-KNEE');
  const right = has('R-UP') || has('R-OUT') || has('R-KNEE');
  const flip = left && !right;                       // 왼쪽 동작만 → 왼쪽 앞발을 들도록 뒤집기
  const knee = has('L-KNEE') || has('R-KNEE');
  const lean = (has('R-OUT') ? 1 : 0) - (has('L-OUT') ? 1 : 0);
  const ph = beat - Math.floor(beat);
  const bob = Math.sin(ph * Math.PI) * (4 + cheer * 10);      // 박자 통통
  const hop = up * 9 + (cheer > 0.3 ? 5 : 0);   // 판정선 노트를 가리지 않을 만큼만
  const sq = knee ? 0.84 : 1 - Math.max(0, Math.cos(ph * Math.PI * 2)) * 0.03; // 웅크림·착지 눌림
  const w = h * img.naturalWidth / img.naturalHeight;
  // 발밑 플레이어 색 빛
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.ellipse(cx, footY + 2, w * 0.42 * (1 - hop / 80), 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.translate(cx, footY - bob - hop);
  ctx.rotate(lean * 0.22);
  ctx.scale((1 + (1 - sq) * 0.6) * (flip ? -1 : 1), sq); // 웅크리면 옆으로 살짝 퍼짐
  ctx.drawImage(img, -w / 2, -h, w, h);
  ctx.restore();
  return true;
}
import { snowflake } from './winter.js';
import { ACTIONS } from '../game/actions.js';

export const LANE_TOP = 200;
export const HORIZON_Y = 262;     // 트랙의 먼 끝
export const JUDGE_Y = 800;       // 판정선
export const LANE_BOTTOM = 1000;
const K = 3.2;                    // 원근 강도 (클수록 먼 곳이 작고, 가까워질수록 빠르게 다가옴)
const S_FAR = 1 / (1 + K);
const SIDE = CONFIG.sideColors;

/** 인원수에 맞춰 레인 자동 배치 (1명은 넓게, 2~4명은 분할) */
export function laneLayout(N) {
  const spec = { 1: [640, 0], 2: [540, 40], 3: [460, 30], 4: [390, 22] }[Math.max(1, Math.min(4, N))];
  const [w, gap] = spec;
  const total = N * w + (N - 1) * gap;
  const x0 = (1920 - total) / 2;
  return Array.from({ length: N }, (_, i) => ({ i, x: x0 + i * (w + gap), w, cx: x0 + i * (w + gap) + w / 2 }));
}

/** 깊이 z (0 = 판정선, 1 = 지평선) → 화면 y 와 크기 배율 s */
export function project(z) {
  const s = 1 / (1 + K * z);
  return { s, y: HORIZON_Y + (JUDGE_Y - HORIZON_Y) * ((s - S_FAR) / (1 - S_FAR)) };
}

export const MODE_STYLE = {
  solo: null,
  unison: { color: '#ffd23e', band: 'rgba(255,210,62,0.16)', title: 'ALL · 모두 같이!' },
  role: { color: '#b77bff', band: 'rgba(183,123,255,0.16)', title: 'TEAM · 역할 분담!' },
};

/** 레인 폭에 맞는 아이콘 크기 (판정선 위치 기준 지름) */
export const iconSize = (lane) => Math.min(112, lane.w * 0.21);

/** 노트 아이콘 배치: 판정선 기준 레인 중심으로부터의 x 오프셋 */
export function iconLayout(actions, lane) {
  const size = iconSize(lane);
  const col = lane.w * 0.25;
  const out = [];
  if (actions.includes('TURN')) return { size, items: [{ a: 'TURN', dx: 0 }] }; // 턴은 가운데
  for (const side of ['L', 'R']) {
    const dir = side === 'L' ? -1 : 1;
    const g = actions.filter((a) => ACTION_INFO[a].side === side);
    if (g.length === 1) out.push({ a: g[0], dx: dir * col });
    else if (g.length === 2) {
      for (const a of g) out.push({ a, dx: dir * (col + (ACTION_INFO[a].kind === 'knee' ? -0.56 : 0.56) * size) });
    }
  }
  return { size, items: out };
}

/** 레인 배경: 원근 트랙 + 박자선 + 판정선 + 헤더 */
export function drawLaneBase(ctx, lane, color, label, { pulse = 0, sub = '', beatLines = [] } = {}) {
  const { x, w, cx } = lane;
  const hw = (w / 2 - 10), topHw = hw * S_FAR;
  const L = (s) => cx - hw * s, R = (s) => cx + hw * s;
  ctx.save();
  // 바뀌지 않는 부분(유리판·트랙·레일·가운데 점선·P 표시)은 레인마다 한 장으로 저장해 재사용 (매 프레임 그라디언트 생성 제거)
  cachedRegion(ctx, `lane:${x}:${w}:${color}:${label}`, x - 8, LANE_TOP - 8, w + 16, LANE_BOTTOM - LANE_TOP + 16, (c) => {
    frostPanel(c, x, LANE_TOP, w, LANE_BOTTOM - LANE_TOP, { r: 26, tint: ['rgba(64,18,96,0.42)', 'rgba(18,4,36,0.74)'] });
    // 트랙 (사다리꼴)
    c.beginPath();
    c.moveTo(cx - topHw, HORIZON_Y); c.lineTo(cx + topHw, HORIZON_Y); c.lineTo(R(1), JUDGE_Y); c.lineTo(L(1), JUDGE_Y); c.closePath();
    const g = c.createLinearGradient(0, HORIZON_Y, 0, JUDGE_Y);
    g.addColorStop(0, 'rgba(16,4,32,0.84)'); g.addColorStop(1, 'rgba(14,4,30,0.95)');
    c.fillStyle = g; c.fill();
    // 왼쪽/오른쪽 줄 색
    for (const [side, sgn] of [['L', -1], ['R', 1]]) {
      c.beginPath();
      c.moveTo(cx, HORIZON_Y); c.lineTo(cx + sgn * topHw, HORIZON_Y); c.lineTo(cx + sgn * hw, JUDGE_Y); c.lineTo(cx, JUDGE_Y); c.closePath();
      const gg = c.createLinearGradient(0, HORIZON_Y, 0, JUDGE_Y);
      gg.addColorStop(0, hexA(SIDE[side], 0.02)); gg.addColorStop(1, hexA(SIDE[side], 0.16));
      c.fillStyle = gg; c.fill();
    }
    // 가장자리 레일 + 가운데 구분선
    c.lineWidth = 4;
    c.strokeStyle = hexA(SIDE.L, 0.8); c.beginPath(); c.moveTo(cx - topHw, HORIZON_Y); c.lineTo(L(1), JUDGE_Y); c.stroke();
    c.strokeStyle = hexA(SIDE.R, 0.8); c.beginPath(); c.moveTo(cx + topHw, HORIZON_Y); c.lineTo(R(1), JUDGE_Y); c.stroke();
    c.setLineDash([10, 12]); c.lineWidth = 2; c.strokeStyle = 'rgba(255,255,255,0.25)';
    c.beginPath(); c.moveTo(cx, HORIZON_Y); c.lineTo(cx, JUDGE_Y); c.stroke(); c.setLineDash([]);
    // 헤더
    rrect(c, x + 14, LANE_TOP + 14, 74, 40, 14);
    c.fillStyle = color; c.fill(); c.lineWidth = 3; c.strokeStyle = '#26173d'; c.stroke();
    text(c, label, x + 51, LANE_TOP + 35, { size: 28, color: '#26173d', weight: 400 });
  });
  // 박자선 (다가오는 리듬이 보이도록)
  for (const b of beatLines) {
    const { s, y } = project(b.z);
    ctx.strokeStyle = b.bar ? 'rgba(255,255,255,0.38)' : 'rgba(255,255,255,0.13)';
    ctx.lineWidth = b.bar ? 3 * s + 1 : 2 * s + 0.5;
    ctx.beginPath(); ctx.moveTo(L(s), y); ctx.lineTo(R(s), y); ctx.stroke();
  }
  // 판정선: 얼음 결정 라인 (박자에 맞춰 밝아짐)
  const jg = ctx.createLinearGradient(0, JUDGE_Y - 46, 0, JUDGE_Y + 46);
  jg.addColorStop(0, 'rgba(160,225,255,0)'); jg.addColorStop(0.5, `rgba(180,235,255,${0.22 + pulse * 0.35})`); jg.addColorStop(1, 'rgba(160,225,255,0)');
  ctx.fillStyle = jg; ctx.fillRect(L(1), JUDGE_Y - 46, hw * 2, 92);
  ctx.fillStyle = SIDE.L; ctx.fillRect(L(1), JUDGE_Y - 4, hw, 8);
  ctx.fillStyle = SIDE.R; ctx.fillRect(cx, JUDGE_Y - 4, hw, 8);
  ctx.fillStyle = '#eaf8ff'; ctx.globalAlpha = 0.45 + pulse * 0.55; ctx.fillRect(L(1), JUDGE_Y - 2, hw * 2, 4); ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(235,250,255,0.9)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (const sx of [cx - w / 4, cx + w / 4]) snowflake(ctx, sx, JUDGE_Y, 13 + pulse * 4, pulse);
  if (sub) text(ctx, sub, x + w - 18, LANE_TOP + 35, { size: 26, color: '#fff', align: 'right', weight: 400, stroke: '#26173d', strokeW: 5 });
  ctx.restore();
}

/**
 * 노트 그리기
 * @param z 깊이 (0 = 판정선)
 * @param o { mode, alpha, picto(자세 그림 표시, OPENING 전용), ring(0~1 도착 직전 조이는 링), flash }
 */
export function drawNote(ctx, note, lane, z, o = {}) {
  const { s, y } = project(z);
  const { size, items } = iconLayout(note.actions, lane);
  const r = (size / 2) * s;
  const alpha = (o.alpha ?? 1) * Math.min(1, 0.35 + (1 - Math.min(1, Math.max(0, z))) * 0.9);
  const xs = items.map((it) => lane.cx + it.dx * s);
  const st = MODE_STYLE[o.mode];
  ctx.save();
  ctx.globalAlpha *= alpha;
  // 동시에 해야 하는 아이콘은 막대로 연결
  if (items.length > 1) {
    const x0 = Math.min(...xs), x1 = Math.max(...xs);
    rrect(ctx, x0, y - r * 0.22, x1 - x0, r * 0.44, r * 0.22);
    ctx.fillStyle = st ? st.color : 'rgba(255,255,255,0.75)'; ctx.fill();
  }
  // 협동 노트는 아이콘에 색 테두리
  if (st) {
    ctx.lineWidth = Math.max(3, r * 0.2); ctx.strokeStyle = st.color;
    items.forEach((it, i) => {
      ctx.beginPath();
      if (ACTION_INFO[it.a].kind === 'knee' || ACTION_INFO[it.a].kind === 'turn') ctx.arc(xs[i], y, r * 1.3, 0, Math.PI * 2);
      else rrect(ctx, xs[i] - r * 1.22, y - r * 1.22, r * 2.44, r * 2.44, r * 0.45);
      ctx.stroke();
    });
  }
  items.forEach((it, i) => actionIcon(ctx, it.a, xs[i], y, r));
  // 도착 직전: 아이콘을 향해 조여 오는 링 → 링이 아이콘에 닿는 순간 = 동작할 때
  if (o.ring !== undefined && o.ring > 0 && o.ring < 1) {
    ctx.lineWidth = 4; ctx.strokeStyle = '#ffffff'; ctx.globalAlpha = alpha * (1 - o.ring) ;
    items.forEach((it, i) => {
      const rr = r * (1.05 + o.ring * 1.1);
      ctx.beginPath();
      if (ACTION_INFO[it.a].kind === 'knee' || ACTION_INFO[it.a].kind === 'turn') ctx.arc(xs[i], y, rr, 0, Math.PI * 2);
      else rrect(ctx, xs[i] - rr, y - rr, rr * 2, rr * 2, rr * 0.34);
      ctx.stroke();
    });
    ctx.globalAlpha = alpha;
  }
  // OPENING 에서만: 어떤 자세인지 그림으로 (레인 가운데)
  if (o.picto) posePicto(ctx, note.actions, lane.cx, y + size * 0.5 * s, size * 1.15 * s, { color: '#e8deff', lineW: Math.max(2, 5 * s) });
  ctx.restore();
  return { y, s, xs };
}

/** 롱노트 꼬리: 머리(z0)부터 끝(z1)까지 레인을 따라 이어지는 빛 띠 */
export function drawHoldTail(ctx, note, lane, z0, z1, { active = false, dim = false } = {}) {
  if (z1 <= z0) return;
  const { size, items } = iconLayout(note.actions, lane);
  const A = project(Math.max(0, z0)), B = project(Math.min(1, z1));
  ctx.save();
  ctx.globalAlpha *= dim ? 0.25 : 1;
  for (const it of items) {
    const col = SIDE[ACTION_INFO[it.a].side] || '#ffd23e';
    const xa = lane.cx + it.dx * A.s, xb = lane.cx + it.dx * B.s;
    const wa = size * 0.36 * A.s, wb = size * 0.36 * B.s;
    ctx.beginPath(); ctx.moveTo(xa - wa, A.y); ctx.lineTo(xb - wb, B.y); ctx.lineTo(xb + wb, B.y); ctx.lineTo(xa + wa, A.y); ctx.closePath();
    const g = ctx.createLinearGradient(0, B.y, 0, A.y);
    g.addColorStop(0, hexA(col, active ? 0.35 : 0.22)); g.addColorStop(1, hexA(col, active ? 0.8 : 0.5));
    ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = hexA('#ffffff', active ? 0.9 : 0.55); ctx.stroke();
    // 끝 표시
    ctx.fillStyle = '#ffffff'; ctx.globalAlpha *= 0.9;
    rrect(ctx, xb - wb * 1.3, B.y - 4 * B.s - 2, wb * 2.6, 8 * B.s + 4, 4); ctx.fill();
    ctx.globalAlpha /= 0.9;
  }
  ctx.restore();
}

/** 유지 중인 롱노트: 판정선에 머리가 고정되고 링이 차오른다 */
export function drawHoldHead(ctx, note, lane, frac, t) {
  const { size, items } = iconLayout(note.actions, lane);
  const r = size / 2;
  for (const it of items) {
    const x = lane.cx + it.dx;
    const pulse = 1 + Math.sin(t * 18) * 0.04;
    actionIcon(ctx, it.a, x, JUDGE_Y, r * pulse);
    ctx.save();
    ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.beginPath(); ctx.arc(x, JUDGE_Y, r * 1.45, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#ffd23e'; ctx.beginPath(); ctx.arc(x, JUDGE_Y, r * 1.45, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac); ctx.stroke();
    ctx.restore();
  }
}

/** 판정 성공 시 아이콘이 판정선에서 커지며 사라지는 효과 */
export function drawNoteHit(ctx, note, lane, age) {
  const { size, items } = iconLayout(note.actions, lane);
  // 판정 기록 시각(performance.now)이 프레임 시작 시각보다 늦을 수 있어 age 가 음수가 될 수 있다.
  // 프레임이 길게 막히면 반지름이 음수가 되어 예외 → 그 프레임 나머지 화면이 안 그려지던 문제 방지
  age = Math.max(0, Math.min(1, age));
  const k = 1 + age * 0.6;
  items.forEach((it) => actionIcon(ctx, it.a, lane.cx + it.dx, JUDGE_Y, (size / 2) * k, { alpha: 1 - age }));
}

/** 판정선 아래: 현재 켜진 입력 6종 + 플레이어 실시간 스켈레톤 */
export function drawLaneLive(ctx, lane, slot, color, aspect, { beat = 0, cheer = 0, t = 0, mascot = true, expr = 'normal', avatar = lane.i } = {}) {
  const { x, w } = lane;
  const active = new Set(slot?.active || []);
  const order = ['L-UP', 'L-OUT', 'L-KNEE', 'R-KNEE', 'R-OUT', 'R-UP'];
  const r = Math.min(22, (w - 40) / 6 / 2 - 4);
  const step = (w - 40) / 6;
  order.forEach((a, k) => actionIcon(ctx, a, x + 20 + step * (k + 0.5), LANE_BOTTOM - 34, r, { lit: active.has(a), alpha: active.has(a) ? 1 : 0.55 }));
  if (mascot) {
    // 플레이어 마스코트가 플레이어의 지금 동작을 그대로 따라 한다
    const key = MASCOTS[lane.i % MASCOTS.length];
    const pose = poseFromActions([...active].filter((a) => a !== 'TURN'), beat % 1, cheer);
    pose.expr = expr;
    const spin = slot?.turnAt ? (performance.now() - slot.turnAt) / 600 : 1;
    if (spin < 1) { ctx.save(); ctx.translate(lane.cx, 0); ctx.scale(Math.cos(spin * Math.PI * 2) || 0.01, 1); ctx.translate(-lane.cx, 0); pose.expr = 'joy'; }
    // 플레이어 캐릭터 그림이 준비되면 그 그림, 아니면 예전 동물 캐릭터
    if (!drawAvatar(ctx, lane.cx, LANE_BOTTOM - 64, active, beat, cheer, color, avatar)) {
      if (!(hdReady() && drawHD(ctx, key, pose, lane.cx, LANE_BOTTOM - 62, 0.62, t))) drawCritter(ctx, CAST[key], pose, lane.cx, LANE_BOTTOM - 64, 0.6, t);
    }
    if (spin < 1) ctx.restore();
  } else if (slot?.lm) {
    drawSkeletonFit(ctx, slot.lm, { x: x + w / 2 - 70, y: JUDGE_Y + 58, w: 140, h: LANE_BOTTOM - JUDGE_Y - 120 }, { color, active: [...active], lw: 5, aspect });
  }
}

export function statusMessage(slot) {
  if (!slot) return null;
  if (slot.status === 'lost') return '인식 중… 카메라 앞 제자리로 돌아와 주세요';
  if (slot.status === 'partial') {
    const q = slot.quality || {};
    if (!q.body) return '몸이 잘 안 보여요';
    if (!q.legs) return '다리가 안 보여요 · 한 걸음 뒤로!';
    if (!q.arms) return '팔이 가려졌어요 · 옆 사람과 간격을 넓혀요';
  }
  return null;
}

export { ACTIONS, FONT };
