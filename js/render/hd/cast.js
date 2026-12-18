// HD 캐릭터 캐스트: 몸(옷)·팔·다리·꼬리·소품을 부위별 이미지로 미리 만들고, 관절 각도로 조립한다.
// 포즈는 rig.js 와 같은 형식 { arms:{L:{a1,a2},R:{a1,a2}}, legs:{L,R}, bob, tilt, expr }
import { makeCanvas, volume, rim, softSpot, furStrands, furEdgeAuto, sampleCurve, tubeShape, tubeShading, along } from './hdkit.js';
import { SPECIES, buildHeads, scaleTexture, headOutline } from './species.js';
import { EXPRESSIONS } from './face.js';
import { buildDiva, drawDivaExpr } from './diva.js';

const N = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
const path = (fn) => (c) => { c.beginPath(); fn(c); };
const rgb = (s) => s.match(/\d+/g).map(Number);
const K = 0.36; // 화면 배율 보정: s=1 이면 키 약 200px (이전 캐릭터와 같은 크기)

function sprite(w, h, ox, oy, draw, S = 1) {
  const c = makeCanvas(w * S, h * S), ctx = c.getContext('2d');
  ctx.scale(S, S); ctx.translate(ox, oy); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  draw(ctx);
  return { c, w, h, ox, oy };
}
function lighten(hex, t) { const n = parseInt(hex.slice(1), 16), a = [(n >> 16) & 255, (n >> 8) & 255, n & 255]; return `rgb(${a.map((v) => Math.round(v + (255 - v) * t)).join(',')})`; }
function darken(hex, t) { const n = parseInt(hex.slice(1), 16), a = [(n >> 16) & 255, (n >> 8) & 255, n & 255]; return `rgb(${a.map((v) => Math.round(v * (1 - t))).join(',')})`; }
const fabric = (c) => [lighten(c, 0.35), c, darken(c, 0.45)];
function furCol(sp, alpha) {
  const L = rgb(sp.fur.light), D = rgb(sp.fur.dark);
  return (x, y, rr) => { const t = Math.max(0, Math.min(1, 0.55 - x * 0.006 + (rr - 0.5) * 0.35)); return `rgba(${L.map((v, i) => Math.round(D[i] + (v - D[i]) * t)).join(',')},${alpha})`; };
}

// ---------------- 옷감 질감 ----------------
function quilt(ctx, shape, [x0, y0, x1, y1], step = 24) {
  ctx.save(); shape(ctx); ctx.clip();
  for (let y = y0 + step; y < y1; y += step) {
    ctx.filter = 'blur(3px)'; ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(x0, y - step + 4, x1 - x0, step * 0.35);
    ctx.fillStyle = 'rgba(0,0,30,0.22)'; ctx.fillRect(x0, y - 5, x1 - x0, 6);
    ctx.filter = 'none'; ctx.strokeStyle = 'rgba(0,0,30,0.35)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x0, y); ctx.quadraticCurveTo((x0 + x1) / 2, y + 4, x1, y); ctx.stroke();
  }
  ctx.restore();
}
function knit(ctx, shape, [x0, y0, x1, y1], col = 'rgba(0,0,0,0.12)') {
  ctx.save(); shape(ctx); ctx.clip(); ctx.strokeStyle = col; ctx.lineWidth = 1.4;
  for (let y = y0; y < y1; y += 7) for (let x = x0; x < x1; x += 8) { ctx.beginPath(); ctx.moveTo(x - 3, y - 2); ctx.lineTo(x, y + 3); ctx.lineTo(x + 3, y - 2); ctx.stroke(); }
  ctx.restore();
}
function nordicBand(ctx, shape, y, [x0, x1], col = '#ffffff') {
  ctx.save(); shape(ctx); ctx.clip(); ctx.fillStyle = col;
  for (let x = x0; x < x1; x += 22) { // 눈꽃·하트 무늬 띠
    ctx.save(); ctx.translate(x, y); ctx.globalAlpha = 0.85;
    ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(4, 0); ctx.lineTo(0, 8); ctx.lineTo(-4, 0); ctx.closePath(); ctx.fill();
    ctx.fillRect(-8, -1.5, 16, 3); ctx.restore();
  }
  ctx.fillRect(x0, y - 14, x1 - x0, 2.5); ctx.fillRect(x0, y + 12, x1 - x0, 2.5);
  ctx.restore();
}

// ---------------- 몸통 ----------------
function torsoPath(C) {
  const w = C.torsoW, H = C.hipY, sw = C.shW;
  if (C.outfit.type === 'penguin') return path((c) => { c.moveTo(-sw * 0.7, 10); c.bezierCurveTo(-w * 1.25, 60, -w * 1.25, H, -w * 0.9, H + 30); c.quadraticCurveTo(0, H + 52, w * 0.9, H + 30); c.bezierCurveTo(w * 1.25, H, w * 1.25, 60, sw * 0.7, 10); c.quadraticCurveTo(0, -14, -sw * 0.7, 10); c.closePath(); });
  const hem = C.outfit.type === 'coat' ? H + 70 : C.outfit.type === 'poncho' ? H - 4 : H + 14;
  const hw = C.outfit.type === 'poncho' ? w * 1.6 : C.outfit.type === 'coat' ? w * 1.15 : w * 1.05;
  return path((c) => {
    c.moveTo(-18, -6); c.quadraticCurveTo(0, 2, 18, -6);
    c.bezierCurveTo(sw * 0.6, 8, sw, 14, sw + 6, 34);
    c.bezierCurveTo(w * 1.18, 80, hw, hem - 40, hw, hem - 6);
    c.quadraticCurveTo(0, hem + 12, -hw, hem - 6);
    c.bezierCurveTo(-hw, hem - 40, -w * 1.18, 80, -sw - 6, 34);
    c.bezierCurveTo(-sw, 14, -sw * 0.6, 8, -18, -6);
    c.closePath();
  });
}

