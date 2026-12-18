// 캐릭터 리그: 두 발로 서서 옷을 입은 동물 캐릭터를 '부위별'로 그리고 관절 각도로 움직인다.
// 모든 캐릭터는 이 게임을 위한 새 디자인 (겨울옷 착용). 좌표: 발 중심 = (0,0), 위쪽이 음수, 단위 1 = s 픽셀
// pose: { arms: {L:{a1,a2}, R:{a1,a2}}, legs: {L:0~1, R:0~1}, bob, tilt, mouth(0~1), blink(bool), look(-1~1), brow(-1~1) }
//   팔 각도 a1(위팔)·a2(아래팔): 0 = 아래로, π/2 = 바깥 수평, π = 위로.  L/R = 화면 기준 왼쪽/오른쪽

const OUT = '#26173d';
const TAU = Math.PI * 2;

function E(ctx, x, y, rx, ry, fill, { rot = 0, stroke = true, lw = 3 } = {}) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.lineWidth = lw; ctx.strokeStyle = OUT; ctx.stroke(); }
}
function poly(ctx, pts, fill, stroke = true, lw = 3) {
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.lineWidth = lw; ctx.strokeStyle = OUT; ctx.stroke(); }
}
// 윤곽선이 있는 두꺼운 선 (팔다리)
function limb(ctx, pts, w, fill) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const [lw, col] of [[w + 6, OUT], [w, fill]]) {
    ctx.lineWidth = lw; ctx.strokeStyle = col;
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
  }
}
function shade(ctx, x, y, r, base) {
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.45, r * 0.1, x, y, r * 1.1);
  g.addColorStop(0, lighten(base, 0.28)); g.addColorStop(0.6, base); g.addColorStop(1, darken(base, 0.18));
  return g;
}
function hex(c) { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function mix(c, t, to) { const a = hex(c); return `rgb(${a.map((v) => Math.round(v + (to - v) * t)).join(',')})`; }
const lighten = (c, t) => (c[0] === '#' ? mix(c, t, 255) : c);
const darken = (c, t) => (c[0] === '#' ? mix(c, t, 0) : c);

// ---------------- 눈 · 입 ----------------
export function eyes(ctx, dx, y, r, { iris = '#4a2c1a', look = 0, blink = false, lash = false, brow = 0, browColor = OUT } = {}) {
  for (const sg of [-1, 1]) {
    const x = sg * dx;
    if (blink) {
      ctx.lineWidth = 3; ctx.strokeStyle = OUT; ctx.beginPath(); ctx.arc(x, y + r * 0.2, r * 0.8, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
    } else {
      E(ctx, x, y, r * 0.86, r, '#ffffff', { lw: 2.5 });
      E(ctx, x + look * r * 0.25, y + r * 0.12, r * 0.6, r * 0.68, iris, { stroke: false });
      E(ctx, x + look * r * 0.25, y + r * 0.16, r * 0.34, r * 0.4, '#160c22', { stroke: false });
      E(ctx, x + look * r * 0.25 - r * 0.22, y - r * 0.18, r * 0.2, r * 0.2, '#ffffff', { stroke: false });
      if (lash) { ctx.lineWidth = 2.5; ctx.strokeStyle = OUT; ctx.beginPath(); ctx.moveTo(x + sg * r * 0.7, y - r * 0.55); ctx.lineTo(x + sg * r * 1.15, y - r * 0.95); ctx.stroke(); }
    }
    // 눈썹 (표정)
    ctx.lineWidth = 3; ctx.strokeStyle = browColor; ctx.lineCap = 'round';
    // 둥글게 올라간 눈썹 = 밝은 표정 (brow > 0 이면 더 신난 표정)
    const by = y - r * 1.42 - brow * r * 0.25;
    ctx.beginPath();
    ctx.moveTo(x - r * 0.6, by + r * 0.18);
    ctx.quadraticCurveTo(x, by - r * 0.38, x + r * 0.6, by + r * 0.18);
    ctx.stroke();
  }
}
export function mouth(ctx, y, w, open = 0, color = '#7a1f3d') {
  if (open > 0.15) {
    ctx.beginPath(); ctx.moveTo(-w / 2, y); ctx.quadraticCurveTo(0, y + w * (0.4 + open * 0.5), w / 2, y); ctx.closePath();
    ctx.fillStyle = color; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = OUT; ctx.stroke();
    E(ctx, 0, y + w * (0.18 + open * 0.22), w * 0.22, w * 0.1, '#ff8fa8', { stroke: false });
  } else {
    ctx.lineWidth = 2.5; ctx.strokeStyle = OUT; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-w / 2, y); ctx.quadraticCurveTo(0, y + w * 0.35, w / 2, y); ctx.stroke();
  }
}

// ---------------- 종(種)별 머리 ----------------
const HEADS = {
  otter(ctx, c, p) {
    E(ctx, -26, -14, 8, 8, c.fur); E(ctx, 26, -14, 8, 8, c.fur);
    E(ctx, 0, 0, 31, 27, shade(ctx, 0, 0, 30, c.fur));
    E(ctx, 0, 11, 20, 13, c.fur2, { stroke: false });
    eyes(ctx, 11, -5, 7.5, { look: p.look, blink: p.blink, brow: p.brow });
    poly(ctx, [[-6, 3], [6, 3], [0, 9]], OUT, false);
    mouth(ctx, 13, 12, p.mouth);
    ctx.fillStyle = OUT; for (const sg of [-1, 1]) for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(sg * (11 + i * 3), 9 + (i % 2) * 3, 1.2, 0, TAU); ctx.fill(); }
  },
  redpanda(ctx, c, p) {
    for (const sg of [-1, 1]) { poly(ctx, [[sg * 12, -20], [sg * 33, -34], [sg * 31, -8]], '#5a2414'); poly(ctx, [[sg * 16, -19], [sg * 29, -28], [sg * 28, -11]], '#f6efe6', false); }
    E(ctx, 0, 0, 32, 27, shade(ctx, 0, 0, 32, c.fur));
    E(ctx, -18, 9, 11, 9, '#f6efe6', { stroke: false }); E(ctx, 18, 9, 11, 9, '#f6efe6', { stroke: false });
    E(ctx, 0, 12, 13, 9, '#f6efe6', { stroke: false });
    ctx.strokeStyle = '#8a2f16'; ctx.lineWidth = 4; for (const sg of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sg * 12, 3); ctx.lineTo(sg * 15, 14); ctx.stroke(); }
    E(ctx, -11, -16, 4, 3, '#f6efe6', { stroke: false }); E(ctx, 11, -16, 4, 3, '#f6efe6', { stroke: false });
    eyes(ctx, 11, -4, 7, { look: p.look, blink: p.blink, brow: p.brow, browColor: '#5a2414' });
    E(ctx, 0, 6, 5, 3.5, OUT, { stroke: false });
    mouth(ctx, 13, 10, p.mouth);
  },
  beaver(ctx, c, p) {
    E(ctx, -25, -16, 6.5, 6.5, c.fur); E(ctx, 25, -16, 6.5, 6.5, c.fur);
    E(ctx, 0, 0, 30, 28, shade(ctx, 0, 0, 30, c.fur));
    E(ctx, 0, 11, 18, 12, c.fur2, { stroke: false });
    eyes(ctx, 11, -6, 7, { look: p.look, blink: p.blink, brow: p.brow });
    E(ctx, 0, 5, 7, 4.5, OUT, { stroke: false });
    mouth(ctx, 11, 12, p.mouth * 0.6);
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = OUT; ctx.lineWidth = 2;
    ctx.fillRect(-6, 13, 6, 9); ctx.strokeRect(-6, 13, 6, 9); ctx.fillRect(0, 13, 6, 9); ctx.strokeRect(0, 13, 6, 9);
  },
  alpaca(ctx, c, p) {
    for (const sg of [-1, 1]) E(ctx, sg * 17, -38, 6, 14, c.fur, { rot: sg * 0.35 });
    E(ctx, 0, -2, 25, 32, shade(ctx, 0, -2, 28, c.fur));
    for (const [x, y, r] of [[-14, -30, 10], [0, -36, 12], [14, -30, 10], [-7, -26, 9], [7, -26, 9]]) E(ctx, x, y, r, r, lighten(c.fur, 0.25), { lw: 2 });
    E(ctx, 0, 16, 15, 11, c.fur2, { stroke: false });
    eyes(ctx, 10, -6, 6.5, { look: p.look, blink: p.blink, lash: true, brow: p.brow });
    E(ctx, 0, 12, 4, 2.5, OUT, { stroke: false });
    mouth(ctx, 18, 9, p.mouth);
  },
  snowleopard(ctx, c, p) {
    for (const sg of [-1, 1]) { E(ctx, sg * 22, -21, 10, 10, c.fur); E(ctx, sg * 22, -21, 5, 5, '#5a5f6e', { stroke: false }); }
    E(ctx, 0, 0, 31, 27, shade(ctx, 0, 0, 31, c.fur));
    ctx.strokeStyle = '#4e5565'; ctx.lineWidth = 2.5;
    for (const [x, y, r] of [[-17, -15, 4], [14, -17, 3.5], [0, -21, 3], [-24, 2, 3], [24, 3, 3]]) { ctx.beginPath(); ctx.arc(x, y, r, 0.3, TAU - 0.4); ctx.stroke(); }
    E(ctx, 0, 11, 16, 10, '#fbfcff', { stroke: false });
    eyes(ctx, 11, -4, 8, { iris: '#2fb5b0', look: p.look, blink: p.blink, lash: true, brow: p.brow });
    poly(ctx, [[-5, 4], [5, 4], [0, 9]], '#e88aa4', false);
    mouth(ctx, 13, 11, p.mouth, '#9b2a52');
    // 얼음 결정 귀걸이
    ctx.fillStyle = '#bff3ff'; for (const sg of [-1, 1]) { poly(ctx, [[sg * 30, 6], [sg * 34, 12], [sg * 30, 20], [sg * 26, 12]], '#bff3ff', true, 2); }
  },
  penguin(ctx, c, p) {
    E(ctx, 0, 0, 27, 26, shade(ctx, 0, 0, 27, '#2a3150'));
    ctx.beginPath(); ctx.moveTo(0, -6); ctx.bezierCurveTo(-26, -24, -26, 18, 0, 22); ctx.bezierCurveTo(26, 18, 26, -24, 0, -6); ctx.fillStyle = '#f7f9ff'; ctx.fill();
    eyes(ctx, 9, -2, 6, { look: p.look, blink: p.blink, brow: p.brow });
    poly(ctx, [[-7, 6], [7, 6], [0, 15]], '#ff9a3c', true, 2);
    // 방울 비니
    ctx.beginPath(); ctx.ellipse(0, -16, 25, 15, 0, Math.PI, 0); ctx.fillStyle = c.hat || '#ff4f7b'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = OUT; ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.fillRect(-25, -18, 50, 6); ctx.strokeRect(-25, -18, 50, 6);
    E(ctx, 0, -33, 7, 7, '#ffffff');
  },
  chameleon(ctx, c, p, t = 0) {
    const h = 130 + Math.sin(t * 0.8) * 45; // 색이 천천히 바뀌는 카멜레온
    const col = `hsl(${h},62%,48%)`, light = `hsl(${h + 20},70%,68%)`;
    poly(ctx, [[-22, -10], [0, -40], [22, -10]], col); // 투구 모양 볏
    E(ctx, 0, 0, 30, 24, col);
    ctx.fillStyle = light; ctx.beginPath(); ctx.ellipse(0, 10, 22, 9, 0, 0, Math.PI); ctx.fill();
    for (const sg of [-1, 1]) { // 튀어나온 둥근 눈
      E(ctx, sg * 22, -6, 12, 12, col);
      ctx.strokeStyle = light; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sg * 22, -6, 8, 0, TAU); ctx.stroke();
      if (!p.blink) E(ctx, sg * 22 + (p.look || 0) * 3 + Math.sin(t * 2 + sg) * 2, -6, 4, 4, '#160c22', { stroke: false });
      else { ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(sg * 22 - 7, -6); ctx.lineTo(sg * 22 + 7, -6); ctx.stroke(); }
    }
    mouth(ctx, 10, 26, p.mouth);
    // 헤드폰
    ctx.strokeStyle = '#ff4f7b'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(0, -4, 34, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
    E(ctx, -33, 2, 7, 11, '#ff4f7b', { lw: 2.5 }); E(ctx, 33, 2, 7, 11, '#ff4f7b', { lw: 2.5 });
  },
  polarbear(ctx, c, p) {
    E(ctx, -23, -22, 9, 9, c.fur); E(ctx, 23, -22, 9, 9, c.fur);
    E(ctx, 0, 0, 33, 29, shade(ctx, 0, 0, 33, c.fur));
    E(ctx, 0, 11, 17, 12, '#fffaf0', { stroke: false });
    eyes(ctx, 12, -6, 5.5, { look: p.look, blink: p.blink, brow: p.brow, iris: '#2a1a14' });
    E(ctx, 0, 4, 7, 5, OUT, { stroke: false });
    mouth(ctx, 14, 12, p.mouth);
    // 니트 모자
    ctx.beginPath(); ctx.ellipse(0, -18, 27, 16, 0, Math.PI, 0); ctx.fillStyle = c.hat || '#3e7bff'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = OUT; ctx.stroke();
  },
  moose(ctx, c, p) {
    for (const sg of [-1, 1]) { // 넓적한 뿔
      ctx.save(); ctx.scale(sg, 1);
      poly(ctx, [[14, -24], [30, -40], [52, -44], [58, -30], [50, -32], [46, -24], [40, -28], [32, -20]], '#e9d2a8');
      ctx.restore();
      E(ctx, sg * 26, -12, 9, 5, c.fur, { rot: sg * 0.4 });
    }
    E(ctx, 0, 0, 24, 30, shade(ctx, 0, 0, 26, c.fur));
    E(ctx, 0, 18, 21, 15, c.fur2);
    eyes(ctx, 10, -8, 6, { look: p.look, blink: p.blink, brow: p.brow });
    E(ctx, -7, 20, 3, 4, OUT, { stroke: false }); E(ctx, 7, 20, 3, 4, OUT, { stroke: false });
    mouth(ctx, 27, 12, p.mouth);
  },
};

