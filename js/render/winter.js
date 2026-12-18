// 겨울 축제 배경 4종 + 움직이는 효과(눈, 오로라, 전구, 샹들리에, 불꽃)
// 배경의 정적인 부분은 오프스크린 캔버스에 한 번만 그리고, 매 프레임은 움직이는 요소만 그린다.
import { mulberry32 } from '../vision/virtualPlayers.js';

export const W = 1920, H = 1080;
const TAU = Math.PI * 2;

function canvas() { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; }
function lin(ctx, y0, y1, stops) { const g = ctx.createLinearGradient(0, y0, 0, y1); stops.forEach(([o, c]) => g.addColorStop(o, c)); return g; }
function rad(ctx, x, y, r, stops) { const g = ctx.createRadialGradient(x, y, 0, x, y, r); stops.forEach(([o, c]) => g.addColorStop(o, c)); return g; }
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

// 지붕 위 눈 (둥근 덩어리 + 고드름)
function snowCap(ctx, x, y, w, rng) {
  ctx.fillStyle = '#f4f9ff';
  ctx.beginPath(); ctx.moveTo(x - 6, y + 4);
  for (let i = 0; i <= 6; i++) { const xx = x - 6 + ((w + 12) * i) / 6; ctx.quadraticCurveTo(xx - (w + 12) / 12, y - 9 - rng() * 6, xx, y + 1); }
  ctx.lineTo(x + w + 6, y + 8); ctx.lineTo(x - 6, y + 8); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(200,230,255,0.9)';
  for (let i = 0; i < w / 18; i++) { const ix = x + 6 + rng() * (w - 12); const ih = 5 + rng() * 12; ctx.beginPath(); ctx.moveTo(ix - 2.5, y + 7); ctx.lineTo(ix + 2.5, y + 7); ctx.lineTo(ix, y + 7 + ih); ctx.fill(); }
}

function stars(ctx, rng, n, yMax) {
  for (let i = 0; i < n; i++) { ctx.globalAlpha = 0.3 + rng() * 0.7; ctx.fillStyle = '#fff'; const r = 0.6 + rng() * 1.6; ctx.fillRect(rng() * W, rng() * yMax, r, r); }
  ctx.globalAlpha = 1;
}

function pine(ctx, x, y, h, col, snow = true) {
  ctx.fillStyle = col;
  for (let k = 0; k < 3; k++) {
    const yy = y - h * (0.25 + k * 0.27), ww = h * (0.42 - k * 0.1);
    ctx.beginPath(); ctx.moveTo(x, yy - h * 0.32); ctx.lineTo(x + ww, yy + h * 0.12); ctx.lineTo(x - ww, yy + h * 0.12); ctx.closePath(); ctx.fill();
    if (snow) { ctx.fillStyle = 'rgba(240,248,255,0.85)'; ctx.beginPath(); ctx.moveTo(x, yy - h * 0.32); ctx.lineTo(x + ww * 0.45, yy - h * 0.12); ctx.lineTo(x - ww * 0.45, yy - h * 0.12); ctx.closePath(); ctx.fill(); ctx.fillStyle = col; }
  }
  ctx.fillRect(x - h * 0.04, y - h * 0.1, h * 0.08, h * 0.1);
}

