// 종(種)별 머리 정의 + 공통 '털 머리' 생성기
// 머리 바탕(털·귀·주둥이·코·장식)은 한 번만 그리고, 표정은 face.js 로 덧그려 표정별 이미지를 만든다.
import { makeCanvas, volume, rim, softSpot, furStrands, furEdgeAuto } from './hdkit.js';
import { drawExpression, roundEye, mouthShape, EXPRESSIONS } from './face.js';

const N = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
const path = (fn) => (c) => { c.beginPath(); fn(c); };
const rgb = (s) => s.match(/\d+/g).map(Number);

/** 둥근 동물 머리 윤곽 */
export function headOutline({ w, top, chin, cheekY = 10, jaw = 70, tufts = false }) {
  return (c) => {
    c.moveTo(0, top);
    c.bezierCurveTo(w * 0.62, top, w, top * 0.62, w, cheekY);
    if (tufts) { c.lineTo(w + 12, cheekY + 18); c.lineTo(w - 4, cheekY + 22); c.lineTo(w + 6, cheekY + 38); c.lineTo(w - 12, cheekY + 40); }
    c.bezierCurveTo(w * 0.98, cheekY + (chin - cheekY) * 0.6, jaw, chin, 0, chin);
    c.bezierCurveTo(-jaw, chin, -w * 0.98, cheekY + (chin - cheekY) * 0.6, tufts ? -w + 12 : -w, tufts ? cheekY + 40 : cheekY);
    if (tufts) { c.lineTo(-w - 6, cheekY + 38); c.lineTo(-w + 4, cheekY + 22); c.lineTo(-w - 12, cheekY + 18); c.lineTo(-w, cheekY); }
    c.bezierCurveTo(-w, top * 0.62, -w * 0.62, top, 0, top);
    c.closePath();
  };
}

/** 털 색 함수: 영역(무늬)별 색 + 왼쪽 위 조명 */
function strandColor(sp, alpha) {
  const L = rgb(sp.fur.light), D = rgb(sp.fur.dark);
  const regs = (sp.regions || []).map((r) => ({ ...r, L: rgb(r.light), D: rgb(r.dark) }));
  return (x, y, rr) => {
    let a = L, b = D;
    for (const r of regs) if (r.test(x, y)) { a = r.L; b = r.D; break; }
    const t = Math.max(0, Math.min(1, 0.58 - x * 0.0035 - y * 0.0035 + (rr - 0.5) * 0.3));
    return `rgba(${a.map((v, i) => Math.round(b[i] + (v - b[i]) * t)).join(',')},${alpha})`;
  };
}