// ---------------- 꼬리 ----------------
const TAILS = {
  otter(ctx, c, p) { limb(ctx, [[18, -60], [40, -40], [52, -10]], 14, c.fur); },
  redpanda(ctx, c, p) {
    const pts = [[16, -62], [40, -50], [54, -30], [58, -8]];
    limb(ctx, pts, 22, c.fur);
    ctx.strokeStyle = '#7a2f16'; ctx.lineWidth = 6;
    for (const [x, y] of [[36, -52], [50, -36], [56, -18]]) { ctx.beginPath(); ctx.arc(x, y, 10, -0.6, 0.9); ctx.stroke(); }
  },
  beaver(ctx, c) { ctx.save(); ctx.translate(24, -18); ctx.rotate(-0.5); E(ctx, 0, 0, 13, 24, '#4a2f1d'); ctx.strokeStyle = '#6b4a33'; ctx.lineWidth = 1.5; for (let i = -16; i <= 16; i += 8) { ctx.beginPath(); ctx.moveTo(-10, i); ctx.lineTo(10, i + 5); ctx.stroke(); } ctx.restore(); },
  snowleopard(ctx, c, p, t = 0) { const w = Math.sin(t * 2) * 4; limb(ctx, [[16, -64], [44, -74], [62, -96 + w], [54, -118 + w]], 13, c.fur); },
  chameleon(ctx, c, p, t = 0) {
    const h = 130 + Math.sin(t * 0.8) * 45;
    ctx.lineWidth = 12; ctx.lineCap = 'round';
    for (const [lw, col] of [[16, OUT], [10, `hsl(${h},62%,48%)`]]) { ctx.lineWidth = lw; ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(14, -62); ctx.quadraticCurveTo(48, -60, 44, -30); ctx.arc(34, -30, 10, 0, Math.PI * 1.6); ctx.stroke(); }
  },
};