// 건물 한 채 (창문·눈 지붕·차양)
function building(ctx, rng, x, w, h, base, col, win, opts = {}) {
  const y = base - h;
  ctx.fillStyle = col; rr(ctx, x, y, w, h + 4, opts.round ? 18 : 4); ctx.fill();
  // 창문 (따뜻한 불빛)
  const cols = Math.max(1, Math.floor((w - 20) / (opts.big ? 44 : 30)));
  const rows = Math.max(1, Math.floor((h - 50) / (opts.big ? 60 : 40)));
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (rng() < 0.18) continue;
    const ww = opts.big ? 26 : 14, wh = opts.big ? 38 : 20;
    const wx = x + 12 + c * ((w - 24) / cols) + ((w - 24) / cols - ww) / 2, wy = y + 30 + r * ((h - 50) / rows);
    ctx.fillStyle = rng() < 0.75 ? win : 'rgba(40,50,90,0.9)';
    rr(ctx, wx, wy, ww, wh, opts.arch ? ww / 2 : 3); ctx.fill();
  }
  if (opts.door) { ctx.fillStyle = '#4a2e3f'; rr(ctx, x + w / 2 - opts.door / 2, base - opts.door * 1.6, opts.door, opts.door * 1.6, opts.door / 2); ctx.fill(); ctx.fillStyle = win; ctx.fillRect(x + w / 2 - 2, base - opts.door * 1.4, 4, opts.door * 1.2); }
  if (opts.awning) { const aw = Math.min(w - 10, 160); for (let i = 0; i < 8; i++) { ctx.fillStyle = i % 2 ? '#fff4ea' : opts.awning; ctx.beginPath(); const ax = x + (w - aw) / 2 + (aw / 8) * i; ctx.moveTo(ax, base - 120); ctx.lineTo(ax + aw / 8, base - 120); ctx.lineTo(ax + aw / 8, base - 96); ctx.arc(ax + aw / 16, base - 96, aw / 16, 0, Math.PI); ctx.closePath(); ctx.fill(); } }
  snowCap(ctx, x, y, w, rng);
}

// ---------------- 1. 눈 내리는 축제 거리 (OPENING / 준비 화면) ----------------
export function paintStreet() {
  const c = canvas(), ctx = c.getContext('2d'), rng = mulberry32(11);
  ctx.fillStyle = lin(ctx, 0, 760, [[0, '#1d2a6b'], [0.45, '#5a4fa6'], [0.75, '#e48aa8'], [1, '#ffc99a']]); ctx.fillRect(0, 0, W, H);
  stars(ctx, rng, 60, 260);
  // 먼 설산
  ctx.fillStyle = '#9e9ad6';
  ctx.beginPath(); ctx.moveTo(0, 620); for (let x = 0; x <= W; x += 120) ctx.lineTo(x, 560 - Math.abs(Math.sin(x * 0.004)) * 140 - rng() * 30); ctx.lineTo(W, 760); ctx.lineTo(0, 760); ctx.fill();
  // 먼 도시
  for (let x = 120; x < W - 100; x += 46 + rng() * 40) { const h = 80 + rng() * 200; ctx.fillStyle = '#6c63b5'; ctx.fillRect(x, 690 - h, 40 + rng() * 30, h); ctx.fillStyle = 'rgba(255,220,150,0.5)'; for (let k = 0; k < h / 26; k++) if (rng() < 0.4) ctx.fillRect(x + 8 + rng() * 20, 700 - h + k * 26, 6, 8); }
  // 가까운 건물 (왼쪽·오른쪽) — 크기가 제각각인 동물 도시
  const warm = 'rgba(255,205,120,0.95)';
  building(ctx, rng, -20, 230, 520, 780, '#3b2f6b', warm, { door: 34, awning: '#ff5a6e' });
  building(ctx, rng, 220, 170, 380, 780, '#5a3f7a', warm, { arch: true });
  building(ctx, rng, 380, 120, 250, 780, '#2f4f86', warm, { round: true });
  // 생쥐 크기의 작은 집들
  for (let i = 0; i < 5; i++) building(ctx, rng, 30 + i * 46, 40, 44 + rng() * 20, 860, ['#ff8fa8', '#7ad7ff', '#ffd23e', '#b48cff', '#7dff9a'][i], 'rgba(255,240,180,1)', {});
  building(ctx, rng, W - 250, 270, 560, 780, '#3b2f6b', warm, { door: 70, big: true }); // 기린 키 높이의 큰 문
  building(ctx, rng, W - 420, 180, 400, 780, '#2f4f86', warm, { awning: '#2ec4b6' });
  building(ctx, rng, W - 530, 120, 260, 780, '#5a3f7a', warm, { arch: true });
  // 눈 쌓인 거리
  ctx.fillStyle = lin(ctx, 760, H, [[0, '#dbe8ff'], [0.5, '#c4d6f5'], [1, '#a9bde6']]); ctx.fillRect(0, 760, W, H - 760);
  ctx.fillStyle = 'rgba(255,255,255,0.7)'; for (let i = 0; i < 40; i++) { ctx.beginPath(); ctx.ellipse(rng() * W, 780 + rng() * 300, 60 + rng() * 120, 6 + rng() * 8, 0, 0, TAU); ctx.fill(); }
  // 가로등
  for (const x of [560, 1360]) { ctx.fillStyle = '#2a2448'; ctx.fillRect(x - 5, 560, 10, 220); ctx.fillStyle = rad(ctx, x, 560, 90, [[0, 'rgba(255,220,150,0.9)'], [1, 'rgba(255,200,120,0)']]); ctx.beginPath(); ctx.arc(x, 560, 90, 0, TAU); ctx.fill(); ctx.fillStyle = '#ffe9b0'; ctx.beginPath(); ctx.arc(x, 560, 14, 0, TAU); ctx.fill(); snowCap(ctx, x - 16, 545, 32, rng); }
  // 퍼레이드 무대(꽃수레) + 100주년 현수막
  ctx.fillStyle = lin(ctx, 700, 790, [[0, '#ff6a8a'], [1, '#c23c6a']]); rr(ctx, 600, 712, 720, 70, 20); ctx.fill();
  ctx.fillStyle = '#ffd23e'; for (let x = 620; x < 1300; x += 40) { ctx.beginPath(); ctx.arc(x, 714, 9, 0, TAU); ctx.fill(); }
  snowCap(ctx, 600, 708, 720, rng);
  ctx.strokeStyle = '#26173d'; ctx.lineWidth = 5;
  rr(ctx, 880, 722, 160, 52, 20); ctx.fillStyle = lin(ctx, 722, 774, [[0, '#ffe27a'], [1, '#ffb43e']]); ctx.fill(); ctx.stroke();
  ctx.font = '700 40px "ZF Fredoka", "ZF Jua", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#26173d'; ctx.fillText('100th', 960, 750);
  return c;
}