function ear(ctx, sp, sg) {
  const e = sp.ears; if (!e || e.type === 'none') return;
  let shape;
  if (e.type === 'round') shape = path((c) => c.ellipse(sg * e.x, e.y, e.r, e.r * 0.92, 0, 0, Math.PI * 2));
  else if (e.type === 'pointy') shape = path((c) => { c.moveTo(sg * (e.x - e.r * 0.9), e.y + e.r * 0.6); c.quadraticCurveTo(sg * (e.x - e.r * 0.2), e.y - e.r * 1.5, sg * (e.x + e.r * 0.7), e.y - e.r * 1.1); c.quadraticCurveTo(sg * (e.x + e.r * 1.05), e.y, sg * (e.x + e.r * 0.6), e.y + e.r * 0.7); c.closePath(); });
  else if (e.type === 'long') shape = path((c) => c.ellipse(sg * e.x, e.y, e.r * 0.45, e.r * 1.25, sg * (e.rot ?? 0.35), 0, Math.PI * 2));
  else if (e.type === 'side') shape = path((c) => c.ellipse(sg * e.x, e.y, e.r * 1.25, e.r * 0.5, sg * (e.rot ?? -0.4), 0, Math.PI * 2));
  volume(ctx, shape, { base: sp.fur.base, bounds: [-160, -200, 160, 0], shadows: [[sg * e.x + sg * 6, e.y + 10, e.r, e.r * 0.6, 'rgba(40,30,40,0.35)', 6]] });
  if (e.inner) {
    ctx.save(); shape(ctx); ctx.clip();
    ctx.fillStyle = e.inner; ctx.filter = 'blur(2px)'; ctx.beginPath();
    if (e.type === 'round') ctx.ellipse(sg * e.x - sg * 2, e.y + 3, e.r * 0.55, e.r * 0.5, 0, 0, Math.PI * 2);
    else if (e.type === 'pointy') ctx.ellipse(sg * e.x, e.y - e.r * 0.1, e.r * 0.42, e.r * 0.75, sg * 0.35, 0, Math.PI * 2);
    else ctx.ellipse(sg * e.x, e.y, e.r * 0.25, e.r * 0.9, sg * (e.rot ?? 0.35), 0, Math.PI * 2);
    ctx.fill(); ctx.restore();
  }
  furStrands(ctx, shape, { bounds: [sg > 0 ? 0 : -170, -220, sg > 0 ? 170 : 0, 20], density: 12, len: [3, 6], width: [0.6, 1.1], flow: () => N(sg * 0.3, -1), color: strandColor(sp, 0.35), seed: 9 + sg });
  furEdgeAuto(ctx, shape, { step: 3, len: [2, 5], width: [0.6, 1.1], per: 1, color: strandColor(sp, 0.7), seed: 19 + sg });
  rim(ctx, shape, { color: 'rgba(170,220,255,0.8)', dx: -5, dy: 3, blur: 2 });
  if (e.edge) { ctx.save(); shape(ctx); ctx.clip(); ctx.lineWidth = 6; ctx.strokeStyle = e.edge; shape(ctx); ctx.stroke(); ctx.restore(); }
}

