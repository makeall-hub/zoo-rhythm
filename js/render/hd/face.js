// 표정 시스템: 털을 다 그린 '얼굴 바탕' 위에 눈·입·눈썹·홍조만 덧그려 표정을 만든다.
// 표정 종류
//   normal 기본 · happy 기쁨(입 벌린 미소) · joy 환호(^^ 눈 + 크게 웃음) · wink 윙크
//   star 별눈(최고 콤보) · surprised 놀람(앗!) · sing 노래
export const EXPRESSIONS = ['normal', 'happy', 'joy', 'wink', 'star', 'surprised', 'sing'];
const INK = '#1c1a26';

function star(ctx, x, y, r, rot = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = rot + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  ctx.closePath();
}

/** 둥근 눈 (포유류·새) */
export function roundEye(ctx, x, y, r, { iris = ['#2a160c', '#7a4a26', '#d9a066'], state = 'open', look = 0, lash = false, side = 1, rot = 0 } = {}) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  if (state === 'closed') { // ^ 모양 웃는 눈
    ctx.strokeStyle = INK; ctx.lineWidth = r * 0.24; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-r * 0.85, r * 0.25); ctx.quadraticCurveTo(0, -r * 0.75, r * 0.85, r * 0.25); ctx.stroke();
    if (lash) { ctx.lineWidth = r * 0.12; ctx.beginPath(); ctx.moveTo(side * r * 0.8, r * 0.1); ctx.lineTo(side * r * 1.15, -r * 0.15); ctx.stroke(); }
    ctx.restore(); return;
  }
  const ry = state === 'wide' ? r * 1.12 : state === 'half' ? r * 0.7 : r;
  // 흰자
  ctx.beginPath(); ctx.ellipse(0, 0, r * 0.88, ry, 0, 0, Math.PI * 2);
  const sg = ctx.createLinearGradient(0, -ry, 0, ry); sg.addColorStop(0, '#d6dee8'); sg.addColorStop(0.45, '#ffffff'); sg.addColorStop(1, '#edf2f7');
  ctx.fillStyle = sg; ctx.fill();
  ctx.save(); ctx.clip();
  const ir = state === 'wide' ? r * 0.56 : r * 0.72, ix = look * r * 0.22, iy = r * 0.08;
  if (state === 'star') {
    const g = ctx.createRadialGradient(ix, iy, 1, ix, iy, ir); g.addColorStop(0, '#fff6b0'); g.addColorStop(0.6, '#ffc93c'); g.addColorStop(1, '#d97a10');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(ix, iy, ir, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff'; star(ctx, ix, iy, ir * 0.78); ctx.fill();
    ctx.fillStyle = '#ffd23e'; star(ctx, ix, iy, ir * 0.5); ctx.fill();
  } else {
    const g = ctx.createRadialGradient(ix, iy + ir * 0.2, ir * 0.1, ix, iy, ir);
    g.addColorStop(0, iris[2]); g.addColorStop(0.55, iris[1]); g.addColorStop(1, iris[0]);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(ix, iy, ir, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0a0a10'; ctx.beginPath(); ctx.arc(ix, iy, ir * 0.5, 0, Math.PI * 2); ctx.fill();
  }
  // 윗눈꺼풀 그림자
  ctx.filter = `blur(${Math.max(1, r * 0.12)}px)`; ctx.fillStyle = 'rgba(30,30,60,0.38)'; ctx.fillRect(-r, -ry * 1.4, r * 2, ry * 0.8); ctx.filter = 'none';
  if (state === 'half') { ctx.fillStyle = 'rgba(0,0,0,0)'; }
  ctx.restore();
  // 반짝임
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.ellipse(ix - ir * 0.38, iy - ir * 0.38, ir * 0.3, ir * 0.24, -0.5, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 0.85; ctx.beginPath(); ctx.arc(ix + ir * 0.35, iy + ir * 0.35, ir * 0.12, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
  // 윤곽 (윗선 굵게)
  ctx.strokeStyle = INK; ctx.lineCap = 'round';
  ctx.lineWidth = r * 0.16; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.9, ry * 1.02, 0, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
  ctx.lineWidth = r * 0.06; ctx.strokeStyle = 'rgba(28,26,38,0.5)'; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.9, ry, 0, Math.PI * 0.1, Math.PI * 0.9); ctx.stroke();
  if (state === 'half') { // 반쯤 감은 눈꺼풀
    ctx.fillStyle = 'rgba(0,0,0,0)';
  }
  if (lash) { ctx.strokeStyle = INK; ctx.lineWidth = r * 0.11; for (const k of [0.45, 0.8]) { const px = side * r * k * 1.05, py = -ry * (0.95 - k * 0.35); ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + side * r * 0.28, py - r * 0.22); ctx.stroke(); } }
  ctx.restore();
}

/** 입 */
export function mouthShape(ctx, x, y, w, kind, { tongue = true, teeth = false, color = '#5a1424' } = {}) {
  ctx.save(); ctx.translate(x, y); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.5, w * 0.08);
  if (kind === 'smile') { // 닫힌 미소 (고양잇과 'w' 모양)
    ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.quadraticCurveTo(-w / 4, w * 0.22, 0, 0); ctx.quadraticCurveTo(w / 4, w * 0.22, w / 2, 0); ctx.stroke();
  } else if (kind === 'o') { // 놀람
    ctx.beginPath(); ctx.ellipse(0, w * 0.2, w * 0.2, w * 0.26, 0, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill(); ctx.stroke();
  } else { // open / big / sing
    const h = kind === 'big' ? w * 0.75 : kind === 'sing' ? w * 0.6 : w * 0.45;
    const ww = kind === 'sing' ? w * 0.36 : w / 2;
    ctx.beginPath();
    if (kind === 'sing') ctx.ellipse(0, h * 0.5, ww, h * 0.55, 0, 0, Math.PI * 2);
    else { ctx.moveTo(-ww, 0); ctx.quadraticCurveTo(0, w * 0.08, ww, 0); ctx.quadraticCurveTo(ww * 0.8, h, 0, h); ctx.quadraticCurveTo(-ww * 0.8, h, -ww, 0); ctx.closePath(); }
    const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#3e0c18'); g.addColorStop(1, '#7a2236');
    ctx.fillStyle = g; ctx.fill();
    ctx.save(); ctx.clip();
    if (teeth) { ctx.fillStyle = '#ffffff'; ctx.fillRect(-ww * 0.6, -2, ww * 1.2, h * 0.18); }
    if (tongue) { ctx.fillStyle = '#ec7d95'; ctx.beginPath(); ctx.ellipse(0, h * 0.95, ww * 0.62, h * 0.4, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
    ctx.lineWidth = Math.max(1.2, w * 0.06); ctx.stroke();
  }
  ctx.restore();
}

/** 표정별 눈썹 기울기·높이 */
export function brows(ctx, dx, y, w, expr, color = 'rgba(40,30,40,0.75)', side = 1) {
  const lift = { surprised: -0.35, joy: -0.15, star: -0.2, happy: -0.1, wink: -0.08, sing: 0.05, normal: 0 }[expr] ?? 0;
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = w * 0.16; ctx.lineCap = 'round'; ctx.filter = 'blur(0.6px)';
  for (const sg of [-1, 1]) {
    const yy = y + lift * w;
    ctx.beginPath(); ctx.moveTo(sg * (dx - w * 0.45), yy + w * 0.12); ctx.quadraticCurveTo(sg * dx, yy - w * 0.22, sg * (dx + w * 0.5), yy + w * (expr === 'sing' ? 0.12 : 0.02)); ctx.stroke();
  }
  ctx.restore();
}

export function blush(ctx, dx, y, r, strength = 0.3) {
  for (const sg of [-1, 1]) {
    ctx.save(); ctx.filter = `blur(${r * 0.4}px)`; ctx.fillStyle = `rgba(255,120,150,${strength})`;
    ctx.beginPath(); ctx.ellipse(sg * dx, y, r, r * 0.6, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
}

/**
 * 표정 그리기 (종 정의의 face 정보 사용)
 * f: { eyeDx, eyeY, eyeR, iris, lash, mouthY, mouthW, browY, blushDx, blushY, eyeType }
 */
export function drawExpression(ctx, f, expr) {
  const st = { normal: 'open', happy: 'open', joy: 'closed', star: 'star', surprised: 'wide', sing: 'half', wink: 'open' }[expr] || 'open';
  if (f.eyeType !== 'none') {
    for (const sg of [-1, 1]) {
      const s2 = expr === 'wink' && sg > 0 ? 'closed' : st;
      roundEye(ctx, sg * f.eyeDx, f.eyeY, f.eyeR, { iris: f.iris, state: s2, look: 0.1, lash: f.lash, side: sg, rot: sg * (f.eyeTilt || 0) });
    }
    brows(ctx, f.eyeDx, f.browY ?? f.eyeY - f.eyeR * 1.55, f.eyeR, expr, f.browColor);
  }
  if (['joy', 'star', 'wink', 'happy'].includes(expr)) blush(ctx, f.blushDx ?? f.eyeDx * 1.35, f.blushY ?? f.eyeY + f.eyeR * 1.6, f.eyeR * 0.8, expr === 'happy' ? 0.22 : 0.34);
  if (f.mouth === false) return;
  const kind = { normal: 'smile', happy: 'open', joy: 'big', wink: 'open', star: 'big', surprised: 'o', sing: 'sing' }[expr];
  mouthShape(ctx, 0, f.mouthY, f.mouthW, kind, { teeth: f.teeth });
}