// ---------------- 2. 얼어붙은 습지 겨울 야시장 (GROOVE) ----------------
export function paintMarket() {
  const c = canvas(), ctx = c.getContext('2d'), rng = mulberry32(22);
  ctx.fillStyle = lin(ctx, 0, 700, [[0, '#0b1640'], [0.6, '#1f3a7a'], [1, '#3d6aa8']]); ctx.fillRect(0, 0, W, H);
  stars(ctx, rng, 140, 420);
  ctx.fillStyle = rad(ctx, 1600, 160, 120, [[0, '#fffbe8'], [0.35, '#fff1c0'], [1, 'rgba(255,240,200,0)']]); ctx.beginPath(); ctx.arc(1600, 160, 120, 0, TAU); ctx.fill();
  // 눈 덮인 소나무 숲
  for (let i = 0; i < 46; i++) pine(ctx, rng() * W, 640 + rng() * 30, 140 + rng() * 120, i % 2 ? '#123a4a' : '#174a52');
  // 얼음 바닥
  ctx.fillStyle = lin(ctx, 660, H, [[0, '#9fe0f5'], [0.4, '#6fb8e0'], [1, '#3a77b8']]); ctx.fillRect(0, 660, W, H - 660);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 3;
  for (let i = 0; i < 26; i++) { const x = rng() * W, y = 700 + rng() * 360; ctx.beginPath(); ctx.ellipse(x, y, 80 + rng() * 160, 10 + rng() * 22, rng() * 0.3 - 0.15, rng() * 3, rng() * 3 + 2.5); ctx.stroke(); }
  // 갈대 (눈 얹힌 부들)
  for (let i = 0; i < 60; i++) { const x = i < 30 ? rng() * 380 : W - rng() * 380, y = 680 + rng() * 60; ctx.strokeStyle = '#2d5a3c'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x, y + 40); ctx.quadraticCurveTo(x + 6, y, x + 3, y - 40 - rng() * 30); ctx.stroke(); ctx.fillStyle = '#7a4a2a'; ctx.fillRect(x, y - 50 - rng() * 20, 7, 22); ctx.fillStyle = '#f4f9ff'; ctx.fillRect(x - 1, y - 58, 9, 5); }
  // 노점 (줄무늬 차양 + 따뜻한 불빛)
  const stall = (x, w, aw) => {
    ctx.fillStyle = rad(ctx, x + w / 2, 640, w, [[0, 'rgba(255,190,100,0.55)'], [1, 'rgba(255,190,100,0)']]); ctx.fillRect(x - w / 2, 500, w * 2, 300);
    ctx.fillStyle = '#6b3f2a'; ctx.fillRect(x, 560, w, 130); ctx.fillStyle = '#ffcf8a'; ctx.fillRect(x + 12, 590, w - 24, 60);
    ctx.fillStyle = '#4a2a1c'; ctx.fillRect(x + 8, 650, w - 16, 18);
    for (let i = 0; i < 8; i++) { ctx.fillStyle = i % 2 ? '#fff4ea' : aw; ctx.beginPath(); const ax = x - 10 + ((w + 20) / 8) * i; ctx.moveTo(ax, 520); ctx.lineTo(ax + (w + 20) / 8, 520); ctx.lineTo(ax + (w + 20) / 8, 556); ctx.arc(ax + (w + 20) / 16, 556, (w + 20) / 16, 0, Math.PI); ctx.closePath(); ctx.fill(); }
    snowCap(ctx, x - 10, 516, w + 20, rng);
    // 얼음 위 반사
    ctx.fillStyle = 'rgba(255,200,120,0.25)'; ctx.fillRect(x + 20, 700, w - 40, 120);
  };
  stall(60, 220, '#ff5a6e'); stall(330, 180, '#2ec4b6'); stall(W - 280, 220, '#ffd23e'); stall(W - 520, 190, '#b48cff');
  // 중앙 아이스 무대 (얼음 위 원형 무대)
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(960, 760, 420, 70, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 4; ctx.stroke();
  return c;
}