/**
 * 캐릭터 그리기
 * @param c 캐릭터 정의 { species, fur, fur2, top(겉옷), trim, scarf, pants, shoes, hat, earmuff, body:{...}, dress, prop }
 */
export function drawCritter(ctx, c, pose, x, y, s, t = 0) {
  const B = { hip: -58, sh: -112, head: -152, tw: 26, leg: 13, arm: 11, up: 30, fo: 28, headS: 1, ...c.body };
  const P = { arms: { L: { a1: 0.25, a2: 0.12 }, R: { a1: 0.25, a2: 0.12 } }, legs: { L: 0, R: 0 }, bob: 0, tilt: 0, mouth: 0, blink: false, look: 0, brow: 0, ...pose };
  ctx.save();
  ctx.translate(x, y - P.bob * s);
  ctx.scale(s, s);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // 꼬리 (몸 뒤)
  if (TAILS[c.species]) { ctx.save(); TAILS[c.species](ctx, c, P, t); ctx.restore(); }
  // 다리 또는 드레스
  if (c.dress) {
    const g = ctx.createLinearGradient(0, B.hip, 0, 0);
    g.addColorStop(0, c.dress[0]); g.addColorStop(1, c.dress[1]);
    poly(ctx, [[-B.tw * 0.8, B.hip - 4], [B.tw * 0.8, B.hip - 4], [B.tw * 1.6, 2], [-B.tw * 1.6, 2]], g);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 14; i++) { const px = Math.sin(i * 7.3) * B.tw * (0.3 + (i % 5) * 0.25), py = B.hip + 8 + (i * 37) % 52; const tw = 0.5 + 0.5 * Math.sin(t * 4 + i); ctx.globalAlpha = tw; ctx.fillRect(px - 1.5, py - 1.5, 3, 3); }
    ctx.globalAlpha = 1;
  } else {
    for (const side of ['L', 'R']) {
      const sg = side === 'L' ? -1 : 1, k = P.legs[side] || 0;
      const hip = [sg * B.tw * 0.45, B.hip];
      const knee = [sg * (B.tw * 0.5 + k * 10), B.hip + (1 - k) * 30 - k * 4];
      const foot = [sg * (B.tw * 0.55 + k * 12), k > 0 ? knee[1] + 26 : 0];
      limb(ctx, [hip, knee, foot], B.leg, c.pants || '#3b3f66');
      E(ctx, foot[0] + sg * 4, foot[1] - 2, 11, 6, c.shoes || '#ff6a5a');
    }
  }
  // 몸통 (패딩 점퍼)
  const top = c.top || '#3ec8c8';
  const tg = ctx.createLinearGradient(-B.tw, 0, B.tw, 0);
  tg.addColorStop(0, darken(top, 0.12)); tg.addColorStop(0.4, lighten(top, 0.15)); tg.addColorStop(1, darken(top, 0.2));
  ctx.beginPath();
  ctx.moveTo(-B.tw * 0.95, B.sh); ctx.quadraticCurveTo(0, B.sh - 10, B.tw * 0.95, B.sh);
  ctx.quadraticCurveTo(B.tw * 1.25, (B.sh + B.hip) / 2, B.tw * 1.05, B.hip + 4);
  ctx.quadraticCurveTo(0, B.hip + 12, -B.tw * 1.05, B.hip + 4);
  ctx.quadraticCurveTo(-B.tw * 1.25, (B.sh + B.hip) / 2, -B.tw * 0.95, B.sh);
  ctx.fillStyle = tg; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = OUT; ctx.stroke();
  if (c.quilt !== false && !c.dress) { // 패딩 누빔선
    ctx.strokeStyle = 'rgba(38,23,61,0.35)'; ctx.lineWidth = 2;
    for (let yy = B.sh + 14; yy < B.hip; yy += 14) { ctx.beginPath(); ctx.moveTo(-B.tw * 1.05, yy); ctx.quadraticCurveTo(0, yy + 5, B.tw * 1.05, yy); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(0, B.sh + 2); ctx.lineTo(0, B.hip + 8); ctx.stroke();
  }
  if (c.vest) { ctx.fillStyle = '#ff9a3c'; ctx.globalAlpha = 0.65 + 0.35 * Math.sin(t * 3); ctx.fillRect(-B.tw * 0.9, B.sh + 18, B.tw * 1.8, 5); ctx.fillRect(-B.tw * 0.9, B.sh + 32, B.tw * 1.8, 5); ctx.globalAlpha = 1; }
  // 팔
  const hand = c.hand || c.fur;
  for (const side of ['L', 'R']) {
    const sg = side === 'L' ? -1 : 1, a = P.arms[side];
    const sh = [sg * B.tw * 0.92, B.sh + 8];
    const el = [sh[0] + sg * Math.sin(a.a1) * B.up, sh[1] + Math.cos(a.a1) * B.up];
    const wr = [el[0] + sg * Math.sin(a.a2) * B.fo, el[1] + Math.cos(a.a2) * B.fo];
    limb(ctx, [sh, el, wr], B.arm, c.sleeve || top);
    E(ctx, wr[0], wr[1], 7.5, 7.5, hand);
    if (c.prop && side === c.prop.side) drawProp(ctx, c.prop.kind, wr, sg, t);
  }
  // 목도리
  if (c.scarf) {
    ctx.save();
    poly(ctx, [[-B.tw * 0.85, B.sh - 4], [B.tw * 0.85, B.sh - 4], [B.tw * 0.8, B.sh + 8], [-B.tw * 0.8, B.sh + 8]], c.scarf);
    poly(ctx, [[B.tw * 0.25, B.sh + 4], [B.tw * 0.62, B.sh + 4], [B.tw * 0.68 + Math.sin(t * 3) * 2, B.sh + 34], [B.tw * 0.3, B.sh + 34]], c.scarf);
    ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(B.tw * 0.3, B.sh + 24, B.tw * 0.36, 4);
    ctx.restore();
  }
  // 머리
  ctx.save();
  ctx.translate(0, B.head);
  ctx.rotate(P.tilt);
  ctx.scale(B.headS, B.headS);
  HEADS[c.species]?.(ctx, c, P, t);
  if (c.earmuff) { ctx.strokeStyle = OUT; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(0, -4, 33, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); ctx.strokeStyle = c.earmuff; ctx.lineWidth = 3.5; ctx.stroke(); E(ctx, -31, 2, 9, 11, c.earmuff); E(ctx, 31, 2, 9, 11, c.earmuff); }
  ctx.restore();
  ctx.restore();
}

