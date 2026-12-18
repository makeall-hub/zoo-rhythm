// 앞줄 관객: 무대를 바라보는 뒷모습 (얼굴 대신 뒤통수·귀·모자, 손을 흔들고 휴대폰·응원봉을 든다)
// 사람마다 팔 동작 3장을 미리 그려 두고, 박자에 맞춰 장을 바꿔 가며 춤추게 한다.
import { makeCanvas, volume, furEdgeAuto } from './hdkit.js';

const TAU = Math.PI * 2;
const SW = 250, SH = 300, OX = 125, OY = 205; // 스프라이트 크기와 기준점 (어깨 중심 아래)
export const CROWD_SPRITE = { w: SW, h: SH, ox: OX, oy: OY };

const P = (fn) => (c) => { c.beginPath(); fn(c); };
function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function shade(h, t) { const [r, g, b] = hexRgb(h); const f = (v) => Math.round(t > 0 ? v + (255 - v) * t : v * (1 + t)); return `rgb(${f(r)},${f(g)},${f(b)})`; }
const tri = (h) => [shade(h, 0.25), h, shade(h, -0.45)];

// 종별 뒷모습: 털색, 머리 크기, 귀
export const BACK_KINDS = {
  mouse: { fur: '#a49cb8', r: 36, ears: 'roundBig' },
  rabbit: { fur: '#e4e0ea', r: 37, ears: 'long' },
  giraffe: { fur: '#e8a83e', r: 30, ears: 'side', neck: true },
  elephant: { fur: '#8ea4c4', r: 47, ears: 'flap' },
  brownbear: { fur: '#7a5032', r: 43, ears: 'round' },
  deer: { fur: '#b07440', r: 35, ears: 'side', antlers: true },
  raccoon: { fur: '#8c8a9c', r: 39, ears: 'round', darkTips: true },
  sheep: { fur: '#efe8d8', r: 40, ears: 'side', wool: true },
  lizard: { fur: '#4fbf6a', r: 37, ears: 'none', crest: true },
  hippo: { fur: '#9a82d0', r: 48, ears: 'tiny', wide: true },
};
export const BACK_KIND_NAMES = Object.keys(BACK_KINDS);