// ---------------- 3. 눈 덮인 구역의 겨울 갈라장 (CHALLENGE) ----------------
export function paintGala() {
  const c = canvas(), ctx = c.getContext('2d'), rng = mulberry32(33);
  ctx.fillStyle = lin(ctx, 0, H, [[0, '#0d2340'], [0.6, '#163a5c'], [1, '#0a1a30']]); ctx.fillRect(0, 0, W, H);
  // 큰 아치 창문 (밖에는 눈 내리는 밤)
  const win = (x, w) => {
    ctx.fillStyle = lin(ctx, 150, 650, [[0, '#1d3f7a'], [1, '#6a8fcf']]);
    ctx.beginPath(); ctx.moveTo(x, 650); ctx.lineTo(x, 150 + w / 2); ctx.arc(x + w / 2, 150 + w / 2, w / 2, Math.PI, 0); ctx.lineTo(x + w, 650); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.clip();
    for (let i = 0; i < 8; i++) pine(ctx, x + rng() * w, 650, 120 + rng() * 80, '#3d5a8a');
    ctx.restore();
    ctx.strokeStyle = '#e9c46a'; ctx.lineWidth = 10; ctx.stroke();
    ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x + w / 2, 150); ctx.lineTo(x + w / 2, 650); ctx.moveTo(x, 420); ctx.lineTo(x + w, 420); ctx.stroke();
  };
  for (const x of [170, 560, 1160, 1550]) win(x, 200);
  // 금빛 기둥
  for (const x of [120, 430, 820, 1100, 1490, 1800]) {
    ctx.fillStyle = lin(ctx, 0, 0, [[0, '#f6d58a'], [1, '#c99a3e']]);
    const g = ctx.createLinearGradient(x - 20, 0, x + 20, 0); g.addColorStop(0, '#b98a35'); g.addColorStop(0.5, '#ffe9a8'); g.addColorStop(1, '#a87a2a');
    ctx.fillStyle = g; ctx.fillRect(x - 18, 120, 36, 600);
    ctx.fillRect(x - 28, 110, 56, 16); ctx.fillRect(x - 28, 700, 56, 20);
  }
  // 천장 몰딩
  ctx.fillStyle = '#0a1a30'; ctx.fillRect(0, 0, W, 110);
  ctx.strokeStyle = '#e9c46a'; ctx.lineWidth = 6;
  for (let x = 0; x < W; x += 240) { ctx.beginPath(); ctx.arc(x + 120, 110, 120, Math.PI, 0); ctx.stroke(); }
  ctx.fillStyle = '#e9c46a'; ctx.fillRect(0, 104, W, 8);
  // 커튼
  for (const sg of [-1, 1]) {
    const x0 = sg < 0 ? 0 : W;
    ctx.fillStyle = lin(ctx, 0, H, [[0, '#2f7bbf'], [1, '#1a4a8a']]);
    ctx.beginPath(); ctx.moveTo(x0, 0); ctx.lineTo(x0 - sg * 200, 0); ctx.quadraticCurveTo(x0 - sg * 90, 420, x0 - sg * 150, 780); ctx.lineTo(x0, 780); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.lineWidth = 3; for (let k = 1; k < 5; k++) { ctx.beginPath(); ctx.moveTo(x0 - sg * 40 * k, 0); ctx.quadraticCurveTo(x0 - sg * 30 * k, 400, x0 - sg * 32 * k, 780); ctx.stroke(); }
    ctx.fillStyle = '#e9c46a'; ctx.beginPath(); ctx.arc(x0 - sg * 120, 420, 14, 0, TAU); ctx.fill();
  }
  // 광택 바닥 + 레드카펫
  ctx.fillStyle = lin(ctx, 720, H, [[0, '#cfe3f7'], [1, '#7fa3cc']]); ctx.fillRect(0, 720, W, H - 720);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
  for (let i = -12; i <= 12; i++) { ctx.beginPath(); ctx.moveTo(960 + i * 80, 720); ctx.lineTo(960 + i * 220, H); ctx.stroke(); }
  for (let y = 760; y < H; y += (y - 700) * 0.35) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  ctx.fillStyle = '#b8264a'; ctx.beginPath(); ctx.moveTo(880, 720); ctx.lineTo(1040, 720); ctx.lineTo(1180, H); ctx.lineTo(740, H); ctx.closePath(); ctx.fill();
  // 무대 (금테 반원)
  ctx.fillStyle = lin(ctx, 640, 740, [[0, '#f4f8ff'], [1, '#b7cbe6']]); ctx.beginPath(); ctx.ellipse(960, 720, 520, 60, 0, Math.PI, 0); ctx.lineTo(1480, 745); ctx.ellipse(960, 745, 520, 60, 0, 0, Math.PI); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#e9c46a'; ctx.lineWidth = 6; ctx.stroke();
  // 무대 뒤 대형 눈꽃 장식
  ctx.save(); ctx.translate(960, 400); ctx.strokeStyle = 'rgba(200,240,255,0.55)'; ctx.lineWidth = 10; ctx.lineCap = 'round';
  for (let k = 0; k < 6; k++) { ctx.rotate(Math.PI / 3); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -170); ctx.moveTo(0, -100); ctx.lineTo(-40, -140); ctx.moveTo(0, -100); ctx.lineTo(40, -140); ctx.stroke(); }
  ctx.restore();
  return c;
}