/** 머리 바탕 그리기 (표정 제외) */
export function drawHeadBase(ctx, sp) {
  sp.behind?.(ctx);
  for (const sg of [-1, 1]) ear(ctx, sp, sg);
  const shape = path(headOutline(sp.head));
  const H = sp.head;
  volume(ctx, shape, {
    base: sp.fur.base, bounds: [-H.w, H.top, H.w, H.chin],
    shadows: [[H.w * 0.55, H.chin * 0.6, H.w, H.chin * 0.7, 'rgba(40,30,60,0.38)', 26], [0, H.chin, H.w, 26, 'rgba(30,20,40,0.45)', 14]],
    lights: [[-H.w * 0.35, H.top * 0.6, H.w * 0.6, -H.top * 0.4, 'rgba(255,255,255,0.55)', 24]],
    paint: (c) => sp.patches?.(c),
  });
  if (sp.scales) sp.scales(ctx, shape);
  else {
    furStrands(ctx, shape, { bounds: [-H.w - 10, H.top - 10, H.w + 10, H.chin + 10], density: sp.fur.density ?? 14, len: sp.fur.len ?? [5, 9], width: [0.6, 1.2], flow: sp.flow || ((x, y) => N(x, y - (sp.flowY ?? 14) + (y > 30 ? 40 : 0))), color: strandColor(sp, 0.42), seed: 31 });
  }
  rim(ctx, shape, { color: 'rgba(170,220,255,0.85)', dx: -7, dy: 4, blur: 2.5 });
  if (!sp.scales) furEdgeAuto(ctx, shape, { step: 2.5, len: sp.fur.edge ?? [3, 7], width: [0.7, 1.3], per: 2, tilt: 0.6, color: strandColor(sp, 0.75), seed: 41 });
  // 주둥이
  if (sp.muzzle) {
    const m = sp.muzzle;
    const ms = path((c) => c.ellipse(0, m.y, m.rx, m.ry, 0, 0, Math.PI * 2));
    volume(ctx, ms, { base: m.base, bounds: [-m.rx, m.y - m.ry, m.rx, m.y + m.ry], shadows: [[m.rx * 0.4, m.y + m.ry * 0.6, m.rx * 0.7, m.ry * 0.4, 'rgba(60,40,40,0.3)', 10]], lights: [[-m.rx * 0.3, m.y - m.ry * 0.3, m.rx * 0.5, m.ry * 0.35, 'rgba(255,255,255,0.7)', 10]] });
    if (!sp.scales) {
      const msp = { fur: { light: m.light, dark: m.dark } };
      furStrands(ctx, ms, { bounds: [-m.rx, m.y - m.ry, m.rx, m.y + m.ry], density: 14, len: [3, 6], width: [0.6, 1.1], flow: (x, y) => N(x, y - m.y + 10), color: strandColor(msp, 0.5), seed: 51 });
      furEdgeAuto(ctx, ms, { step: 3, len: [3, 6], width: [0.6, 1.1], per: 2, color: strandColor(msp, 0.8), seed: 52, only: (x, y) => y > m.y - m.ry * 0.4 });
    }
  }
  // 코
  if (sp.nose) {
    const n = sp.nose;
    ctx.save(); ctx.beginPath();
    if (n.type === 'round') ctx.ellipse(0, n.y, n.w / 2, n.w * 0.36, 0, 0, Math.PI * 2);
    else { ctx.moveTo(-n.w / 2, n.y - n.w * 0.2); ctx.bezierCurveTo(-n.w / 2, n.y - n.w * 0.5, n.w / 2, n.y - n.w * 0.5, n.w / 2, n.y - n.w * 0.2); ctx.bezierCurveTo(n.w * 0.4, n.y + n.w * 0.25, n.w * 0.1, n.y + n.w * 0.42, 0, n.y + n.w * 0.42); ctx.bezierCurveTo(-n.w * 0.1, n.y + n.w * 0.42, -n.w * 0.4, n.y + n.w * 0.25, -n.w / 2, n.y - n.w * 0.2); }
    const g = ctx.createLinearGradient(0, n.y - n.w * 0.4, 0, n.y + n.w * 0.4); g.addColorStop(0, n.color[0]); g.addColorStop(1, n.color[1]);
    ctx.fillStyle = g; ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.ellipse(-n.w * 0.18, n.y - n.w * 0.18, n.w * 0.16, n.w * 0.08, -0.3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  if (sp.whiskers) {
    ctx.save(); ctx.strokeStyle = sp.whiskers; ctx.lineWidth = 1.3;
    const wy = (sp.nose?.y ?? 20) + 16;
    for (const sg of [-1, 1]) for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(sg * 30, wy + k * 6); ctx.quadraticCurveTo(sg * 70, wy - 6 + k * 9, sg * 108, wy - 4 + k * 14); ctx.stroke(); }
    ctx.restore();
  }
  sp.extras?.(ctx);
}

/** 종 정의 → { base: 머리 바탕, [표정]: 표정별 머리 } (S=배율) */
export function buildHeads(sp, S = 1, exprs = EXPRESSIONS) {
  const W = 340, Hh = 380, ox = 170, oy = 210;
  const base = makeCanvas(W * S, Hh * S);
  const b = base.getContext('2d'); b.scale(S, S); b.translate(ox, oy); b.lineJoin = 'round'; b.lineCap = 'round';
  drawHeadBase(b, sp);
  const out = {};
  for (const ex of exprs) {
    const c = makeCanvas(W * S, Hh * S), x = c.getContext('2d');
    x.drawImage(base, 0, 0);
    x.scale(S, S); x.translate(ox, oy); x.lineJoin = 'round'; x.lineCap = 'round';
    if (sp.face) drawExpression(x, sp.face, ex);
    sp.post?.(x, ex);
    out[ex] = { c, w: W, h: Hh, ox, oy };
  }
  return out;
}

// ======================== 종 정의 ========================
const dist = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
const segDist = (x, y, x0, y0, x1, y1) => { const dx = x1 - x0, dy = y1 - y0, t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy))); return Math.hypot(x - x0 - t * dx, y - y0 - t * dy); };