function drawTorso(ctx, C) {
  const sp = SPECIES[C.species], O = C.outfit, B = [-C.shW - 20, -10, C.shW + 20, C.hipY + 80];
  const shape = torsoPath(C);
  if (O.type === 'penguin') {
    volume(ctx, shape, { base: sp.fur.base, bounds: B, shadows: [[C.torsoW * 0.6, C.hipY * 0.6, C.torsoW, C.hipY * 0.6, 'rgba(0,0,20,0.4)', 20]] });
    const belly = path((c) => c.ellipse(0, C.hipY * 0.6, C.torsoW * 0.78, C.hipY * 0.62, 0, 0, Math.PI * 2));
    volume(ctx, belly, { base: ['#ffffff', '#eef2fa', '#b8c2d8'], bounds: [-C.torsoW, 0, C.torsoW, C.hipY + 30], shadows: [[C.torsoW * 0.4, C.hipY * 0.8, C.torsoW * 0.5, C.hipY * 0.4, 'rgba(40,50,90,0.3)', 16]], lights: [[-C.torsoW * 0.3, C.hipY * 0.4, C.torsoW * 0.3, C.hipY * 0.3, 'rgba(255,255,255,0.8)', 14]] });
    furStrands(ctx, shape, { bounds: B, density: 14, len: [2, 4], width: [0.5, 1], flow: (x) => N(x * 0.01, 1), color: (x, y, r) => `rgba(${120 + r * 60},${130 + r * 60},${170 + r * 60},0.25)`, seed: 7 });
    rim(ctx, shape, { color: 'rgba(170,220,255,0.85)', dx: -7, dy: 2, blur: 2.5 });
  } else {
    volume(ctx, shape, {
      base: fabric(O.color), bounds: [B[0], B[1], B[2] * 0.6, B[3]],
      shadows: [[C.torsoW * 0.7, C.hipY * 0.6, C.torsoW * 0.7, C.hipY * 0.8, 'rgba(0,0,30,0.4)', 22]],
      lights: [[-C.torsoW * 0.5, C.hipY * 0.35, C.torsoW * 0.35, C.hipY * 0.35, 'rgba(255,255,255,0.45)', 16]],
    });
    if (O.type === 'puffer') quilt(ctx, shape, B, 26);
    if (O.type === 'sweater') { knit(ctx, shape, B); nordicBand(ctx, shape, 60, [B[0], B[2]], O.trim); }
    if (O.type === 'poncho') { // 지그재그 줄무늬 + 술
      ctx.save(); shape(ctx); ctx.clip();
      for (const [y, col] of [[70, O.trim], [100, O.color2], [130, O.trim]]) { ctx.fillStyle = col; ctx.beginPath(); for (let x = B[0]; x <= B[2]; x += 14) ctx.lineTo(x, y + ((x / 14) % 2 ? 8 : -8)); for (let x = B[2]; x >= B[0]; x -= 14) ctx.lineTo(x, y + 12 + ((x / 14) % 2 ? 8 : -8)); ctx.fill(); }
      ctx.restore();
      ctx.strokeStyle = O.trim; ctx.lineWidth = 3; const hw = C.torsoW * 1.6, hem = C.hipY - 4;
      for (let x = -hw + 6; x < hw; x += 7) { const y = hem - 2 + (1 - (x / hw) ** 2) * 10; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 1, y + 14); ctx.stroke(); }
    }
    if (O.type === 'coat') { // 단추 + 깃 + 벨트
      ctx.save(); shape(ctx); ctx.clip();
      ctx.fillStyle = darken(O.color, 0.25); ctx.beginPath(); ctx.moveTo(-18, -4); ctx.lineTo(-40, 60); ctx.lineTo(-6, 40); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.moveTo(18, -4); ctx.lineTo(40, 60); ctx.lineTo(6, 40); ctx.closePath(); ctx.fill();
      ctx.fillStyle = O.trim; ctx.fillRect(B[0], C.hipY - 10, B[2] - B[0], 14);
      for (const y of [50, 80, 112, 150]) { ctx.fillStyle = '#e9c46a'; ctx.beginPath(); ctx.arc(10, y, 4.5, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    }
    if (O.vest) { ctx.save(); shape(ctx); ctx.clip(); for (const y of [60, 84]) { ctx.filter = 'blur(4px)'; ctx.fillStyle = 'rgba(255,150,60,0.9)'; ctx.fillRect(B[0], y, B[2] - B[0], 8); ctx.filter = 'none'; ctx.fillStyle = '#ffd27a'; ctx.fillRect(B[0], y + 2, B[2] - B[0], 3); } ctx.restore(); }
    if (O.type !== 'poncho' && O.type !== 'sweater') { ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(0, C.hipY + (O.type === 'coat' ? 70 : 14)); ctx.stroke(); }
    rim(ctx, shape, { color: 'rgba(170,220,255,0.75)', dx: -7, dy: 2, blur: 2.5 });
    // 깃 (목 털이 살짝 보임)
    const neck = path((c) => c.ellipse(0, -2, 22, 12, 0, 0, Math.PI * 2));
    volume(ctx, neck, { base: sp.fur.base, bounds: [-22, -14, 22, 10] });
  }
  if (C.scarf) drawScarf(ctx, C);
}

function drawScarf(ctx, C) {
  const col = C.scarf, w = C.shW * 0.95;
  const wrap = path((c) => { c.moveTo(-w, 2); c.quadraticCurveTo(0, -18, w, 2); c.lineTo(w - 4, 26); c.quadraticCurveTo(0, 10, -w + 4, 26); c.closePath(); });
  const tail = path((c) => { c.moveTo(w * 0.15, 14); c.lineTo(w * 0.55, 14); c.lineTo(w * 0.62, 78); c.lineTo(w * 0.22, 82); c.closePath(); });
  for (const s of [tail, wrap]) {
    volume(ctx, s, { base: fabric(col), bounds: [-w, -18, w * 0.6, 84], shadows: [[w * 0.4, 20, w * 0.4, 10, 'rgba(0,0,30,0.35)', 8]] });
    knit(ctx, s, [-w, -20, w, 90], 'rgba(0,0,0,0.13)');
    ctx.save(); s(ctx); ctx.clip(); ctx.fillStyle = 'rgba(255,255,255,0.65)'; for (const y of [40, 56]) ctx.fillRect(-w, y, w * 2, 5); ctx.restore();
  }
  ctx.strokeStyle = col; ctx.lineWidth = 2.5; for (let x = w * 0.24; x < w * 0.62; x += 5) { ctx.beginPath(); ctx.moveTo(x, 80); ctx.lineTo(x + 1, 92); ctx.stroke(); }
}

// ---------------- 팔 · 다리 ----------------
function sleeve(ctx, len, w0, w1, color, C, { hand = null, fur = false } = {}) {
  const center = sampleCurve([[0, 0], [0, len * 0.5], [0, len]], 20);
  const wf = (u) => w0 + (w1 - w0) * u + Math.sin(u * Math.PI) * 3;
  const shape = path(tubeShape(center, wf));
  const sp = SPECIES[C.species];
  volume(ctx, shape, { base: fur ? sp.fur.base : fabric(color), bounds: [-w0, len / 2, w0 * 2.2, len / 2], paint: (c) => tubeShading(c, center, wf, { fade: true }) });
  if (fur) {
    furStrands(ctx, shape, { bounds: [-w0, -w0, w0, len + w0], density: 16, len: sp.fur.len ?? [3, 6], width: [0.6, 1.1], flow: () => N(0, 1), color: furCol(sp, 0.4), seed: len });
    furEdgeAuto(ctx, shape, { step: 3, len: [2, 5], width: [0.6, 1.1], per: 1, color: furCol(sp, 0.75), seed: len + 1 });
  } else if (C.outfit.type === 'puffer' || C.outfit.type === 'coat') {
    ctx.save(); shape(ctx); ctx.clip(); ctx.strokeStyle = 'rgba(0,0,30,0.3)'; ctx.lineWidth = 1.6;
    for (let y = 22; y < len - 6; y += 22) { ctx.beginPath(); ctx.moveTo(-w0, y); ctx.quadraticCurveTo(0, y + 5, w0, y); ctx.stroke(); }
    ctx.restore();
  } else knit(ctx, shape, [-w0, 0, w0, len]);
  rim(ctx, shape, { color: 'rgba(170,220,255,0.7)', dx: -5, dy: 0, blur: 2 });
  if (hand) hand(ctx, len);
}

function paw(ctx, C, len, { mitten = false } = {}) {
  const sp = SPECIES[C.species], H = len;
  const col = mitten ? C.mitten : null;
  const shape = path((c) => {
    c.moveTo(-12, H - 4); c.bezierCurveTo(-17, H + 6, -18, H + 20, -14, H + 30);
    if (mitten) { c.bezierCurveTo(-10, H + 40, 10, H + 40, 13, H + 30); }
    else { c.bezierCurveTo(-12, H + 38, -6, H + 40, -4, H + 34); c.bezierCurveTo(-3, H + 41, 4, H + 42, 5, H + 34); c.bezierCurveTo(7, H + 40, 13, H + 38, 13, H + 30); }
    c.bezierCurveTo(16, H + 26, 23, H + 20, 21, H + 12); c.bezierCurveTo(20, H + 6, 14, H + 6, 12, H + 10); c.lineTo(12, H - 4); c.closePath();
  });
  volume(ctx, shape, { base: mitten ? fabric(col) : (C.handBase || sp.fur.base), bounds: [-22, H + 18, 50, H + 18], shadows: [[8, H + 30, 10, 10, 'rgba(0,0,20,0.35)', 5]], lights: [[-6, H + 12, 7, 9, 'rgba(255,255,255,0.7)', 4]] });
  if (mitten) { knit(ctx, shape, [-20, H - 6, 24, H + 42]); ctx.fillStyle = lighten(col, 0.6); ctx.fillRect(-13, H - 4, 26, 8); }
  else if (sp.scales) scaleTexture(ctx, shape, [-20, H - 6, 24, H + 42], 4);
  else furStrands(ctx, shape, { bounds: [-20, H - 6, 24, H + 42], density: 20, len: [2, 4], width: [0.5, 1], flow: () => N(0, 1), color: furCol(sp, 0.4), seed: 5 });
  rim(ctx, shape, { color: 'rgba(170,220,255,0.7)', dx: -4, dy: 0, blur: 1.5 });
}

function boot(ctx, C, len) {
  const B = C.boots;
  if (B === 'feet') { // 펭귄 발
    for (const dx of [-8, 8]) { const s = path((c) => c.ellipse(dx * 1.6, len + 4, 15, 8, 0, 0, Math.PI * 2)); volume(ctx, s, { base: ['#ffc070', '#ff9a2e', '#b85a10'], bounds: [-30, len - 4, 30, len + 14] }); }
    return;
  }
  const s = path((c) => { c.moveTo(-20, len - 24); c.lineTo(20, len - 24); c.lineTo(22, len); c.bezierCurveTo(34, len + 2, 36, len + 20, 22, len + 22); c.lineTo(-22, len + 22); c.bezierCurveTo(-28, len + 22, -26, len, -22, len); c.closePath(); });
  volume(ctx, s, { base: fabric(B.color), bounds: [-26, len, 40, len], shadows: [[10, len + 16, 24, 8, 'rgba(0,0,20,0.4)', 5]], lights: [[-8, len - 10, 8, 10, 'rgba(255,255,255,0.5)', 5]] });
  ctx.fillStyle = darken(B.color, 0.5); ctx.fillRect(-23, len + 17, 52, 6);
  const trim = path((c) => c.ellipse(0, len - 24, 23, 8, 0, 0, Math.PI * 2));
  volume(ctx, trim, { base: ['#ffffff', '#f2ece0', '#c4b8a0'], bounds: [-23, len - 32, 23, len - 16] });
  furEdgeAuto(ctx, trim, { step: 2, len: [2, 5], width: [0.6, 1.1], per: 2, color: () => 'rgba(255,252,244,0.85)', seed: 9 });
}

// ---------------- 꼬리 ----------------
function drawTail(ctx, C) {
  const sp = SPECIES[C.species], T = C.tail;
  if (!T) return;
  let center, wf, opts = {};
  if (T === 'otter') { center = sampleCurve([[0, 0], [40, 40], [70, 100], [96, 140]], 40); wf = (u) => 34 * (1 - u * 0.8); }
  if (T === 'redpanda') { center = sampleCurve([[0, 0], [50, 10], [96, -30], [110, -96], [90, -150]], 50); wf = (u) => 54 * (1 - Math.max(0, u - 0.75) * 1.8) + Math.sin(u * Math.PI) * 10; opts = { fluff: 0.06, fluffFreq: 7 }; }
  if (T === 'chameleon') { center = sampleCurve([[0, 0], [60, 20], [100, 70], [90, 120], [56, 130], [44, 106], [60, 92]], 60); wf = (u) => 30 * (1 - u * 0.65); }
  if (T === 'alpaca') { const s = path((c) => c.arc(30, 10, 26, 0, Math.PI * 2)); volume(ctx, s, { base: sp.fur.base, bounds: [4, -16, 56, 36] }); furEdgeAuto(ctx, s, { step: 2, len: [4, 9], width: [0.7, 1.3], per: 3, tilt: 1, color: furCol(sp, 0.8), seed: 3 }); return; }
  if (T === 'beaver') {
    const s = path((c) => { c.save(); c.ellipse(52, 70, 28, 62, -0.5, 0, Math.PI * 2); c.restore(); });
    volume(ctx, s, { base: ['#6a5040', '#3e2a1e', '#1c120c'], bounds: [20, 10, 90, 130] });
    ctx.save(); s(ctx); ctx.clip(); ctx.strokeStyle = 'rgba(255,220,180,0.18)'; ctx.lineWidth = 1.4;
    for (let k = -120; k < 160; k += 9) { ctx.beginPath(); ctx.moveTo(k, 0); ctx.lineTo(k + 140, 140); ctx.stroke(); ctx.beginPath(); ctx.moveTo(k + 140, 0); ctx.lineTo(k, 140); ctx.stroke(); }
    ctx.restore(); rim(ctx, s, { color: 'rgba(170,220,255,0.6)', dx: -4, dy: 2, blur: 2 }); return;
  }
  if (!center) return;
  const shape = path(tubeShape(center, wf, opts));
  volume(ctx, shape, { base: sp.fur.base, bounds: [-20, -160, 140, 150], paint: (c) => tubeShading(c, center, wf, { side: -1 }) });
  if (T === 'redpanda') { // 줄무늬 고리
    ctx.save(); shape(ctx); ctx.clip();
    for (const [x, y, r] of along(center, [[0.22, 0], [0.42, 0], [0.62, 0], [0.82, 0]])) { ctx.save(); ctx.translate(x, y); ctx.rotate(r + Math.PI / 2); ctx.filter = 'blur(3px)'; ctx.fillStyle = 'rgba(110,40,16,0.85)'; ctx.fillRect(-14, -60, 22, 120); ctx.restore(); }
    ctx.restore();
  }
  if (sp.scales) scaleTexture(ctx, shape, [-20, -20, 140, 150], 5);
  else {
    const tflow = (x, y) => { let bi = 0, bd = 1e9; for (let i = 0; i < center.length; i += 2) { const d = (center[i][0] - x) ** 2 + (center[i][1] - y) ** 2; if (d < bd) { bd = d; bi = i; } } const j = Math.min(center.length - 1, bi + 1), i0 = Math.max(0, j - 2); return N(center[j][0] - center[i0][0], center[j][1] - center[i0][1]); };
    furStrands(ctx, shape, { bounds: [-30, -170, 150, 160], density: 14, len: sp.fur.len ?? [4, 8], width: [0.6, 1.2], flow: tflow, color: furCol(sp, 0.4), seed: 77 });
    furEdgeAuto(ctx, shape, { step: 3, len: T === 'redpanda' ? [5, 11] : [2, 5], width: [0.7, 1.3], per: 2, tilt: 0.7, color: furCol(sp, 0.75), seed: 78 });
  }
  rim(ctx, shape, { color: 'rgba(170,220,255,0.8)', dx: -6, dy: 3, blur: 2 });
}

// ---------------- 소품 ----------------
function trumpet(ctx) {
  const g = (y0, y1) => { const gg = ctx.createLinearGradient(0, y0, 0, y1); gg.addColorStop(0, '#fff3b0'); gg.addColorStop(0.5, '#f2b23e'); gg.addColorStop(1, '#8a5a10'); return gg; };
  ctx.fillStyle = g(-8, 8); ctx.beginPath(); ctx.roundRect(0, -5, 90, 10, 4); ctx.fill();
  ctx.beginPath(); ctx.moveTo(86, -6); ctx.quadraticCurveTo(110, -10, 126, -30); ctx.lineTo(126, 30); ctx.quadraticCurveTo(110, 10, 86, 6); ctx.closePath(); ctx.fillStyle = g(-30, 30); ctx.fill();
  ctx.fillStyle = '#c98a20'; for (const x of [30, 44, 58]) ctx.fillRect(x, -16, 6, 12);
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(4, -3); ctx.lineTo(84, -3); ctx.stroke();
}
function stick(ctx) { const g = ctx.createLinearGradient(-4, 0, 4, 0); g.addColorStop(0, '#c9a070'); g.addColorStop(0.5, '#fff0d0'); g.addColorStop(1, '#a07850'); ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(-4, -70, 8, 76, 4); ctx.fill(); }
function drum(ctx) {
  const shell = path((c) => c.roundRect(-110, -150, 220, 150, 20));
  volume(ctx, shell, { base: ['#ff7aa8', '#d93f7c', '#6a0f30'], bounds: [-110, -75, 160, -75], lights: [[-60, -100, 30, 50, 'rgba(255,255,255,0.4)', 14]] });
  const head = path((c) => c.ellipse(0, -75, 74, 70, 0, 0, Math.PI * 2));
  volume(ctx, head, { base: ['#ffffff', '#f2f4fa', '#b8c2d8'], bounds: [-74, -145, 74, -5], shadows: [[20, -50, 50, 40, 'rgba(0,0,40,0.25)', 14]] });
  ctx.save(); ctx.font = '700 34px "ZF Fredoka", sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#d93f7c'; ctx.fillText('ZOO', 0, -64); ctx.restore();
  ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 6; ctx.beginPath(); ctx.ellipse(0, -75, 74, 70, 0, 0, Math.PI * 2); ctx.stroke();
}
function deck(ctx) {
  const t = path((c) => c.roundRect(-150, -130, 300, 130, 14));
  volume(ctx, t, { base: ['#4a4f7a', '#2a2e4f', '#10122a'], bounds: [-150, -65, 200, -65] });
  ctx.fillStyle = '#ff4f7b'; ctx.fillRect(-150, -134, 300, 8);
  for (const x of [-80, 80]) { const p = path((c) => c.ellipse(x, -138, 56, 14, 0, 0, Math.PI * 2)); volume(ctx, p, { base: ['#3a3a4a', '#1a1a24', '#000'], bounds: [x - 56, -152, x + 56, -124] }); ctx.fillStyle = '#3ee8ff'; ctx.beginPath(); ctx.ellipse(x, -138, 14, 4, 0, 0, Math.PI * 2); ctx.fill(); }
  for (let i = 0; i < 10; i++) { ctx.fillStyle = ['#3ee8ff', '#ff4f7b', '#ffd23e', '#7dff9a'][i % 4]; ctx.fillRect(-120 + i * 24, -60, 14, 8); }
}

// ======================== 캐릭터 정의 ========================
const BASE = { shW: 58, torsoW: 54, hipY: 146, hipX: 27, upper: 80, lower: 74, armW: [32, 24], thigh: 76, shin: 70, legW: [38, 31], headS: 0.94, headUp: 58, size: 1.05 };
export const CHARS = {
  otter: { ...BASE, species: 'otter', outfit: { type: 'puffer', color: '#2ec4b6' }, scarf: '#ff5a6e', pants: '#34406b', boots: { color: '#ffd23e' }, tail: 'otter', hand: 'paw' },
  redpanda: { ...BASE, species: 'redpanda', outfit: { type: 'sweater', color: '#fff2dc', trim: '#c23c6a' }, scarf: '#ff7fbf', pants: '#5b3a8c', boots: { color: '#ffffff' }, tail: 'redpanda', hand: 'paw', handBase: ['#5a3020', '#3a1a10', '#1a0a06'] },
  beaver: { ...BASE, species: 'beaver', outfit: { type: 'puffer', color: '#ffc93c' }, scarf: '#3e7bff', pants: '#2f6b4f', boots: { color: '#ff5a6e' }, tail: 'beaver', hand: 'paw' },
  alpaca: { ...BASE, species: 'alpaca', outfit: { type: 'poncho', color: '#b48cff', color2: '#7dff9a', trim: '#ffd23e' }, pants: '#3a3f6a', boots: { color: '#ff9a3c' }, tail: 'alpaca', hand: 'mitten', mitten: '#7dff9a', headS: 0.98 },
  penguin: { ...BASE, species: 'penguin', outfit: { type: 'penguin' }, shW: 44, torsoW: 58, hipY: 170, hipX: 24, upper: 50, lower: 46, armW: [26, 16], thigh: 14, shin: 14, legW: [20, 18], boots: 'feet', scarf: '#ffd23e', hand: 'flipper', headS: 0.88, headUp: 44, size: 0.86 },
  dj: { ...BASE, species: 'chameleon', outfit: { type: 'puffer', color: '#3b3f66', vest: true }, pants: '#22243f', boots: { color: '#ffd23e' }, tail: 'chameleon', hand: 'paw', handBase: ['#9cf08a', '#3fbf5a', '#1a6a3a'], front: 'deck' },
  bear: { ...BASE, species: 'polarbear', outfit: { type: 'puffer', color: '#ff6a5a' }, scarf: '#ffffff', pants: '#3b3f66', boots: { color: '#22243f' }, hand: 'mitten', mitten: '#3e7bff', shW: 74, torsoW: 70, hipY: 170, hipX: 34, armW: [40, 30], legW: [44, 38], headS: 1.0, size: 1.12, props: { R: 'stick', L: 'stick' }, front: 'drum' },
  moose: { ...BASE, species: 'moose', outfit: { type: 'coat', color: '#1f8a70', trim: '#3b2a1c' }, scarf: '#ffd23e', pants: '#3b2a1c', boots: { color: '#22243f' }, hand: 'mitten', mitten: '#c23c6a', thigh: 88, shin: 84, headS: 0.92, headUp: 64, size: 1.1, props: { R: 'trumpet' } },
};
export const MASCOTS = ['otter', 'redpanda', 'beaver', 'alpaca'];

// ======================== 부위 만들기 ========================
const PARTS = {};
function buildChar(key) {
  const C = CHARS[key], sp = SPECIES[C.species];
  const fur = C.hand === 'flipper';
  const handFn = C.hand === 'flipper' ? null : (ctx, len) => paw(ctx, C, len, { mitten: C.hand === 'mitten' });
  const P = {
    heads: buildHeads(sp, 1),
    torso: sprite(C.shW * 2 + 120, C.hipY + 160, C.shW + 60, 40, (c) => drawTorso(c, C)),
    upper: sprite(80, C.upper + 50, 40, 25, (c) => sleeve(c, C.upper, C.armW[0], C.armW[1] + 4, C.outfit.color || '#888', C, { fur })),
    lower: sprite(80, C.lower + 80, 40, 20, (c) => sleeve(c, C.lower, C.armW[1] + 2, C.armW[1] - (fur ? 8 : 2), C.outfit.color || '#888', C, { fur, hand: handFn })),
    thigh: sprite(90, C.thigh + 50, 45, 25, (c) => { if (C.boots !== 'feet') sleeve(c, C.thigh, C.legW[0], C.legW[1], C.pants, C); }),
    shin: sprite(110, C.shin + 70, 55, 20, (c) => { if (C.boots !== 'feet') sleeve(c, C.shin, C.legW[1], C.legW[1] - 2, C.pants, C); boot(c, C, C.shin); }),
    tail: C.tail ? sprite(320, 360, 120, 190, (c) => drawTail(c, C)) : null,
    shadow: sprite(300, 60, 150, 30, (c) => { c.filter = 'blur(8px)'; c.fillStyle = 'rgba(20,30,70,0.35)'; c.beginPath(); c.ellipse(0, 0, 110, 16, 0, 0, Math.PI * 2); c.fill(); }),
  };
  if (C.props) for (const side of ['L', 'R']) if (C.props[side]) P['prop' + side] = sprite(160, 160, 30, 80, C.props[side] === 'trumpet' ? trumpet : stick);
  if (C.front) P.front = sprite(340, 220, 170, 190, C.front === 'drum' ? drum : deck);
  PARTS[key] = P;
}

/** 모든 캐릭터 준비 (비동기: 화면이 멈추지 않게 하나씩) */
let READY = false;
export function hdReady() { return READY; }
export async function buildAllHD(onProgress) {
  if (READY) return;
  const keys = Object.keys(CHARS);
  const tick = () => new Promise((r) => setTimeout(r, 0));
  for (let i = 0; i < keys.length; i++) { onProgress?.(i / (keys.length + 2), keys[i]); buildChar(keys[i]); await tick(); }
  onProgress?.((keys.length) / (keys.length + 2), 'diva'); buildDiva(); await tick();
  onProgress?.((keys.length + 1) / (keys.length + 2), 'crowd'); await buildCrowd(tick);
  READY = true;
  onProgress?.(1, 'done');
}

function place(ctx, sp, x, y, rot = 0, flip = 1) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(flip, 1);
  ctx.drawImage(sp.c, -sp.ox, -sp.oy, sp.w, sp.h);
  ctx.restore();
}