// ---------------- 머리 (뒷모습) ----------------
function drawHeadBack(x, K, hat, seed) {
  const r = K.r, hy = K.neck ? -96 : -34;
  const base = tri(K.fur), furC = (a) => () => `rgba(${hexRgb(shade(K.fur, 0.15)).join(',')},${a})`;
  if (K.neck) { // 기린 목
    const neck = P((c) => { c.moveTo(-15, 30); c.lineTo(-12, hy + 10); c.lineTo(12, hy + 10); c.lineTo(15, 30); c.closePath(); });
    volume(x, neck, { base, bounds: [-15, hy, 15, 30] });
    x.fillStyle = 'rgba(120,70,20,0.55)'; for (const [px, py, pr] of [[-5, -20, 6], [6, -46, 5], [-4, -70, 5], [5, 6, 6]]) { x.beginPath(); x.ellipse(px, py, pr, pr * 0.8, 0.4, 0, TAU); x.fill(); }
  }
  // 귀 (머리보다 먼저: 머리가 귀 아래쪽을 덮음)
  const ear = (ex, ey, rx, ry, rot, col = base) => { const s = P((c) => c.ellipse(ex, ey, rx, ry, rot, 0, TAU)); volume(x, s, { base: col, bounds: [ex - rx, ey - ry, ex + rx, ey + ry] }); return s; };
  for (const sg of [-1, 1]) {
    if (K.ears === 'roundBig') ear(sg * r * 0.95, hy - r * 0.75, r * 0.72, r * 0.7, 0);
    if (K.ears === 'round') { ear(sg * r * 0.74, hy - r * 0.78, r * 0.34, r * 0.32, 0); if (K.darkTips) { x.fillStyle = 'rgba(30,28,40,0.75)'; x.beginPath(); x.ellipse(sg * r * 0.74, hy - r * 0.9, r * 0.22, r * 0.16, 0, 0, TAU); x.fill(); } }
    if (K.ears === 'long') { const e = ear(sg * 15, hy - r * 1.75, 12, 44, sg * 0.12); furEdgeAuto(x, e, { step: 3, len: [1, 3], width: [0.6, 1], per: 1, color: furC(0.7), seed: seed + sg }); }
    if (K.ears === 'side') ear(sg * (r + 8), hy - r * 0.35, 17, 9, sg * -0.35);
    if (K.ears === 'flap') ear(sg * (r * 0.92), hy + 4, r * 0.62, r * 0.78, sg * 0.15, tri(shade(K.fur, -0.08)));
    if (K.ears === 'tiny') ear(sg * r * 0.6, hy - r * 0.86, 9, 8, 0);
  }
  if (K.antlers) {
    x.strokeStyle = '#efdcb4'; x.lineWidth = 6; x.lineCap = 'round';
    for (const sg of [-1, 1]) { x.beginPath(); x.moveTo(sg * 14, hy - r * 0.8); x.lineTo(sg * 34, hy - r * 2.1); x.moveTo(sg * 24, hy - r * 1.45); x.lineTo(sg * 52, hy - r * 1.7); x.moveTo(sg * 31, hy - r * 1.9); x.lineTo(sg * 20, hy - r * 2.45); x.stroke(); }
  }
  if (K.neck) for (const sg of [-1, 1]) { x.fillStyle = '#c98a40'; x.fillRect(sg * 11 - 4, hy - r * 1.55, 8, 22); x.fillStyle = '#6a4020'; x.beginPath(); x.arc(sg * 11, hy - r * 1.6, 7, 0, TAU); x.fill(); }
  // 뒤통수
  const head = K.wool ? P((c) => { for (const [px, py, pr] of [[0, 0, 1], [-0.55, -0.4, 0.55], [0.55, -0.4, 0.55], [0, -0.7, 0.55], [-0.7, 0.2, 0.5], [0.7, 0.2, 0.5]]) { c.moveTo(px * r + pr * r, hy + py * r); c.arc(px * r, hy + py * r, pr * r, 0, TAU); } })
    : P((c) => c.ellipse(0, hy, K.wide ? r * 1.1 : r, r * 0.95, 0, 0, TAU));
  volume(x, head, {
    base, bounds: [-r, hy - r, r, hy + r],
    shadows: [[0, hy + r * 0.8, r * 0.9, r * 0.45, 'rgba(20,0,40,0.55)', 10]],
    lights: [[-r * 0.3, hy - r * 0.55, r * 0.5, r * 0.3, 'rgba(255,220,255,0.45)', 8]],
  });
  if (K.crest) { x.fillStyle = shade(K.fur, -0.3); for (let i = -2; i <= 2; i++) { x.beginPath(); x.moveTo(i * 12 - 6, hy - r * 0.8 + Math.abs(i) * 4); x.lineTo(i * 12, hy - r * 1.15 + Math.abs(i) * 5); x.lineTo(i * 12 + 6, hy - r * 0.8 + Math.abs(i) * 4); x.fill(); } x.fillStyle = 'rgba(0,40,10,0.25)'; for (let i = 0; i < 30; i++) { const a = i * 2.4, d = (i % 7) / 7 * r * 0.8; x.beginPath(); x.arc(Math.cos(a) * d, hy + Math.sin(a) * d, 3, 0, TAU); x.fill(); } }
  else furEdgeAuto(x, head, { step: 3, len: K.wool ? [2, 4] : [1.5, 3.2], width: [0.6, 1], per: 1, tilt: 0.4, color: furC(0.6), seed });
  // 모자 · 머리띠
  if (hat === 'beanie') {
    const col = ['#ff5fa8', '#3e7bff', '#ffd23e', '#7dff9a'][seed % 4];
    const b = P((c) => { c.ellipse(0, hy - r * 0.3, r * 1.02, r * 0.85, 0, Math.PI, 0); c.closePath(); });
    volume(x, b, { base: tri(col), bounds: [-r, hy - r * 1.2, r, hy - r * 0.3] });
    x.fillStyle = shade(col, 0.35); x.fillRect(-r * 1.04, hy - r * 0.42, r * 2.08, 12);
    x.strokeStyle = 'rgba(0,0,0,0.15)'; x.lineWidth = 2; for (let k = -r; k < r; k += 7) { x.beginPath(); x.moveTo(k, hy - r * 0.42); x.lineTo(k, hy - r * 0.3); x.stroke(); }
    x.fillStyle = '#ffffff'; x.beginPath(); x.arc(0, hy - r * 1.2, 11, 0, TAU); x.fill();
  }
  if (hat === 'party') {
    const col = ['#3ef0e0', '#ff5fa8', '#b98cff'][seed % 3];
    x.fillStyle = col; x.beginPath(); x.moveTo(-r * 0.45, hy - r * 0.75); x.lineTo(r * 0.1, hy - r * 1.9); x.lineTo(r * 0.5, hy - r * 0.7); x.closePath(); x.fill();
    x.fillStyle = 'rgba(255,255,255,0.7)'; for (let k = 0; k < 3; k++) { x.beginPath(); x.arc(-r * 0.15 + k * r * 0.1, hy - r * (0.95 + k * 0.28), 3, 0, TAU); x.fill(); }
  }
  return hy;
}