function drawProp(ctx, kind, [x, y], sg, t) {
  if (kind === 'mic') { E(ctx, x + sg * 2, y - 16, 6, 7, '#d8dde8'); ctx.fillStyle = OUT; ctx.fillRect(x - 2 + sg * 2, y - 10, 4, 14); }
  if (kind === 'trumpet') { ctx.save(); ctx.translate(x, y); ctx.rotate(sg * -0.9); poly(ctx, [[0, -3], [26, -3], [38, -12], [38, 12], [26, 3], [0, 3]], '#ffcf4a', true, 2); ctx.restore(); }
  if (kind === 'stick') { ctx.save(); ctx.translate(x, y); ctx.rotate(sg * -0.6); ctx.fillStyle = '#ffe9c4'; ctx.fillRect(-2, -26, 4, 28); ctx.restore(); }
  if (kind === 'cocoa') { poly(ctx, [[x - 7, y - 14], [x + 7, y - 14], [x + 6, y + 2], [x - 6, y + 2]], '#ffffff', true, 2); ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(x - 2, y - 24 - Math.sin(t * 2) * 2, 2, 6); }
}

// ---------------- 캐스트 ----------------
export const CAST = {
  otter: { species: 'otter', fur: '#8b5a3a', fur2: '#ead1b3', top: '#2ec4b6', scarf: '#ff5a6e', pants: '#34406b', shoes: '#ffd23e' },
  redpanda: { species: 'redpanda', fur: '#c9562b', top: '#fff2dc', quilt: false, sleeve: '#fff2dc', scarf: '#ff7fbf', pants: '#5b3a8c', shoes: '#ffffff', hand: '#3a1a10' },
  beaver: { species: 'beaver', fur: '#7d5030', fur2: '#c4936a', top: '#ffc93c', scarf: '#3e7bff', pants: '#2f6b4f', shoes: '#ff5a6e', earmuff: '#ff7fbf' },
  alpaca: { species: 'alpaca', fur: '#efe2c8', fur2: '#fff6e4', top: '#b48cff', scarf: '#7dff9a', pants: '#3a3f6a', shoes: '#ff9a3c', body: { headS: 1.05 } },
  diva: { species: 'snowleopard', fur: '#e4e8ef', dress: ['#c8f4ff', '#5fa8ff'], top: '#9fe3ff', sleeve: '#e4e8ef', quilt: false, prop: { side: 'R', kind: 'mic' }, body: { tw: 22, arm: 9, headS: 1.05 } },
  penguin: { species: 'penguin', fur: '#2a3150', top: '#2a3150', quilt: false, sleeve: '#2a3150', hand: '#2a3150', pants: '#2a3150', shoes: '#ff9a3c', scarf: '#ffd23e', body: { leg: 12, arm: 10, up: 22, fo: 18, hip: -40, sh: -96, head: -128 } },
  dj: { species: 'chameleon', fur: '#4fbf6a', top: '#3b3f66', vest: true, scarf: null, pants: '#22243f', shoes: '#ffd23e' },
  bear: { species: 'polarbear', fur: '#f2f5fa', top: '#ff6a5a', scarf: '#ffffff', pants: '#3b3f66', shoes: '#22243f', hat: '#3e7bff', body: { tw: 34, leg: 17, arm: 15, hip: -62, sh: -122, head: -164, headS: 1.15 }, prop: { side: 'R', kind: 'stick' } },
  moose: { species: 'moose', fur: '#7a5236', fur2: '#a2734f', top: '#1f8a70', scarf: '#ffd23e', pants: '#3b2a1c', shoes: '#22243f', prop: { side: 'R', kind: 'trumpet' }, body: { hip: -66, sh: -126, head: -170 } },
};