// ---------------- 4. 오로라 피날레 (FINALE / 타이틀 / 결과) ----------------
export function paintFinale() {
  const c = canvas(), ctx = c.getContext('2d'), rng = mulberry32(44);
  ctx.fillStyle = lin(ctx, 0, 760, [[0, '#040a26'], [0.6, '#10204e'], [1, '#2b3f7e']]); ctx.fillRect(0, 0, W, H);
  stars(ctx, rng, 220, 600);
  // 설원 언덕 + 도시 불빛
  ctx.fillStyle = '#3b4f8f'; ctx.beginPath(); ctx.moveTo(0, 690); for (let x = 0; x <= W; x += 80) ctx.lineTo(x, 640 - Math.sin(x * 0.003 + 1) * 50 - rng() * 10); ctx.lineTo(W, 760); ctx.lineTo(0, 760); ctx.fill();
  for (let x = 40; x < W; x += 30 + rng() * 40) { const h = 30 + rng() * 120; ctx.fillStyle = '#26326a'; ctx.fillRect(x, 700 - h, 22 + rng() * 22, h); ctx.fillStyle = 'rgba(255,214,140,0.8)'; for (let k = 0; k < h / 18; k++) if (rng() < 0.5) ctx.fillRect(x + 4 + rng() * 12, 706 - h + k * 18, 4, 5); }
  // 얼음 기둥 무대
  ctx.fillStyle = lin(ctx, 700, H, [[0, '#e8f3ff'], [1, '#a9c4ea']]); ctx.fillRect(0, 720, W, H - 720);
  for (const [x, h] of [[300, 360], [520, 300], [1400, 300], [1620, 360]]) {
    const g = ctx.createLinearGradient(x - 40, 0, x + 40, 0); g.addColorStop(0, 'rgba(150,220,255,0.55)'); g.addColorStop(0.5, 'rgba(230,250,255,0.85)'); g.addColorStop(1, 'rgba(120,190,240,0.55)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - 36, 730); ctx.lineTo(x - 26, 730 - h); ctx.lineTo(x, 730 - h - 40); ctx.lineTo(x + 26, 730 - h); ctx.lineTo(x + 36, 730); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 3; ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(200,240,255,0.8)'; ctx.lineWidth = 12; ctx.beginPath(); ctx.arc(960, 760, 560, Math.PI * 1.06, Math.PI * 1.94); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.ellipse(960, 760, 560, 70, 0, 0, TAU); ctx.fill();
  return c;
}

// ================= 움직이는 효과 =================
export class Snow {
  constructor(n = 260) {
    const r = mulberry32(5);
    this.f = Array.from({ length: n }, (_, i) => ({ x: r() * W, y: r() * H, z: 0.3 + r() * 0.9, ph: r() * TAU, k: i / n }));
  }
  draw(ctx, dt, density = 0.4, wind = 0) {
    ctx.fillStyle = '#ffffff';
    for (const p of this.f) {
      if (p.k > density) continue;
      p.y += (30 + 60 * p.z) * dt; p.x += (Math.sin(p.ph += dt * 1.3) * 18 + wind * 60) * p.z * dt;
      if (p.y > H + 10) { p.y = -10; p.x = Math.random() * W; }
      if (p.x < -10) p.x = W + 10; if (p.x > W + 10) p.x = -10;
      ctx.globalAlpha = 0.45 + p.z * 0.5;
      ctx.beginPath(); ctx.arc(p.x, p.y, 1.2 + p.z * 3, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

export class Aurora {
  // 저해상도 캔버스(1/6)에 미리 만든 색 띠를 늘려 붙이고 확대 → 부드럽고 가벼움.
  // 오로라는 천천히 움직이므로 3프레임마다 한 번만 다시 그린다.
  constructor() {
    this.buf = document.createElement('canvas'); this.buf.width = 320; this.buf.height = 180;
    this.bctx = this.buf.getContext('2d');
    this.strips = ['93,255,176', '106,209,255', '199,139,255'].map((col, k) => {
      const c = document.createElement('canvas'); c.width = 1; c.height = 64;
      const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 0, 64);
      g.addColorStop(0, `rgba(${col},0)`); g.addColorStop(0.25, `rgba(${col},${0.34 + k * 0.05})`); g.addColorStop(1, `rgba(${col},0)`);
      x.fillStyle = g; x.fillRect(0, 0, 1, 64); return c;
    });
    this.frame = 0;
  }
  _update(t, yBase) {
    const b = this.bctx, S = 1 / 6;
    b.clearRect(0, 0, 320, 180);
    b.globalCompositeOperation = 'lighter';
    this.strips.forEach((strip, k) => {
      for (let x = 0; x < 320; x += 3) {
        const X = x / S;
        const y = (yBase + k * 50 + Math.sin(X * 0.004 + t * (0.25 + k * 0.08) + k) * 60 + Math.sin(X * 0.011 - t * 0.4) * 22) * S;
        const h = (220 + Math.sin(X * 0.007 + t * 0.6 + k * 2) * 90) * S;
        b.drawImage(strip, x, y, 3.6, h);
      }
    });
  }
  draw(ctx, t, strength = 0.6, yBase = 120) {
    if (this.frame++ % (this.slow ? 8 : 3) === 0 || this.lastBase !== yBase) { this._update(t, yBase); this.lastBase = yBase; }
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = strength; ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.buf, 0, 0, W, H);
    ctx.restore();
  }
}

/** 이어진 전구 줄 (반짝임) */
export class StringLights {
  constructor(lines) {
    this.bulbs = [];
    const cols = ['#ffd23e', '#ff5a6e', '#7ad7ff', '#7dff9a', '#ffb0e0'];
    lines.forEach(([x0, y0, x1, y1, sag], li) => {
      const n = Math.floor(Math.hypot(x1 - x0, y1 - y0) / 34);
      for (let i = 0; i <= n; i++) { const u = i / n; this.bulbs.push({ x: x0 + (x1 - x0) * u, y: y0 + (y1 - y0) * u + Math.sin(u * Math.PI) * sag, c: cols[(i + li) % cols.length], ph: i * 0.7 + li }); }
    });
    this.lines = lines;
  }
  draw(ctx, t, beatPulse = 0) {
    ctx.strokeStyle = 'rgba(30,20,50,0.8)'; ctx.lineWidth = 2;
    for (const [x0, y0, x1, y1, sag] of this.lines) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + sag * 2, x1, y1); ctx.stroke(); }
    for (const b of this.bulbs) {
      const a = 0.55 + 0.45 * Math.sin(t * 3 + b.ph) + beatPulse * 0.3;
      ctx.globalAlpha = Math.max(0.2, Math.min(1, a)) * 0.35; ctx.fillStyle = b.c; ctx.beginPath(); ctx.arc(b.x, b.y + 6, 12, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(b.x, b.y + 6, 5, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

let _glow = null;
function glowSprite() {
  if (_glow) return _glow;
  _glow = document.createElement('canvas'); _glow.width = _glow.height = 128;
  const x = _glow.getContext('2d');
  x.fillStyle = rad(x, 64, 64, 64, [[0, 'rgba(255,240,200,0.5)'], [1, 'rgba(255,240,200,0)']]); x.fillRect(0, 0, 128, 128);
  return _glow;
}

/** 얼음 샹들리에 */
export function chandelier(ctx, x, y, s, t) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.strokeStyle = '#e9c46a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, -200); ctx.lineTo(0, -40); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, -30, 90, 18, 0, 0, TAU); ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU, px = Math.cos(a) * 90, py = -30 + Math.sin(a) * 18;
    const tw = 0.5 + 0.5 * Math.sin(t * 3 + i);
    ctx.fillStyle = `rgba(210,245,255,${0.6 + tw * 0.4})`;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - 7, py + 18); ctx.lineTo(px, py + 42 + (i % 3) * 10); ctx.lineTo(px + 7, py + 18); ctx.closePath(); ctx.fill();
  }
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(glowSprite(), -140, -160, 280, 280);
  ctx.restore();
}

/** 눈꽃 결정 모양 (파티클·판정 효과) */
export function snowflake(ctx, x, y, r, rot = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.beginPath();
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU, ca = Math.cos(a), sa = Math.sin(a);
    ctx.moveTo(0, 0); ctx.lineTo(ca * r, sa * r);
    const bx = ca * r * 0.55, by = sa * r * 0.55, b2 = a + 0.6, b3 = a - 0.6;
    ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(b2) * r * 0.32, by + Math.sin(b2) * r * 0.32);
    ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(b3) * r * 0.32, by + Math.sin(b3) * r * 0.32);
  }
  ctx.stroke(); ctx.restore();
}