/** HD 캐릭터 그리기 (발 중심 = x,y / s = 1 이면 키 약 200px) */
export function drawHD(ctx, key, pose, x, y, s = 1, t = 0) {
  if (key === 'diva') return drawDivaExpr(ctx, pose, x, y, s * K * 0.92);
  const C = CHARS[key], P = PARTS[key];
  if (!P) return false;
  const k = s * K * C.size;
  const floor = C.hipY + C.thigh + C.shin + 22;
  ctx.save();
  ctx.translate(x, y - (pose.bob || 0) * s); ctx.scale(k, k);
  place(ctx, P.shadow, 0, 0);
  const ny = -floor;
  if (P.tail) place(ctx, P.tail, 20, ny + C.hipY - 10);
  // 다리 (무릎 들기: 허벅지가 옆으로 올라가고 정강이는 아래로)
  for (const side of ['L', 'R']) {
    const sg = side === 'L' ? -1 : 1, lift = pose.legs?.[side] || 0;
    const hx = sg * C.hipX, hy = ny + C.hipY;
    const a1 = lift * 1.3, a2 = lift * 0.12;
    const kx = hx + sg * Math.sin(a1) * C.thigh, ky = hy + Math.cos(a1) * C.thigh;
    place(ctx, P.shin, kx, ky, -sg * a2, sg);
    place(ctx, P.thigh, hx, hy, -sg * a1, sg);
  }
  place(ctx, P.torso, 0, ny);
  // 팔
  for (const side of ['L', 'R']) {
    const sg = side === 'L' ? -1 : 1, a = pose.arms[side];
    const shx = sg * (C.shW - 4), shy = ny + 30;
    const ex = shx + sg * Math.sin(a.a1) * C.upper, ey = shy + Math.cos(a.a1) * C.upper;
    place(ctx, P.lower, ex, ey, -sg * a.a2, sg);
    const pk = P['prop' + side];
    if (pk) { const hx = ex + sg * Math.sin(a.a2) * (C.lower + 18), hy = ey + Math.cos(a.a2) * (C.lower + 18); place(ctx, pk, hx, hy, CHARS[key].props[side] === 'trumpet' ? -sg * (a.a2 - 1.4) : -sg * a.a2 + Math.PI, sg); }
    place(ctx, P.upper, shx, shy, -sg * a.a1, sg);
  }
  // 머리 (표정)
  const head = P.heads[pose.expr || 'normal'] || P.heads.normal;
  ctx.save(); ctx.translate(0, ny - C.headUp); ctx.rotate(pose.tilt || 0); ctx.scale(C.headS, C.headS);
  ctx.drawImage(head.c, -head.ox, -head.oy, head.w, head.h);
  ctx.restore();
  if (P.front) place(ctx, P.front, 0, 0);
  ctx.restore();
  return true;
}

