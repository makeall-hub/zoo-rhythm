// "Zootopia Festival" 게임 로고 (이 게임용 자체 레터링: 얼음 글자 + 쌓인 눈 + 금빛 리본)
import { LOGO_FONT, FONT } from './draw.js';
import { snowflake } from './winter.js';

const OUT = '#26173d';

function letters(ctx, str, cx, y, size, fill, t, { bounce = 1, caps = true } = {}) {
  ctx.font = `700 ${size}px ${LOGO_FONT}`;
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  const gap = size * 0.02;
  const ws = [...str].map((ch) => ctx.measureText(ch).width);
  const total = ws.reduce((a, b) => a + b, 0) + gap * (str.length - 1);
  let x = cx - total / 2;
  [...str].forEach((ch, i) => {
    const w = ws[i];
    const dy = Math.sin(t * 2.2 + i * 0.6) * size * 0.025 * bounce;
    const rot = Math.sin(t * 1.7 + i) * 0.03 * bounce;
    ctx.save();
    ctx.translate(x + w / 2, y + dy); ctx.rotate(rot); ctx.translate(-w / 2, 0);
    ctx.lineJoin = 'round';
    ctx.lineWidth = size * 0.2; ctx.strokeStyle = 'rgba(122,215,255,0.35)'; ctx.strokeText(ch, 0, 0);
    ctx.lineWidth = size * 0.11; ctx.strokeStyle = OUT; ctx.strokeText(ch, 0, 0);
    const g = ctx.createLinearGradient(0, -size * 0.75, 0, 0);
    fill.forEach(([o, c]) => g.addColorStop(o, c));
    ctx.fillStyle = g; ctx.fillText(ch, 0, 0);
    if (caps && ch !== ' ') { // 글자 위에 쌓인 눈
      ctx.fillStyle = '#ffffff';
      const top = -size * 0.72;
      ctx.beginPath();
      ctx.ellipse(w * 0.5, top + size * 0.02, w * 0.42, size * 0.07, 0, Math.PI, 0);
      ctx.fill();
      ctx.lineWidth = size * 0.025; ctx.strokeStyle = OUT; ctx.stroke();
    }
    ctx.restore();
    x += w + gap;
  });
  return total;
}

export function drawLogo(ctx, cx, cy, scale = 1, t = 0) {
  ctx.save();
  ctx.translate(cx, cy); ctx.scale(scale, scale);
  // 리본
  const rw = 560, ry = 62;
  for (const sg of [-1, 1]) {
    ctx.fillStyle = '#a3183f';
    ctx.beginPath(); ctx.moveTo(sg * (rw / 2 - 20), ry - 36); ctx.lineTo(sg * (rw / 2 + 70), ry - 36); ctx.lineTo(sg * (rw / 2 + 40), ry + 4); ctx.lineTo(sg * (rw / 2 + 70), ry + 44); ctx.lineTo(sg * (rw / 2 - 20), ry + 44); ctx.closePath(); ctx.fill();
    ctx.lineWidth = 6; ctx.strokeStyle = OUT; ctx.stroke();
  }
  const rg = ctx.createLinearGradient(0, ry - 50, 0, ry + 50);
  rg.addColorStop(0, '#ff6a8a'); rg.addColorStop(1, '#d42a5a');
  ctx.beginPath(); ctx.moveTo(-rw / 2, ry - 50); ctx.quadraticCurveTo(0, ry - 70, rw / 2, ry - 50); ctx.lineTo(rw / 2, ry + 40); ctx.quadraticCurveTo(0, ry + 20, -rw / 2, ry + 40); ctx.closePath();
  ctx.fillStyle = rg; ctx.fill(); ctx.lineWidth = 7; ctx.strokeStyle = OUT; ctx.stroke();
  // 글자
  letters(ctx, 'ZOOTOPIA', 0, 0, 176, [[0, '#ffffff'], [0.5, '#c9f0ff'], [1, '#5fb8ff']], t);
  letters(ctx, 'FESTIVAL', 0, ry + 30, 84, [[0, '#fff6c2'], [1, '#ffb43e']], t * 1.3, { bounce: 0.6, caps: false });
  // 반짝이는 눈꽃
  ctx.strokeStyle = '#ffffff'; ctx.lineCap = 'round';
  for (const [x, y, r, ph] of [[-430, -150, 22, 0], [430, -170, 18, 1.4], [-470, 40, 14, 2.6], [480, 50, 16, 3.7], [0, -200, 12, 5]]) {
    const k = 0.5 + 0.5 * Math.sin(t * 2.5 + ph);
    ctx.globalAlpha = 0.4 + k * 0.6; ctx.lineWidth = 3 + k * 2;
    snowflake(ctx, x, y, r * (0.8 + k * 0.4), t * 0.5 + ph);
  }
  ctx.restore();
}

export function subtitle(ctx, str, x, y, size = 34) {
  ctx.save();
  ctx.font = `400 ${size}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round'; ctx.lineWidth = size * 0.28; ctx.strokeStyle = OUT; ctx.strokeText(str, x, y);
  ctx.fillStyle = '#fff6d8'; ctx.fillText(str, x, y);
  ctx.restore();
}
