// 캔버스 그리기 도우미
export const FONT = '"ZF Jua", "Pretendard", "Noto Sans KR", "Noto Sans CJK KR", "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif';
export const LOGO_FONT = '"ZF Fredoka", "ZF Jua", system-ui, sans-serif';

/** 갈라 패널: 자줏빛 유리 + 금테 + 분홍 안쪽 선 (+ 위쪽에 쌓인 눈) */
export function frostPanel(ctx, x, y, w, h, { r = 24, snow = true, alpha = 1, tint = null } = {}) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  rrect(ctx, x, y, w, h, r);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, tint ? tint[0] : 'rgba(84,28,118,0.88)'); g.addColorStop(1, tint ? tint[1] : 'rgba(26,6,48,0.92)');
  ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(242,193,78,0.95)'; ctx.stroke();
  if (w > 40 && h > 30) { rrect(ctx, x + 5, y + 5, w - 10, h - 10, Math.max(4, r - 5)); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,140,220,0.45)'; ctx.stroke(); }
  if (snow && w > 60) {
    ctx.fillStyle = '#f4f9ff';
    ctx.beginPath(); ctx.moveTo(x + r * 0.6, y + 2);
    const n = Math.max(3, Math.round(w / 46));
    for (let i = 0; i <= n; i++) { const xx = x + r * 0.6 + ((w - r * 1.2) * i) / n; ctx.quadraticCurveTo(xx - (w - r * 1.2) / n / 2, y - 7 - ((i * 37) % 5), xx, y + 2); }
    ctx.lineTo(x + w - r * 0.6, y + 6); ctx.lineTo(x + r * 0.6, y + 6); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

/** 지금 경로를 갈라 패널 색으로 채우기 (y, h: 그라디언트 범위) */
export function panelFill(ctx, y, h, a = 0.9, border = true) {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, `rgba(78,24,112,${a})`); g.addColorStop(1, `rgba(22,5,44,${a})`);
  ctx.fillStyle = g; ctx.fill();
  if (border) { ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(242,193,78,0.95)'; ctx.stroke(); }
}

export function rrect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function text(ctx, str, x, y, { size = 32, weight = 800, color = '#fff', align = 'center', base = 'middle', stroke = null, strokeW = 6, font = FONT, alpha = 1, maxW } = {}) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align; ctx.textBaseline = base;
  if (stroke) { ctx.lineJoin = 'round'; ctx.lineWidth = strokeW; ctx.strokeStyle = stroke; ctx.strokeText(str, x, y, maxW); }
  ctx.fillStyle = color; ctx.fillText(str, x, y, maxW);
  ctx.restore();
}

/** 네온 글자: 굵은 반투명 외곽 + 본체 (shadowBlur 없이 가볍게) */
export function neonText(ctx, str, x, y, { size = 80, color = '#ff4fd8', core = '#fff', weight = 900, align = 'center', alpha = 1, maxW } = {}) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  for (const [w, a] of [[size * 0.32, 0.18], [size * 0.18, 0.35], [size * 0.08, 0.9]]) {
    ctx.globalAlpha = alpha * a; ctx.lineWidth = w; ctx.strokeStyle = color; ctx.strokeText(str, x, y, maxW);
  }
  ctx.globalAlpha = alpha; ctx.fillStyle = core; ctx.fillText(str, x, y, maxW);
  ctx.restore();
}

export function glowCircle(ctx, x, y, r, color, alpha = 1) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save(); ctx.globalAlpha *= alpha; ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}

export function progressRing(ctx, x, y, r, p, color = '#7dff5a', w = 10) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineWidth = w; ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = color;
  ctx.beginPath(); ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, p))); ctx.stroke();
  ctx.restore();
}

export function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export const easeOut = (t) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
