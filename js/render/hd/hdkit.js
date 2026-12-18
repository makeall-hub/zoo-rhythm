// 3D 애니메이션풍 렌더링 도구
// 부위(머리·몸·팔·꼬리)를 고해상도 오프스크린 캔버스에 '한 번만' 정성껏 그리고(명암·반사광·털 질감),
// 게임 중에는 그 이미지를 관절 각도에 맞춰 이어 붙이기만 한다 → 화려하지만 가벼움.

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w); c.height = Math.ceil(h);
  return c;
}

/** 모양(path)을 그리는 함수를 받아 같은 모양으로 반복 사용 */
export function shapeOf(fn) { return (ctx) => { ctx.beginPath(); fn(ctx); }; }

/**
 * 입체 명암 칠하기
 * @param ctx 대상
 * @param shape (ctx)=>void 경로를 만드는 함수
 * @param o { base: [위/밝은색, 중간, 아래/어두운색], light:[x,y,r], dark:[x,y,r], blur, ao:[[x,y,rx,ry,alpha]...], rim:{color,dx,dy,w}, spec:[[x,y,rx,ry,alpha]] }
 */
export function volume(ctx, shape, o) {
  const { w, h } = { w: ctx.canvas.width, h: ctx.canvas.height };
  ctx.save();
  shape(ctx);
  ctx.clip();
  // 바탕색 (위에서 비추는 조명)
  const b = o.bounds || [-200, -200, 200, 200];
  const g = ctx.createLinearGradient(b[0], b[1], b[2] * 0.4, b[3]);
  g.addColorStop(0, o.base[0]); g.addColorStop(0.55, o.base[1]); g.addColorStop(1, o.base[2]);
  ctx.fillStyle = g;
  ctx.fillRect(-w, -h, w * 2, h * 2);
  // 부드러운 그림자 · 하이라이트 (블러로 3D 렌더 같은 부드러운 경계)
  const blob = (x, y, rx, ry, col, blur, op = 'source-over') => {
    ctx.save(); ctx.globalCompositeOperation = op; ctx.filter = `blur(${blur}px)`;
    ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  };
  for (const [x, y, rx, ry, col, bl] of o.shadows || []) blob(x, y, rx, ry, col, bl ?? 22, 'multiply');
  for (const [x, y, rx, ry, col, bl] of o.lights || []) blob(x, y, rx, ry, col, bl ?? 24, 'screen');
  if (o.paint) o.paint(ctx, blob);
  ctx.restore();
  // 테두리 반사광 (뒤쪽 조명이 가장자리에 맺히는 효과)
  if (o.rim) rim(ctx, shape, o.rim);
}

/** 가장자리 반사광: 모양에서 살짝 옮긴 모양을 빼서 초승달 모양 빛을 만든다 */
export function rim(ctx, shape, { color = 'rgba(170,225,255,0.9)', dx = -10, dy = 6, blur = 3 } = {}) {
  const c = ctx.canvas;
  const t = makeCanvas(c.width, c.height);
  const x = t.getContext('2d');
  x.setTransform(ctx.getTransform());
  shape(x); x.fillStyle = color; x.fill();
  x.globalCompositeOperation = 'destination-out';
  x.translate(dx, dy); shape(x); x.fillStyle = '#000'; x.fill();
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'screen';
  ctx.filter = `blur(${blur}px)`;
  ctx.drawImage(t, 0, 0);
  ctx.restore();
}

/** 털 질감: 가장자리를 따라 짧은 털 가닥 */
export function furEdge(ctx, pts, { color = '#e8ecf2', len = 10, width = 3, dir = 1, jitter = 0.4, seed = 1 } = {}) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round';
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    const nx = -(y1 - y0), ny = x1 - x0, L = Math.hypot(nx, ny) || 1;
    const steps = Math.max(1, Math.floor(Math.hypot(x1 - x0, y1 - y0) / 6));
    for (let k = 0; k < steps; k++) {
      const u = k / steps, x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u;
      const l = len * (0.6 + rnd() * 0.7);
      const ang = (rnd() - 0.5) * jitter;
      const ex = x + (dir * nx / L) * l + Math.cos(ang) * 2, ey = y + (dir * ny / L) * l + Math.sin(ang) * 2;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo((x + ex) / 2 + (rnd() - 0.5) * 3, (y + ey) / 2, ex, ey); ctx.stroke();
    }
  }
  ctx.restore();
}

/** 부드러운 무늬(점·반점) */
export function softSpot(ctx, x, y, rx, ry, color, blur = 2, rot = 0) {
  ctx.save(); ctx.filter = `blur(${blur}px)`; ctx.fillStyle = color;
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}