function knitHat(ctx, { y = -70, w = 100, color = '#3e7bff', band = '#ffffff', pom = '#ffffff', h = 70 }) {
  const hat = path((c) => { c.moveTo(-w, y + 12); c.bezierCurveTo(-w, y - h * 1.3, w, y - h * 1.3, w, y + 12); c.closePath(); });
  volume(ctx, hat, { base: [color, color, '#1a1a40'], bounds: [-w, y - h, w, y + 12], shadows: [[w * 0.5, y, w * 0.6, h * 0.6, 'rgba(0,0,30,0.35)', 14]], lights: [[-w * 0.4, y - h * 0.6, w * 0.4, h * 0.3, 'rgba(255,255,255,0.5)', 12]] });
  ctx.save(); hat(ctx); ctx.clip(); ctx.strokeStyle = 'rgba(0,0,0,0.15)'; ctx.lineWidth = 2;
  for (let x = -w; x < w; x += 9) { ctx.beginPath(); ctx.moveTo(x, y + 12); ctx.quadraticCurveTo(x * 0.7, y - h * 0.5, x * 0.35, y - h); ctx.stroke(); }
  ctx.restore();
  const bandS = path((c) => { c.moveTo(-w - 4, y - 8); c.quadraticCurveTo(0, y - 22, w + 4, y - 8); c.lineTo(w + 4, y + 16); c.quadraticCurveTo(0, y + 4, -w - 4, y + 16); c.closePath(); });
  volume(ctx, bandS, { base: [band, band, '#9aa0b8'], bounds: [-w, y - 20, w, y + 16], shadows: [[0, y + 14, w, 6, 'rgba(0,0,40,0.3)', 5]] });
  ctx.save(); bandS(ctx); ctx.clip(); ctx.strokeStyle = 'rgba(0,0,40,0.18)'; ctx.lineWidth = 2; for (let x = -w; x < w; x += 6) { ctx.beginPath(); ctx.moveTo(x, y - 20); ctx.lineTo(x, y + 18); ctx.stroke(); } ctx.restore();
  const ps = path((c) => c.arc(0, y - h * 1.02, 22, 0, Math.PI * 2));
  volume(ctx, ps, { base: [pom, pom, '#a0a8c0'], bounds: [-22, y - h - 22, 22, y - h + 22] });
  furEdgeAuto(ctx, ps, { step: 2, len: [3, 7], width: [0.8, 1.4], per: 3, color: () => 'rgba(255,255,255,0.85)', seed: 3 });
}