// ---------------- 팔 ----------------
// a1: 어깨→팔꿈치 각도, a2: 팔꿈치→손 각도 (0 = 아래, π = 위, 양수 = 바깥쪽)
function arm(x, sg, a1, a2, coat, hand) {
  const sx = sg * 46, sy = 22, L1 = 52, L2 = 50;
  const ex = sx + sg * Math.sin(a1) * L1, ey = sy + Math.cos(a1) * L1;
  const hx = ex + sg * Math.sin(a2) * L2, hy = ey + Math.cos(a2) * L2;
  x.lineCap = 'round'; x.lineJoin = 'round';
  x.strokeStyle = shade(coat, -0.25); x.lineWidth = 22; x.beginPath(); x.moveTo(sx, sy); x.lineTo(ex, ey); x.lineTo(hx, hy); x.stroke();
  x.strokeStyle = coat; x.lineWidth = 16; x.beginPath(); x.moveTo(sx, sy); x.lineTo(ex, ey); x.lineTo(hx, hy); x.stroke();
  x.fillStyle = hand; x.beginPath(); x.arc(hx, hy, 11, 0, TAU); x.fill();
  return [hx, hy];
}
const UP = (spread, bend = 0.25) => [Math.PI - spread, Math.PI - spread + bend];
const DOWN = [0.18, 0.1];
// 동작별 3장: [왼팔, 오른팔, 소품 각도]
const HOLDS = {
  wave: [[UP(0.55), UP(0.35, 0.1)], [UP(0.35, 0.1), UP(0.55)], [DOWN, UP(0.5, 0.6)]],
  clap: [[UP(0.15, -0.35), UP(0.15, -0.35)], [UP(0.5, 0.1), UP(0.5, 0.1)], [UP(0.15, -0.35), UP(0.15, -0.35)]],
  pump: [[DOWN, UP(0.15, 0)], [DOWN, [2.2, 3.0]], [DOWN, UP(0.15, 0)]],
  stick: [[DOWN, UP(0.45, 0.05)], [DOWN, UP(0.2, -0.05)], [DOWN, UP(0.7, 0.35)]],
  phone: [[UP(0.1, -0.45), UP(0.1, -0.45)], [UP(0.12, -0.45), UP(0.08, -0.45)], [UP(0.1, -0.45), UP(0.1, -0.45)]],
};
export const HOLD_NAMES = Object.keys(HOLDS);

/**
 * 관객 한 명의 뒷모습 3장 만들기
 * p: { kind, coat, scarf, hat: null|'beanie'|'party'|'glow', hold, stick, seed }
 */