/** 고양잇과 눈 (큰 홍채 + 그라데이션 + 반짝임 2개 + 윗눈꺼풀 그림자) */
export function catEye(ctx, x, y, rx, ry, rot, { iris = ['#0e5a60', '#2fc4c0', '#b8fff2'], look = 0, lid = 0.18, side = 1 } = {}) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  const eyeShape = () => { ctx.beginPath(); ctx.moveTo(-rx, 0); ctx.bezierCurveTo(-rx * 0.6, -ry * 1.25, rx * 0.6, -ry * 1.3, rx, -ry * 0.15); ctx.bezierCurveTo(rx * 0.55, ry * 1.15, -rx * 0.55, ry * 1.1, -rx, 0); };
  // 흰자
  eyeShape(); const sg = ctx.createLinearGradient(0, -ry, 0, ry); sg.addColorStop(0, '#d9e2ea'); sg.addColorStop(0.5, '#ffffff'); sg.addColorStop(1, '#eef3f8'); ctx.fillStyle = sg; ctx.fill();
  ctx.save(); eyeShape(); ctx.clip();
  // 홍채
  const ix = look * rx * 0.25, ir = ry * 1.05;
  const ig = ctx.createRadialGradient(ix, ry * 0.15, ir * 0.1, ix, 0, ir);
  ig.addColorStop(0, iris[2]); ig.addColorStop(0.45, iris[1]); ig.addColorStop(0.92, iris[0]); ig.addColorStop(1, '#06262a');
  ctx.fillStyle = ig; ctx.beginPath(); ctx.arc(ix, 0, ir, 0, Math.PI * 2); ctx.fill();
  // 동공 (세로로 긴 고양이 동공)
  ctx.fillStyle = '#0b0d14'; ctx.beginPath(); ctx.ellipse(ix, 0, ir * 0.28, ir * 0.7, 0, 0, Math.PI * 2); ctx.fill();
  // 윗눈꺼풀 그림자
  ctx.filter = 'blur(3px)'; ctx.fillStyle = 'rgba(20,30,60,0.45)'; ctx.fillRect(-rx * 1.2, -ry * 1.6, rx * 2.4, ry * (0.75 + lid)); ctx.filter = 'none';
  ctx.restore();
  // 반짝임
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.ellipse(ix - ir * 0.35, -ir * 0.3, ir * 0.24, ir * 0.2, -0.4, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 0.8; ctx.beginPath(); ctx.arc(ix + ir * 0.35, ir * 0.35, ir * 0.09, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
  // 아이라인 + 속눈썹
  ctx.strokeStyle = '#1c1a26'; ctx.lineWidth = 4.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-rx * 1.02, 2); ctx.bezierCurveTo(-rx * 0.6, -ry * 1.25, rx * 0.6, -ry * 1.3, rx * 1.05, -ry * 0.15); ctx.stroke();
  ctx.lineWidth = 3;
  for (const [u, l] of [[0.55, 12], [0.8, 15], [1.02, 17]]) { const px = rx * u, py = -ry * (1.1 - u * 0.9); ctx.beginPath(); ctx.moveTo(px - 2, py); ctx.quadraticCurveTo(px + l * 0.5, py - l * 0.5, px + l * 0.9, py - l * 0.3); ctx.stroke(); }
  ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(28,26,38,0.55)'; ctx.beginPath(); ctx.moveTo(-rx * 0.7, ry * 0.75); ctx.quadraticCurveTo(0, ry * 1.12, rx * 0.65, ry * 0.7); ctx.stroke();
  ctx.restore();
}

