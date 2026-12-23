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

// ---------------- 글자 캐시 (불필요한 계산 제거) ----------------
// 같은 글자·크기·색을 매 프레임 다시 칠하지 않도록, 한 번 그린 글자를 작은 캔버스에 저장해 재사용한다.
// - 화면 배율까지 반영해 저장하므로 선명도는 같다. 크기는 약 9% 단위로 묶고(커지는 판정 글자도 캐시가 맞도록) 그릴 때 정확한 크기로 맞춘다.
// - 웹 글꼴이 다 불러와지기 전에는 저장하지 않는다 (잘못된 글꼴이 저장되는 것 방지). 글꼴을 불러오면 캐시를 비운다.
const TEXT_CACHE = new Map();
const TEXT_CACHE_MAX = 500;
export let textCacheEnabled = true;
export function setTextCache(on) { textCacheEnabled = !!on; TEXT_CACHE.clear(); }
let _fontsReady = typeof document === 'undefined' || !document.fonts || document.fonts.status === 'loaded';
if (typeof document !== 'undefined' && document.fonts) {
  document.fonts.addEventListener?.('loadingdone', () => { TEXT_CACHE.clear(); });
  document.fonts.ready.then(() => { _fontsReady = document.fonts.status === 'loaded'; TEXT_CACHE.clear(); });
}
const _measureCtx = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;

function _drawTextDirect(ctx, str, x, y, o) {
  ctx.font = `${o.weight} ${o.size}px ${o.font}`;
  ctx.textAlign = o.align; ctx.textBaseline = o.base;
  if (o.layers) {
    ctx.lineJoin = 'round';
    const a0 = ctx.globalAlpha;
    for (const L of o.layers) {
      ctx.globalAlpha = a0 * L.a;
      if (L.w) { ctx.lineWidth = L.w; ctx.strokeStyle = L.c; ctx.strokeText(str, x, y, o.maxW); }
      else { ctx.fillStyle = L.c; ctx.fillText(str, x, y, o.maxW); }
    }
    ctx.globalAlpha = a0;
  }
}

/** 캐시된 글자 그림을 그린다. 그릴 수 없으면 false (직접 그리기로) */
function _drawTextCached(ctx, str, x, y, o) {
  if (!textCacheEnabled || !_fontsReady || !_measureCtx || str === '' || str == null) return false;
  const m = ctx.getTransform();
  const k = Math.hypot(m.a, m.b);
  if (!(k > 0) || m.b !== 0 || m.c !== 0) return false;       // 회전된 글자는 직접
  const px = o.size * k;
  if (px < 6 || px > 400) return false;
  const q = Math.pow(2, Math.ceil(Math.log2(px) * 8) / 8);    // 약 9% 단위로 올림
  const f = q / o.size;                                          // 캐시 배율 (논리 → 캐시 픽셀)
  const key = `${str}|${o.font}|${o.weight}|${q.toFixed(2)}|${o.align}|${o.base}|${o.maxW ? Math.round(o.maxW * f) : 0}|${o.sig}`;
  let e = TEXT_CACHE.get(key);
  if (!e) {
    const mc = _measureCtx;
    mc.font = `${o.weight} ${q}px ${o.font}`;
    mc.textAlign = 'left'; mc.textBaseline = o.base;   // 요청과 같은 기준선으로 재면 기준점 위/아래 높이가 바로 나온다
    const tm = mc.measureText(str);
    let tw = tm.width;
    const maxW = o.maxW ? o.maxW * f : 0;
    if (maxW && tw > maxW) tw = maxW;
    const pad = Math.ceil((o.padW || 0) * f / 2 + q * 0.12) + 2;
    const asc = Math.max(tm.fontBoundingBoxAscent ?? 0, tm.actualBoundingBoxAscent ?? 0, 0);
    const desc = Math.max(tm.fontBoundingBoxDescent ?? 0, tm.actualBoundingBoxDescent ?? 0, 0);
    const cw = Math.ceil(tw + pad * 2), ch = Math.ceil(asc + desc + pad * 2);
    const c = document.createElement('canvas'); c.width = Math.max(1, cw); c.height = Math.max(1, ch);
    const cx = c.getContext('2d');
    const ax = o.align === 'left' || o.align === 'start' ? pad : o.align === 'right' || o.align === 'end' ? cw - pad : cw / 2;
    const ay = pad + asc;
    _drawTextDirect(cx, str, ax, ay, { ...o, size: q, maxW: maxW || undefined, layers: o.layers.map((L) => ({ ...L, w: L.w ? L.w * f : 0 })) });
    e = { c, ax: ax / f, ay: ay / f, w: cw / f, h: ch / f };
    if (TEXT_CACHE.size >= TEXT_CACHE_MAX) TEXT_CACHE.delete(TEXT_CACHE.keys().next().value);
    TEXT_CACHE.set(key, e);
  } else { TEXT_CACHE.delete(key); TEXT_CACHE.set(key, e); }   // 최근 사용으로
  ctx.drawImage(e.c, x - e.ax, y - e.ay, e.w, e.h);
  return true;
}

export function text(ctx, str, x, y, { size = 32, weight = 800, color = '#fff', align = 'center', base = 'middle', stroke = null, strokeW = 6, font = FONT, alpha = 1, maxW } = {}) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  const layers = stroke ? [{ w: strokeW, c: stroke, a: 1 }, { w: 0, c: color, a: 1 }] : [{ w: 0, c: color, a: 1 }];
  const o = { size, weight, font, align, base, maxW, layers, padW: stroke ? strokeW : 0, sig: `${color}/${stroke}/${strokeW}` };
  if (!_drawTextCached(ctx, String(str), x, y, o)) _drawTextDirect(ctx, String(str), x, y, o);
  ctx.restore();
}

/** 네온 글자: 굵은 반투명 외곽 + 본체 (shadowBlur 없이 가볍게) */
export function neonText(ctx, str, x, y, { size = 80, color = '#ff4fd8', core = '#fff', weight = 900, align = 'center', alpha = 1, maxW } = {}) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  const layers = [[size * 0.32, 0.18], [size * 0.18, 0.35], [size * 0.08, 0.9]].map(([w, a]) => ({ w, c: color, a })).concat([{ w: 0, c: core, a: 1 }]);
  const o = { size, weight, font: FONT, align, base: 'middle', maxW, layers, padW: size * 0.32, sig: `neon/${color}/${core}` };
  if (!_drawTextCached(ctx, String(str), x, y, o)) _drawTextDirect(ctx, String(str), x, y, o);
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

// ---------------- 바뀌지 않는 그림 영역 캐시 ----------------
// paint(L) 로 그린 영역(bx,by,bw,bh)을 화면 배율에 맞춰 한 번만 그려 두고 재사용한다 (배율이 바뀌면 다시 그림)
const REGION_CACHE = new Map();
export function cachedRegion(ctx, key, bx, by, bw, bh, paint) {
  const m = ctx.getTransform();
  const k = Math.hypot(m.a, m.b);
  if (!textCacheEnabled || !(k > 0) || m.b !== 0 || m.c !== 0) { paint(ctx); return; }
  const id = `${key}@${k.toFixed(3)}`;
  let c = REGION_CACHE.get(id);
  if (!c) {
    if (REGION_CACHE.size > 24) REGION_CACHE.clear();
    c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(bw * k)); c.height = Math.max(1, Math.ceil(bh * k));
    const L = c.getContext('2d');
    L.setTransform(k, 0, 0, k, -bx * k, -by * k);
    paint(L);
    REGION_CACHE.set(id, c);
  }
  ctx.drawImage(c, bx, by, c.width / k, c.height / k);
}