// ======================== 관객 (HD 머리 + 목도리, 역광으로 살짝 어둡게) ========================
const CROWD_SPECIES = {
  mouse: { fur: ['#d8d2e4', '#a49cb8', '#5a5270'], ears: { type: 'round', x: 80, y: -80, r: 40, inner: '#f2b8c8' }, muzzle: '#f4eef8', nose: '#ff8fa8' },
  rabbit: { fur: ['#ffffff', '#e4e0ea', '#a49eb4'], ears: { type: 'long', x: 34, y: -150, r: 52, inner: '#f8c4d2', rot: 0.12 }, muzzle: '#ffffff', nose: '#ff8fa8' },
  giraffe: { fur: ['#ffd77a', '#e8a83e', '#9a6418'], ears: { type: 'side', x: 86, y: -60, r: 24, inner: '#c98a40' }, muzzle: '#f2d8a8', nose: '#6a4020', ossicones: true },
  elephant: { fur: ['#c8d6ea', '#8ea4c4', '#4a5a7a'], ears: { type: 'round', x: 96, y: -10, r: 56, inner: '#e8b8c8' }, muzzle: '#a8b8d4', nose: null, trunk: true },
  brownbear: { fur: ['#a8784e', '#7a5032', '#3e2614'], ears: { type: 'round', x: 78, y: -78, r: 22, inner: '#5a3a20' }, muzzle: '#d9b48c', nose: '#1a0e08' },
  deer: { fur: ['#d9a06a', '#b07440', '#6a4020'], ears: { type: 'side', x: 88, y: -60, r: 28, inner: '#f2c8a0' }, muzzle: '#f4e4cc', nose: '#2a1810', antlers: true },
  raccoon: { fur: ['#c4c2d0', '#8c8a9c', '#3e3c4a'], ears: { type: 'round', x: 74, y: -82, r: 22, inner: '#2a2836' }, muzzle: '#f2f0f6', nose: '#1a1820', mask: true },
  sheep: { fur: ['#fffdf6', '#efe8d8', '#b8ae96'], ears: { type: 'side', x: 92, y: -30, r: 24, inner: '#f2c8b8' }, muzzle: '#f8f0e4', nose: '#c08090', wool: true },
  lizard: { fur: ['#a8f096', '#4fbf6a', '#1a6a3a'], ears: { type: 'none' }, muzzle: null, nose: null, scales: true },
  hippo: { fur: ['#c4b0ec', '#9a82d0', '#5a4490'], ears: { type: 'round', x: 72, y: -84, r: 14, inner: '#e8a8c8' }, muzzle: '#b8a4e4', nose: null, nostrils: true },
};
function crowdSpec(kind) {
  const d = CROWD_SPECIES[kind];
  const toRgb = (h) => { const n = parseInt(h.slice(1), 16); return `rgb(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255})`; };
  const sp = {
    fur: { base: d.fur, light: toRgb(d.fur[0]), dark: toRgb(d.fur[2]), len: [3, 6], density: 9, edge: [2, 5] },
    head: { w: 100, top: -96, chin: 96, cheekY: 10, jaw: 74 },
    ears: d.ears,
    face: { eyeDx: 40, eyeY: -18, eyeR: 19, iris: ['#0c0806', '#2a1a10', '#5a3a20'], mouthY: 50, mouthW: 30 },
  };
  if (d.muzzle) sp.muzzle = { y: 36, rx: 48, ry: 34, base: [d.muzzle, d.muzzle, d.fur[1]], light: toRgb(d.muzzle), dark: toRgb(d.fur[1]) };
  if (d.nose) sp.nose = { type: 'round', y: 20, w: 26, color: [d.nose, '#000000'] };
  if (d.scales) sp.scales = (c, s) => scaleTexture(c, s, [-110, -100, 110, 100], 8);
  if (d.mask) sp.patches = (c) => { c.save(); c.filter = 'blur(4px)'; c.fillStyle = '#2a2836'; c.beginPath(); c.ellipse(-40, -16, 34, 20, 0.2, 0, Math.PI * 2); c.ellipse(40, -16, 34, 20, -0.2, 0, Math.PI * 2); c.fill(); c.restore(); };
  const extras = [];
  if (d.trunk) extras.push((c) => { const s = path((cc) => { cc.moveTo(-18, 10); cc.quadraticCurveTo(-24, 80, 10, 110); cc.lineTo(26, 96); cc.quadraticCurveTo(4, 70, 18, 10); cc.closePath(); }); volume(c, s, { base: d.fur, bounds: [-24, 10, 26, 110] }); });
  if (d.nostrils) extras.push((c) => { c.fillStyle = '#4a3480'; for (const sg of [-1, 1]) { c.beginPath(); c.ellipse(sg * 16, 26, 5, 7, 0, 0, Math.PI * 2); c.fill(); } });
  if (d.ossicones) extras.push((c) => { for (const sg of [-1, 1]) { c.fillStyle = '#c98a40'; c.fillRect(sg * 26 - 5, -140, 10, 46); c.fillStyle = '#6a4020'; c.beginPath(); c.arc(sg * 26, -142, 10, 0, Math.PI * 2); c.fill(); } });
  if (d.antlers) extras.push((c) => { c.strokeStyle = '#f2e2c0'; c.lineWidth = 9; for (const sg of [-1, 1]) { c.beginPath(); c.moveTo(sg * 30, -84); c.lineTo(sg * 60, -150); c.moveTo(sg * 46, -118); c.lineTo(sg * 82, -128); c.moveTo(sg * 54, -138); c.lineTo(sg * 40, -168); c.stroke(); } });
  if (d.wool) extras.push((c) => { for (const [x, y, r] of [[-50, -84, 26], [0, -100, 30], [50, -84, 26], [-80, -40, 22], [80, -40, 22]]) { const s = path((cc) => cc.arc(x, y, r, 0, Math.PI * 2)); volume(c, s, { base: d.fur, bounds: [x - r, y - r, x + r, y + r] }); } });
  sp.extras = (c) => extras.forEach((f) => f(c));
  return sp;
}