export const SPECIES = {
  otter: {
    fur: { base: ['#b0805e', '#7d5236', '#40261a'], light: 'rgb(196,150,112)', dark: 'rgb(84,52,32)', len: [3, 7], density: 16, edge: [2, 5] },
    head: { w: 104, top: -96, chin: 98, cheekY: 12, jaw: 74 },
    ears: { type: 'round', x: 90, y: -56, r: 16, inner: '#6b4530' },
    regions: [{ test: (x, y) => dist(x, y, 0, 40, 78, 58) < 1, light: 'rgb(250,236,216)', dark: 'rgb(200,170,140)' }],
    patches: (c) => softSpot(c, 0, 40, 78, 56, '#f2dcc0', 6),
    muzzle: { y: 34, rx: 46, ry: 32, base: ['#fbf0e0', '#ecd6bc', '#bfa080'], light: 'rgb(255,246,232)', dark: 'rgb(206,180,150)' },
    nose: { type: 'round', y: 18, w: 34, color: ['#5a3a30', '#24140e'] },
    whiskers: 'rgba(255,255,255,0.85)',
    face: { eyeDx: 44, eyeY: -22, eyeR: 22, iris: ['#1c0e06', '#5a3418', '#a8743c'], mouthY: 52, mouthW: 34, browColor: 'rgba(60,36,22,0.8)' },
    post: (c) => { for (const sg of [-1, 1]) for (const [x, y] of [[20, 36], [28, 42], [22, 46]]) softSpot(c, sg * x, y, 1.8, 1.8, 'rgba(70,40,30,0.7)', 0.5); },
  },
  redpanda: {
    fur: { base: ['#e88a58', '#c4552c', '#6e2a12'], light: 'rgb(240,150,96)', dark: 'rgb(118,46,20)', len: [4, 9], density: 15, edge: [3, 8] },
    head: { w: 112, top: -98, chin: 92, cheekY: 14, jaw: 66, tufts: true },
    ears: { type: 'pointy', x: 78, y: -84, r: 32, inner: '#fbf3ea', edge: 'rgba(90,30,14,0.9)' },
    regions: [
      { test: (x, y) => dist(x, y, 0, 42, 54, 42) < 1 || dist(Math.abs(x), y, 74, 26, 34, 26) < 1 || dist(Math.abs(x), y, 40, -54, 16, 11) < 1, light: 'rgb(255,250,242)', dark: 'rgb(214,200,186)' },
      { test: (x, y) => segDist(Math.abs(x), y, 40, -6, 52, 46) < 9, light: 'rgb(150,56,24)', dark: 'rgb(80,26,10)' },
    ],
    patches: (c) => { softSpot(c, 0, 42, 54, 40, '#fbf3ea', 5); for (const sg of [-1, 1]) { softSpot(c, sg * 74, 26, 34, 24, '#fbf3ea', 5); softSpot(c, sg * 40, -54, 16, 10, '#fbf3ea', 3); c.save(); c.filter = 'blur(3px)'; c.strokeStyle = '#8a2f14'; c.lineWidth = 14; c.beginPath(); c.moveTo(sg * 40, -6); c.lineTo(sg * 52, 46); c.stroke(); c.restore(); } },
    nose: { type: 'cat', y: 22, w: 22, color: ['#3a2a2a', '#120a0a'] },
    whiskers: 'rgba(255,255,255,0.8)',
    face: { eyeDx: 45, eyeY: -18, eyeR: 21, iris: ['#160a04', '#4a2410', '#8a5220'], mouthY: 50, mouthW: 30, browColor: 'rgba(90,30,14,0.0)' },
  },
  beaver: {
    fur: { base: ['#a87850', '#7a4e2e', '#3e2414'], light: 'rgb(176,126,88)', dark: 'rgb(76,46,26)', len: [4, 8], density: 15, edge: [3, 7] },
    head: { w: 104, top: -100, chin: 100, cheekY: 18, jaw: 82 },
    ears: { type: 'round', x: 86, y: -70, r: 14, inner: '#5a3a26' },
    regions: [{ test: (x, y) => dist(x, y, 0, 44, 58, 44) < 1, light: 'rgb(226,190,150)', dark: 'rgb(150,110,76)' }],
    muzzle: { y: 40, rx: 52, ry: 38, base: ['#e8c49c', '#c9996a', '#8a6040'], light: 'rgb(232,198,160)', dark: 'rgb(150,110,76)' },
    nose: { type: 'round', y: 16, w: 38, color: ['#4a2e22', '#1a0e08'] },
    face: { eyeDx: 42, eyeY: -26, eyeR: 21, iris: ['#160a04', '#3e2210', '#7a4a20'], mouthY: 46, mouthW: 30, browColor: 'rgba(60,36,22,0.8)' },
    post: (c, ex) => { // 큰 앞니 두 개 (기본 표정에서도 보임)
      const y = ex === 'surprised' ? 60 : 48 + (['joy', 'star'].includes(ex) ? 4 : 0);
      for (const sg of [-1, 1]) { c.save(); c.fillStyle = '#ffffff'; c.strokeStyle = '#3a2a20'; c.lineWidth = 2; c.beginPath(); c.roundRect(sg > 0 ? 0.5 : -12.5, y, 12, 17, 3); c.fill(); c.stroke(); c.restore(); }
    },
  },
  alpaca: {
    fur: { base: ['#fff8ea', '#ecdcbc', '#b8a27a'], light: 'rgb(255,250,236)', dark: 'rgb(196,176,138)', len: [5, 10], density: 13, edge: [4, 9] },
    head: { w: 80, top: -108, chin: 112, cheekY: -6, jaw: 56 },
    ears: { type: 'long', x: 56, y: -124, r: 30, inner: '#d9b8a0', rot: 0.3 },
    muzzle: { y: 62, rx: 44, ry: 38, base: ['#fffaf0', '#f2e6cc', '#c9b48c'], light: 'rgb(255,252,244)', dark: 'rgb(210,192,156)' },
    nose: { type: 'round', y: 56, w: 20, color: ['#6a5040', '#2a1a10'] },
    face: { eyeDx: 36, eyeY: -14, eyeR: 19, iris: ['#160a04', '#3a2414', '#6a4628'], lash: true, mouthY: 84, mouthW: 24, browColor: 'rgba(120,96,70,0.6)' },
    extras: (c) => { // 복슬복슬한 앞머리 털 뭉치
      for (const [x, y, r] of [[-40, -104, 30], [0, -118, 34], [40, -104, 30], [-22, -86, 24], [22, -86, 24], [0, -92, 26]]) {
        const s = path((cc) => cc.arc(x, y, r, 0, Math.PI * 2));
        volume(c, s, { base: ['#fffdf6', '#f3e8d0', '#c4ae86'], bounds: [x - r, y - r, x + r, y + r], shadows: [[x + r * 0.4, y + r * 0.5, r * 0.6, r * 0.4, 'rgba(120,96,60,0.4)', 6]] });
        furStrands(c, s, { bounds: [x - r, y - r, x + r, y + r], density: 18, len: [4, 8], width: [0.6, 1.2], flow: (px, py) => N(-(py - y), px - x), color: () => 'rgba(255,252,240,0.5)', seed: x + 200 });
        furEdgeAuto(c, s, { step: 2.5, len: [3, 7], width: [0.7, 1.3], per: 2, tilt: 1.2, color: () => 'rgba(255,250,236,0.85)', seed: x + 300, only: (px, py) => py < y + r * 0.3 });
      }
    },
  },
  penguin: {
    fur: { base: ['#56628a', '#2a3150', '#10142a'], light: 'rgb(90,104,140)', dark: 'rgb(20,24,44)', len: [2, 4], density: 22, edge: [1, 3] },
    head: { w: 98, top: -98, chin: 96, cheekY: 4, jaw: 76 },
    ears: { type: 'none' },
    regions: [{ test: (x, y) => y > -30 + Math.abs(x) * 0.15 && dist(x, y, 0, 30, 82, 70) < 1, light: 'rgb(255,255,255)', dark: 'rgb(196,204,222)' }],
    patches: (c) => { c.save(); c.filter = 'blur(2px)'; c.fillStyle = '#f6f8ff'; c.beginPath(); c.moveTo(0, -26); c.bezierCurveTo(-30, -56, -96, -30, -78, 30); c.bezierCurveTo(-64, 84, -20, 100, 0, 100); c.bezierCurveTo(20, 100, 64, 84, 78, 30); c.bezierCurveTo(96, -30, 30, -56, 0, -26); c.fill(); c.restore(); },
    face: { eyeDx: 36, eyeY: -4, eyeR: 17, iris: ['#0a0a12', '#262a3a', '#5a6078'], mouth: false, browColor: 'rgba(20,24,44,0.0)' },
    extras: (c) => knitHat(c, { y: -66, w: 96, color: '#ff4f7b', band: '#ffffff', h: 62 }),
    post: (c, ex) => { // 부리 (표정에 따라 벌어짐)
      const open = { normal: 0, happy: 8, joy: 16, wink: 8, star: 16, surprised: 12, sing: 14 }[ex] ?? 0;
      const top = path((cc) => { cc.moveTo(-18, 22); cc.quadraticCurveTo(0, 12, 18, 22); cc.lineTo(0, 44 - open * 0.3); cc.closePath(); });
      const bot = path((cc) => { cc.moveTo(-14, 24 + open * 0.6); cc.quadraticCurveTo(0, 30 + open, 14, 24 + open * 0.6); cc.lineTo(0, 40 + open); cc.closePath(); });
      if (open) { c.fillStyle = '#7a2236'; c.beginPath(); c.ellipse(0, 28 + open * 0.4, 12, 4 + open * 0.4, 0, 0, Math.PI * 2); c.fill(); }
      volume(c, bot, { base: ['#ffb44a', '#f08a1e', '#a04a08'], bounds: [-14, 24, 14, 40 + open] });
      volume(c, top, { base: ['#ffd27a', '#ff9a2e', '#b85a10'], bounds: [-18, 12, 18, 44] });
    },
  },
  chameleon: {
    fur: { base: ['#9cf08a', '#3fbf5a', '#1a6a3a'], light: 'rgb(0,0,0)', dark: 'rgb(0,0,0)' },
    head: { w: 100, top: -86, chin: 82, cheekY: 4, jaw: 76 },
    ears: { type: 'none' },
    behind: (c) => { // 투구 모양 볏
      const s = path((cc) => { cc.moveTo(-70, -60); cc.quadraticCurveTo(-30, -170, 20, -150); cc.quadraticCurveTo(70, -130, 76, -60); cc.closePath(); });
      volume(c, s, { base: ['#8be37a', '#34a850', '#145a30'], bounds: [-70, -170, 76, -60], shadows: [[40, -80, 50, 40, 'rgba(0,40,20,0.4)', 14]], lights: [[-20, -130, 30, 16, 'rgba(255,255,255,0.5)', 10]] });
      scaleTexture(c, s, [-80, -175, 80, -50], 7);
      rim(c, s, { color: 'rgba(170,240,255,0.8)', dx: -6, dy: 3, blur: 2 });
    },
    scales: (c, shape) => scaleTexture(c, shape, [-110, -90, 110, 90], 8),
    face: { eyeType: 'none', mouthY: 24, mouthW: 48 },
    post: (c, ex) => { // 튀어나온 둥근 눈 (따로 움직이는 카멜레온 눈)
      for (const sg of [-1, 1]) {
        const ex0 = sg * 70, ey0 = -18;
        const tur = path((cc) => cc.arc(ex0, ey0, 30, 0, Math.PI * 2));
        volume(c, tur, { base: ['#a8f096', '#44b85c', '#1a6a3a'], bounds: [ex0 - 30, ey0 - 30, ex0 + 30, ey0 + 30], lights: [[ex0 - 10, ey0 - 12, 12, 9, 'rgba(255,255,255,0.6)', 6]] });
        c.save(); c.strokeStyle = 'rgba(20,90,50,0.6)'; c.lineWidth = 2; for (const r of [24, 18]) { c.beginPath(); c.arc(ex0, ey0, r, 0, Math.PI * 2); c.stroke(); } c.restore();
        if (ex === 'joy' || (ex === 'wink' && sg > 0)) { c.strokeStyle = '#102a18'; c.lineWidth = 5; c.beginPath(); c.moveTo(ex0 - 10, ey0 + 2); c.quadraticCurveTo(ex0, ey0 - 8, ex0 + 10, ey0 + 2); c.stroke(); continue; }
        const r = ex === 'surprised' ? 12 : 10, lx = ex0 + (sg > 0 ? 4 : -2);
        if (ex === 'star') { c.fillStyle = '#ffd23e'; c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 5 : 12; c.lineTo(lx + Math.cos(a) * rr, ey0 + Math.sin(a) * rr); } c.fill(); }
        else { c.fillStyle = '#0c1410'; c.beginPath(); c.arc(lx, ey0, r * 0.6, 0, Math.PI * 2); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(lx - 2, ey0 - 3, 2.4, 0, Math.PI * 2); c.fill(); }
      }
    },
    extras: (c) => { // 헤드폰
      c.save(); c.strokeStyle = '#ff4f7b'; c.lineWidth = 12; c.beginPath(); c.arc(0, -10, 112, Math.PI * 1.12, Math.PI * 1.88); c.stroke(); c.restore();
      for (const sg of [-1, 1]) volume(c, path((cc) => cc.ellipse(sg * 104, 4, 18, 28, 0, 0, Math.PI * 2)), { base: ['#ff9ab8', '#ff4f7b', '#a01a44'], bounds: [sg * 104 - 18, -24, sg * 104 + 18, 32] });
    },
  },
  polarbear: {
    fur: { base: ['#ffffff', '#e8eef6', '#a8b6ca'], light: 'rgb(255,255,255)', dark: 'rgb(176,190,210)', len: [5, 10], density: 14, edge: [4, 9] },
    head: { w: 114, top: -94, chin: 100, cheekY: 16, jaw: 84 },
    ears: { type: 'round', x: 78, y: -78, r: 22, inner: '#d8dfe9' },
    muzzle: { y: 40, rx: 50, ry: 38, base: ['#ffffff', '#f2f4f8', '#c8d0dc'], light: 'rgb(255,255,255)', dark: 'rgb(200,208,222)' },
    nose: { type: 'round', y: 20, w: 38, color: ['#3a3a48', '#0c0c14'] },
    face: { eyeDx: 42, eyeY: -20, eyeR: 18, iris: ['#0c0806', '#2a1a10', '#5a3a20'], mouthY: 54, mouthW: 32, browColor: 'rgba(120,134,160,0.7)' },
    extras: (c) => knitHat(c, { y: -70, w: 100, color: '#3e7bff', band: '#ffd23e', pom: '#ffd23e', h: 56 }),
  },
  moose: {
    fur: { base: ['#9a6c4a', '#6b4529', '#2e1c10'], light: 'rgb(156,112,80)', dark: 'rgb(60,38,22)', len: [4, 8], density: 15, edge: [3, 7] },
    head: { w: 76, top: -100, chin: 124, cheekY: -10, jaw: 64 },
    ears: { type: 'side', x: 84, y: -56, r: 30, inner: '#4a2e1c', rot: -0.35 },
    behind: (c) => { // 넓적한 뿔 (손바닥 모양)
      for (const sg of [-1, 1]) {
        const s = path((cc) => { cc.moveTo(sg * 40, -84); cc.bezierCurveTo(sg * 70, -110, sg * 100, -112, sg * 110, -130); cc.lineTo(sg * 124, -168); cc.lineTo(sg * 132, -136); cc.lineTo(sg * 148, -160); cc.lineTo(sg * 150, -124); cc.lineTo(sg * 164, -132); cc.bezierCurveTo(sg * 166, -96, sg * 120, -80, sg * 62, -74); cc.closePath(); });
        volume(c, s, { base: ['#fff0d0', '#e2c898', '#9a7a4a'], bounds: [-170, -170, 170, -70], shadows: [[sg * 120, -90, 40, 16, 'rgba(90,60,20,0.4)', 10]], lights: [[sg * 100, -130, 30, 12, 'rgba(255,255,255,0.6)', 8]] });
        rim(c, s, { color: 'rgba(170,220,255,0.7)', dx: -5, dy: 3, blur: 2 });
      }
    },
    muzzle: { y: 78, rx: 60, ry: 50, base: ['#b48662', '#8a5e3e', '#4a3020'], light: 'rgb(186,140,104)', dark: 'rgb(96,64,40)' },
    face: { eyeDx: 38, eyeY: -32, eyeR: 17, iris: ['#0c0806', '#2a1a10', '#5a3a20'], mouthY: 98, mouthW: 32, browColor: 'rgba(40,24,14,0.8)' },
    post: (c) => { for (const sg of [-1, 1]) { c.fillStyle = '#2a1810'; c.beginPath(); c.ellipse(sg * 20, 82, 6, 9, sg * 0.3, 0, Math.PI * 2); c.fill(); } },
  },
};

/** 비늘 질감 (카멜레온) */
function scaleTexture(ctx, shape, [x0, y0, x1, y1], r = 8) {
  ctx.save(); shape(ctx); ctx.clip();
  let row = 0;
  for (let y = y0; y < y1; y += r * 1.5, row++) {
    for (let x = x0 + (row % 2) * r; x < x1; x += r * 2) {
      const t = 0.5 + 0.5 * Math.sin(x * 0.05 + y * 0.03);
      ctx.fillStyle = `rgba(255,255,160,${0.08 + t * 0.12})`; ctx.beginPath(); ctx.ellipse(x - r * 0.25, y - r * 0.25, r * 0.55, r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(10,60,30,0.32)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, y, r * 0.92, 0, Math.PI * 2); ctx.stroke();
    }
  }
  ctx.restore();
}
export { scaleTexture, knitHat };