// ---------------- 관(튜브) 모양 도구: 팔·다리·꼬리 ----------------
/** 중심선(베지어 점들)을 촘촘히 샘플링 */
export function sampleCurve(pts, n = 40) {
  // pts: [[x,y], ...] 를 Catmull-Rom 으로 부드럽게 잇는다
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const m = Math.ceil(n / (pts.length - 1));
    for (let k = 0; k < m; k++) {
      const t = k / m, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((d) => 0.5 * ((2 * p1[d]) + (-p0[d] + p2[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t2 + (-p0[d] + 3 * p1[d] - 3 * p2[d] + p3[d]) * t3)));
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}
function normals(c) {
  return c.map((p, i) => {
    const a = c[Math.max(0, i - 1)], b = c[Math.min(c.length - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    return [-dy / L, dx / L];
  });
}
/** 중심선 + 폭 함수 → 외곽 경로 (fluff: 털 뭉치처럼 가장자리를 물결치게) */
export function tubeShape(center, widthFn, { fluff = 0, fluffFreq = 9, capStart = true, capEnd = true } = {}) {
  const N = normals(center);
  const L = center.length - 1;
  const side = (sg) => center.map((p, i) => {
    const u = i / L, w = widthFn(u) / 2;
    const f = fluff ? Math.max(0, Math.sin(u * fluffFreq * Math.PI * 2 + (sg > 0 ? 0 : 1.7))) * fluff * w : 0;
    return [p[0] + N[i][0] * (w + f) * sg, p[1] + N[i][1] * (w + f) * sg];
  });
  const A = side(1), B = side(-1).reverse();
  // 끝 부분은 바깥으로 볼록한 반원 (베지어 근사: 제어점 = 접선 방향 4/3·r)
  const tan = (i, j) => { const dx = center[j][0] - center[i][0], dy = center[j][1] - center[i][1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
  const tE = tan(L - 1, L), tS = tan(1, 0);
  return (ctx) => {
    ctx.moveTo(A[0][0], A[0][1]);
    for (const p of A) ctx.lineTo(p[0], p[1]);
    if (capEnd) { const k = (widthFn(1) / 2) * 1.33; ctx.bezierCurveTo(A[L][0] + tE[0] * k, A[L][1] + tE[1] * k, B[0][0] + tE[0] * k, B[0][1] + tE[1] * k, B[0][0], B[0][1]); }
    for (const p of B) ctx.lineTo(p[0], p[1]);
    if (capStart) { const k = (widthFn(0) / 2) * 1.33; ctx.bezierCurveTo(B[L][0] + tS[0] * k, B[L][1] + tS[1] * k, A[0][0] + tS[0] * k, A[0][1] + tS[1] * k, A[0][0], A[0][1]); }
    ctx.closePath();
  };
}
/** 원통처럼 보이게: 중심선을 한쪽으로 옮긴 밝은 줄 + 반대쪽 어두운 줄 (블러) */
export function tubeShading(ctx, center, widthFn, { light = 'rgba(255,255,255,0.85)', dark = 'rgba(80,90,125,0.6)', side = 1, fade = false } = {}) {
  const N = normals(center), L = center.length - 1;
  const stroke = (off, col, wk, blur, op) => {
    ctx.save(); ctx.globalCompositeOperation = op; ctx.filter = `blur(${blur}px)`; ctx.strokeStyle = col; ctx.lineCap = 'butt';
    for (let i = 0; i < L; i++) {
      const u = i / L, w = widthFn(u);
      ctx.globalAlpha = fade ? Math.max(0, Math.min(1, u / 0.18, (1 - u) / 0.18)) : 1; // 관절 쪽 끝은 흐리게
      ctx.lineWidth = w * wk;
      const o = off * w;
      ctx.beginPath(); ctx.moveTo(center[i][0] + N[i][0] * o, center[i][1] + N[i][1] * o); ctx.lineTo(center[i + 1][0] + N[i + 1][0] * o, center[i + 1][1] + N[i + 1][1] * o); ctx.stroke();
    }
    ctx.restore();
  };
  stroke(0.42 * side, dark, 0.5, 6, 'multiply');
  stroke(-0.22 * side, light, 0.22, 4, 'screen');
}
/** 중심선을 따라 일정 간격의 점 위치·법선 */
export function along(center, us) {
  const N = normals(center), L = center.length - 1;
  return us.map(([u, off]) => { const i = Math.round(u * L); return [center[i][0] + N[i][0] * off, center[i][1] + N[i][1] * off, Math.atan2(N[i][1], N[i][0])]; });
}
/** 표범 무늬(로제트): 끊긴 고리 + 안쪽은 살짝 짙게 */
export function rosette(ctx, x, y, r, rot = 0, col = 'rgba(66,70,88,0.85)') {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  ctx.fillStyle = 'rgba(150,150,150,0.22)'; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.75, r * 0.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = col;
  const n = 4;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + 0.3;
    ctx.beginPath(); ctx.ellipse(Math.cos(a) * r, Math.sin(a) * r * 0.8, r * 0.42, r * 0.26, a + Math.PI / 2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// ---------------- 털 질감 ----------------
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/**
 * 모양 안쪽을 털 가닥으로 채운다 (털 결 = flow(x,y) 방향)
 * @param o { bounds:[x0,y0,x1,y1], density(가닥/100단위²), len:[min,max], width:[min,max], flow(x,y)->[dx,dy], color(x,y,r)->css, seed }
 */
export function furStrands(ctx, shape, o) {
  const [x0, y0, x1, y1] = o.bounds;
  const r = rng(o.seed || 7);
  const M = ctx.getTransform();
  ctx.save();
  shape(ctx);
  const pts = [];
  const n = Math.round(((x1 - x0) * (y1 - y0) / 100) * (o.density ?? 6));
  for (let i = 0; i < n; i++) {
    const x = x0 + r() * (x1 - x0), y = y0 + r() * (y1 - y0);
    const p = M.transformPoint({ x, y });
    if (ctx.isPointInPath(p.x, p.y)) pts.push([x, y]);
  }
  ctx.clip();
  ctx.lineCap = 'round';
  for (const [x, y] of pts) {
    const [fx, fy] = o.flow(x, y);
    const l = o.len[0] + r() * (o.len[1] - o.len[0]);
    const bend = (r() - 0.5) * 0.5;
    const ex = x + fx * l, ey = y + fy * l;
    const mx = (x + ex) / 2 - fy * l * bend, my = (y + ey) / 2 + fx * l * bend;
    ctx.strokeStyle = o.color(x, y, r());
    ctx.lineWidth = o.width[0] + r() * (o.width[1] - o.width[0]);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(mx, my, ex, ey); ctx.stroke();
  }
  ctx.restore();
}

/**
 * 윤곽선 털: 모양의 가장자리를 찾아(래스터 마스크) 바깥쪽으로 털 가닥을 그려 보송한 실루엣을 만든다
 * @param o { step(가장자리 샘플 간격, 픽셀), len:[min,max], width:[min,max], color(x,y,r)->css, tilt(털이 기우는 정도), seed, only(x,y)->bool }
 */
export function furEdgeAuto(ctx, shape, o) {
  const c = ctx.canvas, W = c.width, H = c.height;
  const m = makeCanvas(W, H), mx = m.getContext('2d');
  mx.setTransform(ctx.getTransform()); shape(mx); mx.fillStyle = '#000'; mx.fill();
  const a = mx.getImageData(0, 0, W, H).data;
  const A = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : a[(y * W + x) * 4 + 3]);
  const inv = ctx.getTransform().inverse();
  const scale = Math.hypot(ctx.getTransform().a, ctx.getTransform().b) || 1;
  const step = Math.max(2, Math.round((o.step ?? 4) * scale));
  const r = rng(o.seed || 3);
  const strands = [];
  for (let y = 2; y < H - 2; y += step) for (let x = 2; x < W - 2; x += step) {
    const v = A(x, y);
    if (v < 128) continue;
    // 가장자리 판정 + 바깥 방향(알파 기울기 반대)
    const gx = A(x + 3, y) - A(x - 3, y), gy = A(x, y + 3) - A(x, y - 3);
    if (Math.abs(gx) + Math.abs(gy) < 60) continue;
    const L = Math.hypot(gx, gy);
    const p = inv.transformPoint({ x, y });
    if (o.only && !o.only(p.x, p.y)) continue;
    strands.push([p.x, p.y, -gx / L, -gy / L]);
  }
  ctx.save(); ctx.lineCap = 'round';
  for (const [x, y, nx, ny] of strands) {
    for (let k = 0; k < (o.per ?? 2); k++) {
      const l = o.len[0] + r() * (o.len[1] - o.len[0]);
      const tilt = (o.tilt ?? 0.4) * (r() - 0.3);
      const dx = nx * Math.cos(tilt) - ny * Math.sin(tilt), dy = nx * Math.sin(tilt) + ny * Math.cos(tilt);
      const sx = x - nx * l * 0.55 + (r() - 0.5) * 3, sy = y - ny * l * 0.55 + (r() - 0.5) * 3;
      const ex = sx + dx * l, ey = sy + dy * l;
      ctx.strokeStyle = o.color(x, y, r());
      ctx.lineWidth = o.width[0] + r() * (o.width[1] - o.width[0]);
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo((sx + ex) / 2 + dy * l * 0.28, (sy + ey) / 2 - dx * l * 0.28, ex, ey); ctx.stroke();
    }
  }
  ctx.restore();
}

/** 조명 방향(왼쪽 위)에 따른 털 색: 밝은색~어두운색 사이 + 약간의 무작위 */
export function furColor(light, dark, { lx = -0.004, ly = -0.004, base = 0.55, alpha = 0.55, spots = null, spotColor = '60,64,80' } = {}) {
  const L = light.match(/\d+/g).map(Number), D = dark.match(/\d+/g).map(Number);
  return (x, y, rr) => {
    if (spots && spots(x, y)) return `rgba(${spotColor},${0.3 + rr * 0.3})`;
    const t = Math.max(0, Math.min(1, base + x * lx + y * ly + (rr - 0.5) * 0.3));
    const c = L.map((v, i) => Math.round(D[i] + (v - D[i]) * t));
    return `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;
  };
}

/** 로제트(표범 무늬) 영역 판정기: 끊긴 고리 모양 안에 있으면 true */
export function rosetteMask(list) {
  return (x, y) => {
    for (const [cx, cy, r, rot] of list) {
      const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy);
      if (d > r * 1.5) continue;
      const ang = Math.atan2(dy, dx) - (rot || 0);
      const ring = Math.abs(d - r) < r * 0.34;
      const gap = Math.cos(ang * 4) > 0.55; // 고리가 군데군데 끊김
      if (ring && !gap) return true;
    }
    return false;
  };
}