export const MASCOTS = ['otter', 'redpanda', 'beaver', 'alpaca']; // P1~P4

// ---------------- 포즈 ----------------
const REST = { a1: 0.25, a2: 0.12 }, UP = { a1: Math.PI - 0.62, a2: Math.PI - 0.42 }, // 만세는 V 모양 (머리에 가리지 않게)
  _UP_OLD = { a1: Math.PI - 0.3, a2: Math.PI - 0.12 }, OUTP = { a1: Math.PI / 2, a2: Math.PI / 2 + 0.05 };

/** 플레이어 입력(L-UP 등) → 마스코트 자세 (화면은 거울이라 왼쪽 입력 = 화면 왼쪽 팔) */
export function poseFromActions(actions, beatPhase = 0, cheer = 0) {
  const set = new Set(actions);
  const arm = (s) => (set.has(`${s}-UP`) ? UP : set.has(`${s}-OUT`) ? OUTP : { a1: REST.a1 + Math.sin(beatPhase * TAU) * 0.15, a2: REST.a2 + 0.3 });
  const any = set.size > 0;
  return {
    arms: { L: arm('L'), R: arm('R') },
    legs: { L: set.has('L-KNEE') ? 1 : 0, R: set.has('R-KNEE') ? 1 : 0 },
    bob: Math.abs(Math.sin(beatPhase * Math.PI)) * 4 + cheer * 10,
    mouth: any || cheer ? 0.8 : 0.1,
    brow: any ? 0.3 : 0,
    blink: !any && (beatPhase * 7) % 4 > 3.85,
  };
}