export const CROWD_KINDS = Object.keys(CROWD_SPECIES);
const CROWD_SPRITES = {};
async function buildCrowd(tick) {
  for (const kind of CROWD_KINDS) {
    const heads = buildHeads(crowdSpec(kind), 0.5, ['happy', 'joy']);
    CROWD_SPRITES[kind] = heads;
    await tick?.();
  }
}
/** 관객 한 명 (머리 + 어깨 + 목도리 + 응원봉/휴대폰) 을 스프라이트로 만들기
 *  무대 조명을 등진 역광 실루엣: 전체를 어둡게 하고 윗 테두리에만 분홍 빛이 걸린다. */
const COATS = [['#4a2a7a', '#1e0c3a'], ['#2a3a7a', '#0e1440'], ['#6a2050', '#2a0820'], ['#204a60', '#0a1a2a']];
export function crowdSprite(kind, scarf, glow, expr = 'happy', phone = false) {
  const heads = CROWD_SPRITES[kind]; if (!heads) return null;
  const c = makeCanvas(170, 240), x = c.getContext('2d');
  x.translate(85, 150);
  const coat = COATS[(kind.length + scarf.length) % COATS.length];
  // 휴대폰을 든 팔 (머리 뒤로 올림)
  if (phone) { x.strokeStyle = coat[0]; x.lineWidth = 22; x.lineCap = 'round'; x.beginPath(); x.moveTo(40, 50); x.quadraticCurveTo(66, -6, 50, -66); x.stroke(); }
  // 어깨 (겨울 외투)
  x.save(); x.beginPath(); x.ellipse(0, 70, 58, 50, 0, 0, Math.PI * 2);
  const g = x.createLinearGradient(-58, 20, 58, 120); g.addColorStop(0, coat[0]); g.addColorStop(1, coat[1]); x.fillStyle = g; x.fill(); x.restore();
  if (kind === 'giraffe') { x.fillStyle = '#d99a40'; x.fillRect(-12, -40, 24, 80); x.translate(0, -50); }
  const h = heads[expr] || heads.happy;
  x.drawImage(h.c, -h.ox * 0.36, -h.oy * 0.36 - 10, h.w * 0.36, h.h * 0.36);
  if (kind === 'giraffe') x.translate(0, 50);
  // 목도리
  x.save(); x.beginPath(); x.moveTo(-40, 24); x.quadraticCurveTo(0, 10, 40, 24); x.lineTo(38, 40); x.quadraticCurveTo(0, 28, -38, 40); x.closePath(); x.fillStyle = scarf; x.fill(); x.restore();
  if (phone) { x.fillStyle = '#16121e'; x.beginPath(); x.roundRect(40, -96, 20, 32, 4); x.fill(); }
  // 역광: 어둡게 + 윗 테두리 분홍 림라이트
  x.setTransform(1, 0, 0, 1, 0, 0);
  const mask = makeCanvas(170, 240), m = mask.getContext('2d'); m.drawImage(c, 0, 0);
  x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(28,6,48,0.68)'; x.fillRect(0, 0, 170, 240);
  const rimC = makeCanvas(170, 240), r = rimC.getContext('2d');
  r.fillStyle = '#ff7ad8'; r.fillRect(0, 0, 170, 240);
  r.globalCompositeOperation = 'destination-in'; r.drawImage(mask, 0, 0);
  r.globalCompositeOperation = 'destination-out'; r.drawImage(mask, 3, 6);
  x.globalCompositeOperation = 'source-over'; x.globalAlpha = 0.9; x.drawImage(rimC, 0, 0); x.globalAlpha = 1;
  x.translate(85, 150);
  if (phone) { // 휴대폰 화면 불빛
    x.fillStyle = '#cfe8ff'; x.beginPath(); x.roundRect(42.5, -93, 15, 26, 2); x.fill();
    x.globalCompositeOperation = 'lighter'; x.fillStyle = 'rgba(160,220,255,0.28)'; x.beginPath(); x.arc(50, -80, 20, 0, Math.PI * 2); x.fill(); x.globalCompositeOperation = 'source-over';
  }
  if (glow) { x.strokeStyle = glow; x.lineWidth = 7; x.lineCap = 'round'; x.beginPath(); x.moveTo(-40, 40); x.lineTo(-56, -26); x.stroke(); x.globalAlpha = 0.35; x.lineWidth = 16; x.stroke(); x.globalAlpha = 1; }
  return c;
}