export function buildBackFrames(p) {
  const K = BACK_KINDS[p.kind];
  // 머리는 한 번만 (털 질감 포함)
  const headC = makeCanvas(SW, SH), hx = headC.getContext('2d'); hx.translate(OX, OY);
  const hy = drawHeadBack(hx, K, p.hat === 'glow' ? null : p.hat, p.seed);
  const handCol = K.fur;
  return HOLDS[p.hold].map(([L, R]) => {
    const c = makeCanvas(SW, SH), x = c.getContext('2d');
    x.translate(OX, OY);
    const hL = arm(x, -1, L[0], L[1], p.coat, handCol);
    const hR = arm(x, 1, R[0], R[1], p.coat, handCol);
    // 몸 (외투 뒷모습: 어깨 + 모자 달린 후드 + 등 솔기)
    const body = P((cc) => { cc.moveTo(-64, 110); cc.bezierCurveTo(-68, 40, -50, 14, 0, 12); cc.bezierCurveTo(50, 14, 68, 40, 64, 110); cc.closePath(); });
    volume(x, body, { base: tri(p.coat), bounds: [-64, 10, 64, 110], shadows: [[0, 90, 50, 30, 'rgba(10,0,30,0.4)', 14]] });
    const collar = P((cc) => { cc.moveTo(-34, 22); cc.quadraticCurveTo(0, 4, 34, 22); cc.quadraticCurveTo(0, 30, -34, 22); cc.closePath(); });
    volume(x, collar, { base: tri(shade(p.coat, 0.2)), bounds: [-34, 8, 34, 30] });
    x.strokeStyle = 'rgba(0,0,0,0.25)'; x.lineWidth = 2; x.beginPath(); x.moveTo(0, 44); x.lineTo(0, 110); x.stroke();
    // 목도리: 목에 두르고 매듭 꼬리가 등으로
    if (p.scarf) {
      x.fillStyle = p.scarf; x.beginPath(); x.moveTo(-30, 6); x.quadraticCurveTo(0, -4, 30, 6); x.lineTo(28, 20); x.quadraticCurveTo(0, 12, -28, 20); x.closePath(); x.fill();
      x.beginPath(); x.moveTo(10, 16); x.lineTo(24, 16); x.lineTo(30, 64); x.lineTo(16, 66); x.closePath(); x.fill();
      x.fillStyle = 'rgba(255,255,255,0.5)'; x.fillRect(17, 50, 12, 4);
    }
    x.drawImage(headC, -OX, -OY);
    // 역광: 전체를 살짝 어둡게 + 윗 테두리에 분홍 빛, 옆에 청록 빛
    x.setTransform(1, 0, 0, 1, 0, 0);
    const mask = makeCanvas(SW, SH), m = mask.getContext('2d'); m.drawImage(c, 0, 0);
    x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(30,8,52,0.42)'; x.fillRect(0, 0, SW, SH);
    for (const [col, dx, dy, a] of [['#ff7ad8', 0, 5, 0.95], ['#5ae8ff', -4, 1, 0.5]]) {
      const rc = makeCanvas(SW, SH), r = rc.getContext('2d');
      r.fillStyle = col; r.fillRect(0, 0, SW, SH);
      r.globalCompositeOperation = 'destination-in'; r.drawImage(mask, 0, 0);
      r.globalCompositeOperation = 'destination-out'; r.drawImage(mask, dx, dy);
      x.globalCompositeOperation = 'source-over'; x.globalAlpha = a; x.drawImage(rc, 0, 0); x.globalAlpha = 1;
    }
    x.translate(OX, OY);
    // 빛나는 소품은 어둡게 하지 않음
    if (p.hold === 'phone') { // 무대를 찍는 휴대폰: 화면에 분홍 무대가 비침
      const px = (hL[0] + hR[0]) / 2, py = (hL[1] + hR[1]) / 2 - 18;
      x.fillStyle = '#111'; x.beginPath(); x.roundRect(px - 13, py - 21, 26, 40, 4); x.fill();
      const g = x.createLinearGradient(0, py - 18, 0, py + 16); g.addColorStop(0, '#3a1a6a'); g.addColorStop(0.6, '#ff6ac8'); g.addColorStop(1, '#ffd0f0');
      x.fillStyle = g; x.fillRect(px - 10, py - 18, 20, 34);
      x.fillStyle = '#ffffff'; x.beginPath(); x.arc(px, py + 4, 3, 0, TAU); x.fill();
      x.globalCompositeOperation = 'lighter'; x.fillStyle = 'rgba(255,120,210,0.25)'; x.beginPath(); x.arc(px, py, 28, 0, TAU); x.fill(); x.globalCompositeOperation = 'source-over';
    }
    if (p.hold === 'stick') { // 응원봉
      const ang = Math.atan2(hR[1] - 30, hR[0] - 46) + Math.PI / 2;
      x.save(); x.translate(hR[0], hR[1]); x.rotate(ang - Math.PI); x.lineCap = 'round';
      x.globalAlpha = 0.35; x.strokeStyle = p.stick; x.lineWidth = 18; x.beginPath(); x.moveTo(0, -6); x.lineTo(0, -58); x.stroke();
      x.globalAlpha = 1; x.lineWidth = 8; x.beginPath(); x.moveTo(0, -6); x.lineTo(0, -58); x.stroke();
      x.strokeStyle = '#ffffff'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, -10); x.lineTo(0, -54); x.stroke();
      x.restore();
    }
    if (p.hat === 'glow') { // 반짝이 머리띠 (스프링 끝에 별)
      const r = K.r;
      x.strokeStyle = '#ffffff'; x.lineWidth = 3; x.beginPath(); x.ellipse(0, hy - r * 0.2, r * 1.0, r * 0.9, 0, Math.PI * 1.1, Math.PI * 1.9); x.stroke();
      for (const sg of [-1, 1]) {
        const tx = sg * r * 0.55, ty = hy - r * 1.55;
        x.lineWidth = 2; x.beginPath(); x.moveTo(sg * r * 0.4, hy - r * 0.95); x.quadraticCurveTo(sg * r * 0.7, hy - r * 1.25, tx, ty); x.stroke();
        x.globalCompositeOperation = 'lighter'; x.fillStyle = 'rgba(255,220,120,0.4)'; x.beginPath(); x.arc(tx, ty, 13, 0, TAU); x.fill(); x.globalCompositeOperation = 'source-over';
        x.fillStyle = '#ffe680'; x.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, rr = k % 2 ? 3.5 : 8; x.lineTo(tx + Math.cos(a) * rr, ty + Math.sin(a) * rr); } x.closePath(); x.fill();
      }
    }
    return c;
  });
}