/** 무대 캐릭터 춤 동작 (style: 'sway' | 'hype' | 'sing' | 'drum' | 'brass' | 'dj') */
export function dancePose(style, beat, hype = 0.5, cheer = 0, seed = 0) {
  const ph = beat % 1, b2 = Math.floor(beat) % 2;
  const swing = Math.sin((beat + seed) * Math.PI);
  const base = { bob: Math.abs(Math.sin(ph * Math.PI)) * (4 + hype * 8), mouth: 0.2, tilt: swing * 0.06, blink: ((beat + seed * 3) % 6) > 5.85, look: Math.sin(beat * 0.5 + seed) };
  if (cheer > 0.3) return { ...base, arms: { L: UP, R: UP }, mouth: 1, brow: 0.4, bob: base.bob + 8 };
  switch (style) {
    case 'sing': return { ...base, mouth: 0.5 + 0.5 * Math.abs(Math.sin(beat * Math.PI * 2)), arms: { L: hype > 0.6 && b2 ? UP : { a1: 1.2 + swing * 0.3, a2: 1.6 }, R: { a1: 2.2, a2: 2.9 } } };
    case 'hype': return { ...base, arms: { L: b2 ? UP : OUTP, R: b2 ? OUTP : UP }, legs: { L: b2 ? 0.6 * hype : 0, R: b2 ? 0 : 0.6 * hype }, mouth: 0.7 };
    case 'drum': { const hit = Math.pow(1 - (beat * 2) % 1, 3); return { ...base, arms: { L: { a1: 1.0 + hit * 0.8, a2: 1.9 + hit }, R: { a1: 1.0 + (1 - hit) * 0.8, a2: 1.9 + (1 - hit) } } }; }
    case 'brass': return { ...base, arms: { L: { a1: 1.0, a2: 2.0 }, R: { a1: 1.1 + swing * 0.1, a2: 2.3 } }, mouth: 0.1 };
    case 'dj': return { ...base, arms: { L: { a1: 0.9 + swing * 0.3, a2: 1.6 }, R: b2 && hype > 0.5 ? UP : { a1: 0.9 - swing * 0.3, a2: 1.6 } }, mouth: 0.4 };
    default: return { ...base, arms: { L: { a1: 0.5 + swing * 0.4, a2: 0.9 + swing * 0.5 }, R: { a1: 0.5 - swing * 0.4, a2: 0.9 - swing * 0.5 } } };
  }
}