/** 작은 쥐 댄서 (v: 옷 종류 0~3, pose: 0 만세 / 1 한 손) — 80x124 */
const MICE_CACHE = {};
export function mouseDancer(v, pose) {
  const key = v * 2 + pose;
  if (MICE_CACHE[key]) return MICE_CACHE[key];
  const heads = CROWD_SPRITES.mouse; if (!heads) return null;
  const c = makeCanvas(160, 248), x = c.getContext('2d');
  x.scale(2, 2); x.translate(40, 124); x.lineCap = 'round'; x.lineJoin = 'round';
  const suit = [['#2a2040', '#ffffff'], ['#5a7ad8', null], ['#ff5fa8', null], ['#2a2040', '#ffd23e']][v];
  // 꼬리
  x.strokeStyle = '#8a7aa0'; x.lineWidth = 2.4; x.beginPath(); x.moveTo(6, -22); x.quadraticCurveTo(34, -14, 30, -40); x.quadraticCurveTo(28, -52, 36, -56); x.stroke();
  // 다리
  x.strokeStyle = '#2a2040'; x.lineWidth = 6; x.beginPath(); x.moveTo(-5, -26); x.lineTo(-7, -4); x.moveTo(5, -26); x.lineTo(8, -4); x.stroke();
  x.fillStyle = '#1a1424'; x.beginPath(); x.ellipse(-8, -3, 6, 3, 0, 0, Math.PI * 2); x.ellipse(9, -3, 6, 3, 0, 0, Math.PI * 2); x.fill();
  // 팔
  x.strokeStyle = suit[0]; x.lineWidth = 6;
  const arms = pose === 0 ? [[-10, -50, -22, -76], [10, -50, 22, -76]] : [[-10, -50, -24, -74], [10, -50, 20, -34]];
  for (const [ax, ay, bx, by] of arms) { x.beginPath(); x.moveTo(ax, ay); x.lineTo(bx, by); x.stroke(); x.fillStyle = '#d8d0e4'; x.beginPath(); x.arc(bx, by, 3.6, 0, Math.PI * 2); x.fill(); }
  // 몸 (턱시도 · 드레스)
  x.fillStyle = suit[0];
  if (suit[1]) { x.beginPath(); x.roundRect(-12, -58, 24, 36, 8); x.fill(); x.fillStyle = suit[1]; x.beginPath(); x.moveTo(-4, -57); x.lineTo(4, -57); x.lineTo(0, -36); x.closePath(); x.fill(); x.fillStyle = '#ff3f7a'; x.fillRect(-4, -57, 8, 3); }
  else { x.beginPath(); x.moveTo(-9, -58); x.lineTo(9, -58); x.lineTo(18, -16); x.quadraticCurveTo(0, -10, -18, -16); x.closePath(); x.fill(); x.fillStyle = 'rgba(255,255,255,0.35)'; x.fillRect(-8, -50, 3, 30); }
  const h = heads.joy || heads.happy;
  x.drawImage(h.c, -h.ox * 0.2, -h.oy * 0.2 - 70, h.w * 0.2, h.h * 0.2);
  MICE_CACHE[key] = c;
  return c;
}