// ---------------- 관객 (단순화된 머리·어깨) ----------------
const CROWD_KINDS = ['mouse', 'rabbit', 'giraffe', 'elephant', 'bear', 'deer', 'raccoon', 'sheep', 'lizard', 'hippo'];
export function drawCrowd(ctx, kindIdx, x, y, s, beatPhase, jump, scarf, glow) {
  const kind = CROWD_KINDS[kindIdx % CROWD_KINDS.length];
  const b = Math.abs(Math.sin((beatPhase + kindIdx * 0.13) * Math.PI)) * (6 + jump * 14);
  ctx.save(); ctx.translate(x, y - b); ctx.scale(s, s);
  const fur = { mouse: '#b9b2c9', rabbit: '#efe7f5', giraffe: '#f2c45a', elephant: '#9db4d6', bear: '#8a6248', deer: '#c48a5a', raccoon: '#8c8a98', sheep: '#fbf7ee', lizard: '#6fcf7a', hippo: '#a58bd9' }[kind];
  const dim = (c) => darken(c, 0.38);
  ctx.globalAlpha = 1;
  // 어깨 + 목도리
  E(ctx, 0, 46, 48, 40, dim('#4a4f8a'));
  if (kind === 'giraffe') { ctx.fillStyle = dim(fur); ctx.fillRect(-10, -60, 20, 70); ctx.translate(0, -70); }
  poly(ctx, [[-30, 8], [30, 8], [28, 20], [-28, 20]], dim(scarf), true, 2);
  // 귀/특징
  const ears = {
    mouse: () => { E(ctx, -26, -26, 16, 16, dim(fur)); E(ctx, 26, -26, 16, 16, dim(fur)); },
    rabbit: () => { E(ctx, -12, -50, 7, 22, dim(fur), { rot: -0.15 }); E(ctx, 12, -50, 7, 22, dim(fur), { rot: 0.15 }); },
    giraffe: () => { ctx.fillStyle = dim('#d98a2b'); ctx.fillRect(-12, -46, 5, 16); ctx.fillRect(7, -46, 5, 16); },
    elephant: () => { E(ctx, -34, -6, 18, 22, dim(fur)); E(ctx, 34, -6, 18, 22, dim(fur)); },
    bear: () => { E(ctx, -22, -24, 9, 9, dim(fur)); E(ctx, 22, -24, 9, 9, dim(fur)); },
    deer: () => { ctx.strokeStyle = dim('#e9d2a8'); ctx.lineWidth = 4; for (const sg of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sg * 10, -26); ctx.lineTo(sg * 20, -52); ctx.moveTo(sg * 16, -40); ctx.lineTo(sg * 28, -46); ctx.stroke(); } },
    raccoon: () => { E(ctx, -20, -24, 9, 9, dim(fur)); E(ctx, 20, -24, 9, 9, dim(fur)); },
    sheep: () => { for (const [ex, ey] of [[-16, -24], [0, -30], [16, -24]]) E(ctx, ex, ey, 11, 11, dim(fur), { lw: 2 }); },
    lizard: () => { poly(ctx, [[-10, -26], [0, -38], [10, -26]], dim(fur)); },
    hippo: () => { E(ctx, -18, -24, 6, 6, dim(fur)); E(ctx, 18, -24, 6, 6, dim(fur)); },
  };
  ears[kind]();
  E(ctx, 0, -4, 28, 26, dim(fur));
  if (kind === 'raccoon') { E(ctx, -10, -6, 9, 6, dim('#2a2838'), { stroke: false }); E(ctx, 10, -6, 9, 6, dim('#2a2838'), { stroke: false }); }
  // 눈 (반짝)
  E(ctx, -9, -6, 3, 3.5, '#ffffff', { stroke: false }); E(ctx, 9, -6, 3, 3.5, '#ffffff', { stroke: false });
  // 응원봉
  if (glow) {
    ctx.strokeStyle = glow; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.globalAlpha = 0.95; ctx.beginPath(); ctx.moveTo(36, 34); ctx.lineTo(50 + Math.sin(beatPhase * TAU) * 8, -30 - jump * 10); ctx.stroke();
  }
  ctx.restore();
}
