// 100주년 겨울밤 갈라 파티 무대 (배경 그림 + 움직이는 조명 효과)
//  carpet: 레드카펫 도착 (OPENING · 준비 화면)
//  party : 기념홀 앞 파티 (GROOVE)
//  spot  : 스포트라이트 쇼 (CHALLENGE)
//  finale: 불꽃놀이 피날레 (GRAND FINALE · 타이틀 · 결과)
// 무거운 그림(건물·안개·빛줄기·보케)은 모두 처음에 한 번 그려 두고, 매 프레임은 이미지를 겹쳐 붙이기만 한다.
import { mulberry32 } from '../vision/virtualPlayers.js';
import { LOGO_FONT } from './draw.js';

export const W = 1920, H = 1080;
const TAU = Math.PI * 2;
export const GALA = { magenta: '#ff3fb4', pink: '#ff8fd6', violet: '#9b5cff', teal: '#3ef0e0', gold: '#f2c14e', plum: '#2a0f46', night: '#0a0620' };

function cv(w = W, h = H) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function lin(ctx, y0, y1, stops, x0 = 0, x1 = 0) { const g = ctx.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => g.addColorStop(o, c)); return g; }
function rad(ctx, x, y, r, stops) { const g = ctx.createRadialGradient(x, y, 0, x, y, r); stops.forEach(([o, c]) => g.addColorStop(o, c)); return g; }

// ======================= 기본 조각 =======================
function sky(ctx, rng, horizon = 700) {
  ctx.fillStyle = lin(ctx, 0, horizon, [[0, '#04021a'], [0.45, '#120838'], [0.8, '#2e1060'], [1, '#55207a']]);
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i++) {
    const x = rng() * W, y = rng() * horizon * 0.8, r = rng() < 0.08 ? 1.8 : 0.9;
    ctx.globalAlpha = 0.3 + rng() * 0.7; ctx.fillStyle = rng() < 0.2 ? '#ffd6f4' : '#ffffff';
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function mountains(ctx, rng, y, amp, col) {
  ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, H);
  for (let x = 0; x <= W + 40; x += 40) ctx.lineTo(x, y - Math.abs(Math.sin(x * 0.0021 + 1.3)) * amp - Math.sin(x * 0.007) * amp * 0.25 - rng() * 8);
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
}
function snowEdge(ctx, x0, x1, y, h = 9) {
  ctx.fillStyle = '#f4ecff'; ctx.beginPath(); ctx.moveTo(x0 - 4, y + 3);
  const n = Math.max(2, Math.round((x1 - x0) / 26));
  for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n; ctx.quadraticCurveTo(x - (x1 - x0) / n / 2, y - h - (i % 3) * 2, x, y - 1); }
  ctx.lineTo(x1 + 4, y + 3); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(190,160,255,0.45)'; ctx.fillRect(x0, y, x1 - x0, 3);
}
function archPath(ctx, x, y, w, h) { ctx.beginPath(); ctx.moveTo(x - w / 2, y + h); ctx.lineTo(x - w / 2, y + w / 2); ctx.arc(x, y + w / 2, w / 2, Math.PI, 0); ctx.lineTo(x + w / 2, y + h); ctx.closePath(); }

// ======================= 100주년 기념홀 =======================
// 창문 목록 (지역 좌표): [x, y, w, h]
function hallWindows() {
  const L = [];
  for (const sg of [-1, 1]) {
    for (let i = 0; i < 5; i++) { const x = sg * (330 + i * 86); L.push([x, -350, 46, 104], [x, -200, 46, 110]); }
    L.push([sg * 800, -400, 40, 90], [sg * 800, -250, 40, 100], [sg * 800, -110, 40, 90]);
    for (let i = 0; i < 4; i++) L.push([sg * (360 + i * 120), -462, 30, 40]); // 지붕창
  }
  for (const x of [-150, 150]) L.push([x, -470, 96, 290]);
  L.push([0, -500, 120, 330]);
  return L;
}

function drawHall(ctx, cx, by, s, mode = 'full') {
  ctx.save(); ctx.translate(cx, by); ctx.scale(s, s);
  if (mode === 'glow') { // 창문 불빛 번짐만 (박자에 맞춰 밝기 조절용)
    ctx.filter = 'blur(22px)'; ctx.fillStyle = '#ff5cc4';
    for (const [x, y, w, h] of hallWindows()) { archPath(ctx, x, y - 10, w + 26, h + 20); ctx.fill(); }
    ctx.fillStyle = '#ffd0f0'; archPath(ctx, 0, -150, 220, 150); ctx.fill();
    ctx.filter = 'none'; ctx.restore(); return;
  }
  const stone = (y0, y1) => lin(ctx, y0, y1, [[0, '#24164f'], [0.55, '#40287c'], [1, '#8c4cb6']]);
  const roof = (y0, y1) => lin(ctx, y0, y1, [[0, '#2a1f5e'], [1, '#160d38']]);
  // 바깥 원뿔탑
  for (const sg of [-1, 1]) {
    const x = sg * 800;
    ctx.fillStyle = stone(-470, 0); ctx.fillRect(x - 64, -470, 128, 470);
    ctx.fillStyle = lin(ctx, 0, 0, [[0, 'rgba(0,0,20,0.45)'], [0.4, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,20,0.35)']], x - 64, x + 64); ctx.fillRect(x - 64, -470, 128, 470);
    ctx.fillStyle = roof(-690, -470); ctx.beginPath(); ctx.moveTo(x - 86, -466); ctx.lineTo(x, -700); ctx.lineTo(x + 86, -466); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f4ecff'; ctx.beginPath(); ctx.moveTo(x - 86, -466); ctx.lineTo(x - 6, -690); ctx.lineTo(x - 30, -560); ctx.lineTo(x - 52, -520); ctx.closePath(); ctx.globalAlpha = 0.75; ctx.fill(); ctx.globalAlpha = 1;
    snowEdge(ctx, x - 90, x + 90, -466, 12);
    ctx.fillStyle = GALA.gold; ctx.fillRect(x - 3, -740, 6, 44); ctx.beginPath(); ctx.arc(x, -744, 8, 0, TAU); ctx.fill();
  }
  // 날개 건물 + 지붕
  for (const sg of [-1, 1]) {
    const x0 = sg * 270, x1 = sg * 740, xa = Math.min(x0, x1), xb = Math.max(x0, x1);
    ctx.fillStyle = stone(-420, 0); ctx.fillRect(xa, -420, xb - xa, 420);
    ctx.fillStyle = roof(-500, -420); ctx.beginPath(); ctx.moveTo(xa - 10, -418); ctx.lineTo(xa + 30, -500); ctx.lineTo(xb - 30, -500); ctx.lineTo(xb + 10, -418); ctx.closePath(); ctx.fill();
    snowEdge(ctx, xa + 30, xb - 30, -500, 10); snowEdge(ctx, xa - 12, xb + 12, -418, 8);
    ctx.fillStyle = '#a682e0'; ctx.fillRect(xa, -270, xb - xa, 7); ctx.fillRect(xa, -60, xb - xa, 9);
  }
  // 안쪽 탑
  for (const sg of [-1, 1]) {
    const x = sg * 262;
    ctx.fillStyle = stone(-560, 0); ctx.fillRect(x - 48, -560, 96, 560);
    ctx.fillStyle = roof(-660, -560); ctx.beginPath(); ctx.moveTo(x - 60, -556); ctx.lineTo(x, -660); ctx.lineTo(x + 60, -556); ctx.closePath(); ctx.fill();
    snowEdge(ctx, x - 62, x + 62, -556, 10);
    ctx.fillStyle = GALA.gold; ctx.beginPath(); ctx.arc(x, -666, 7, 0, TAU); ctx.fill();
  }
  // 가운데 원형 홀 + 돔
  ctx.fillStyle = stone(-560, 0); ctx.fillRect(-220, -560, 440, 560);
  ctx.fillStyle = lin(ctx, 0, 0, [[0, 'rgba(10,0,30,0.5)'], [0.3, 'rgba(0,0,0,0)'], [0.7, 'rgba(0,0,0,0)'], [1, 'rgba(10,0,30,0.5)']], -220, 220); ctx.fillRect(-220, -560, 440, 560);
  ctx.fillStyle = rad(ctx, -80, -600, 300, [[0, '#6c4cc0'], [0.6, '#33206e'], [1, '#1a0f40']]);
  ctx.beginPath(); ctx.ellipse(0, -556, 236, 170, 0, Math.PI, 0); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(200,170,255,0.35)'; ctx.lineWidth = 4;
  for (const k of [-0.66, -0.33, 0, 0.33, 0.66]) { ctx.beginPath(); ctx.moveTo(k * 236, -556); ctx.quadraticCurveTo(k * 150, -700, 0, -726); ctx.stroke(); }
  ctx.fillStyle = '#f4ecff'; ctx.beginPath(); ctx.ellipse(0, -690, 120, 40, 0, Math.PI, 0); ctx.quadraticCurveTo(60, -660, 0, -666); ctx.quadraticCurveTo(-60, -660, -120, -690); ctx.fill();
  snowEdge(ctx, -236, 236, -556, 10);
  ctx.fillStyle = stone(-790, -720); ctx.fillRect(-34, -790, 68, 70);
  ctx.fillStyle = '#ffd0f0'; ctx.fillRect(-14, -780, 28, 46);
  ctx.fillStyle = roof(-830, -790); ctx.beginPath(); ctx.ellipse(0, -790, 42, 30, 0, Math.PI, 0); ctx.fill();
  ctx.fillStyle = GALA.gold; ctx.fillRect(-3, -880, 6, 70); ctx.beginPath(); ctx.arc(0, -884, 10, 0, TAU); ctx.fill();
  // 원형 홀 돌림띠 · 발코니
  ctx.fillStyle = '#b796ee'; ctx.fillRect(-232, -566, 464, 12);
  // 창문 (분홍 불빛)
  for (const [x, y, w, h] of hallWindows()) {
    ctx.save(); ctx.filter = 'blur(10px)'; ctx.fillStyle = 'rgba(255,80,190,0.55)'; archPath(ctx, x, y - 6, w + 16, h + 12); ctx.fill(); ctx.restore();
    archPath(ctx, x, y, w, h);
    ctx.fillStyle = lin(ctx, y, y + h, [[0, '#fff3fb'], [0.5, '#ffa6e0'], [1, '#ff4fae']]); ctx.fill();
    ctx.strokeStyle = '#5a2380'; ctx.lineWidth = w > 80 ? 5 : 3; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y + 4); ctx.lineTo(x, y + h);
    for (let k = 1; k < (w > 80 ? 6 : 3); k++) { const yy = y + w / 2 + ((h - w / 2) * k) / (w > 80 ? 6 : 3); ctx.moveTo(x - w / 2, yy); ctx.lineTo(x + w / 2, yy); }
    if (w > 80) { ctx.moveTo(x - w / 4, y + w * 0.15); ctx.lineTo(x - w / 4, y + h); ctx.moveTo(x + w / 4, y + w * 0.15); ctx.lineTo(x + w / 4, y + h); }
    ctx.stroke();
  }
  // 발코니
  ctx.fillStyle = '#cdb6f2'; ctx.fillRect(-270, -168, 540, 16);
  ctx.fillStyle = '#9e7fd6'; for (let x = -262; x <= 262; x += 17) ctx.fillRect(x - 3, -204, 6, 36);
  ctx.fillStyle = '#e2d2ff'; ctx.fillRect(-276, -210, 552, 9);
  snowEdge(ctx, -276, 276, -210, 8);
  // 정문 (무대 역광이 새어 나오는 큰 아치)
  ctx.save(); ctx.filter = 'blur(16px)'; ctx.fillStyle = 'rgba(255,200,240,0.9)'; archPath(ctx, 0, -150, 240, 160); ctx.fill(); ctx.restore();
  archPath(ctx, 0, -146, 200, 146); ctx.fillStyle = lin(ctx, -146, 0, [[0, '#ffffff'], [1, '#ffc2ec']]); ctx.fill();
  // 100주년 메달
  ctx.fillStyle = lin(ctx, -320, -240, [[0, '#ffe9a8'], [1, '#c98a2a']]); ctx.beginPath(); ctx.arc(0, -250, 34, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#fff3c8'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#5a1f6e'; ctx.font = `700 30px ${LOGO_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('100', 0, -248);
  // 날개 사이 세로 현수막
  for (const x of [-420, -590, 420, 590]) {
    ctx.fillStyle = lin(ctx, -400, -120, [[0, '#ff4fae'], [1, '#c2186e']]);
    ctx.beginPath(); ctx.moveTo(x - 20, -404); ctx.lineTo(x + 20, -404); ctx.lineTo(x + 20, -112); ctx.lineTo(x, -126); ctx.lineTo(x - 20, -112); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = GALA.gold; ctx.lineWidth = 3; ctx.stroke();
    ctx.strokeStyle = '#fff3c8'; ctx.lineWidth = 3; flakeAt(ctx, x, -300, 13);
  }
  ctx.restore();
}
function flakeAt(ctx, x, y, r) { ctx.beginPath(); for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } ctx.stroke(); }

// 바닥 · 레드카펫 · 금색 기둥과 벨벳 로프
function plaza(ctx, rng, top, { carpet = true, stageY = 0 } = {}) {
  ctx.fillStyle = lin(ctx, top, H, [[0, '#2a0f48'], [1, '#0e041c']]); ctx.fillRect(0, top, W, H - top);
  ctx.fillStyle = rad(ctx, 960, top + 40, 900, [[0, 'rgba(255,80,190,0.4)'], [1, 'rgba(255,80,190,0)']]); ctx.fillRect(0, top, W, H - top);
  // 눈 쌓인 양옆
  for (const sg of [-1, 1]) {
    const x0 = sg < 0 ? 0 : W;
    ctx.fillStyle = lin(ctx, top, H, [[0, '#d9c8ff'], [1, '#8a6cc8']]);
    ctx.beginPath(); ctx.moveTo(x0, top - 10); ctx.quadraticCurveTo(x0 - sg * 300, top + 10, x0 - sg * 420, H); ctx.lineTo(x0, H); ctx.closePath(); ctx.fill();
  }
  if (!carpet) return;
  const cy = stageY || top + 40;
  const edge = (u, sg) => 960 + sg * (110 + u * 330);
  ctx.fillStyle = lin(ctx, cy, H, [[0, '#a0123e'], [0.4, '#d81e57'], [1, '#ff2e68']]);
  ctx.beginPath(); ctx.moveTo(edge(0, -1), cy); ctx.lineTo(edge(0, 1), cy); ctx.lineTo(edge(1, 1), H); ctx.lineTo(edge(1, -1), H); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,190,220,0.25)'; ctx.beginPath(); ctx.moveTo(960 - 30, cy); ctx.lineTo(960 + 30, cy); ctx.lineTo(960 + 120, H); ctx.lineTo(960 - 120, H); ctx.closePath(); ctx.fill();
  for (const sg of [-1, 1]) {
    let prev = null;
    for (const u of [0.04, 0.22, 0.48, 0.82]) {
      const y = cy + (H - cy) * u, k = 0.45 + u * 1.1, x = edge(u, sg) + sg * 40 * k;
      if (prev) rope(ctx, prev[0], prev[1] - 70 * prev[2], x, y - 70 * k, 22 * k);
      post(ctx, x, y, k); prev = [x, y, k];
    }
  }
}
export function post(ctx, x, y, k) {
  const g = ctx.createLinearGradient(x - 6 * k, 0, x + 6 * k, 0); g.addColorStop(0, '#9a6a1c'); g.addColorStop(0.45, '#fff0b8'); g.addColorStop(1, '#8a5a10');
  ctx.fillStyle = g; ctx.fillRect(x - 5 * k, y - 74 * k, 10 * k, 74 * k);
  ctx.beginPath(); ctx.ellipse(x, y, 18 * k, 6 * k, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(x, y - 78 * k, 9 * k, 0, TAU); ctx.fill();
}
export function rope(ctx, x0, y0, x1, y1, sag) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#7a0a2e'; ctx.lineWidth = Math.max(3, sag * 0.5);
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + sag * 2, x1, y1); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,120,170,0.7)'; ctx.lineWidth = Math.max(1, sag * 0.14);
  ctx.beginPath(); ctx.moveTo(x0, y0 - 2); ctx.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + sag * 2 - 3, x1, y1 - 2); ctx.stroke();
}

// 무대 (반원 + 금테 + 마키 전구)
function stagePlatform(ctx, cx, y, rx) {
  ctx.fillStyle = lin(ctx, y - 60, y + 50, [[0, '#ffe6f6'], [1, '#c9a0e6']]);
  ctx.beginPath(); ctx.ellipse(cx, y, rx, 58, 0, Math.PI, 0); ctx.lineTo(cx + rx, y + 34); ctx.ellipse(cx, y + 34, rx, 58, 0, 0, Math.PI); ctx.closePath(); ctx.fill();
  ctx.fillStyle = lin(ctx, y, y + 92, [[0, '#4a1a6a'], [1, '#22093a']]);
  ctx.beginPath(); ctx.ellipse(cx, y + 34, rx, 58, 0, 0, Math.PI); ctx.lineTo(cx - rx, y); ctx.ellipse(cx, y, rx, 58, 0, Math.PI, 0, true); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = GALA.gold; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.ellipse(cx, y, rx, 58, 0, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(cx, y + 34, rx, 58, 0, 0, Math.PI); ctx.stroke();
  for (let a = 0.06; a < Math.PI - 0.05; a += 0.07) { // 마키 전구
    const x = cx + Math.cos(a) * rx, yy = y + 18 + Math.sin(a) * 58;
    ctx.fillStyle = 'rgba(255,220,140,0.35)'; ctx.beginPath(); ctx.arc(x, yy, 9, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff4c8'; ctx.beginPath(); ctx.arc(x, yy, 3.6, 0, TAU); ctx.fill();
  }
}

// 장식 전나무 (눈 + 전구)
function tree(ctx, rng, x, y, h) {
  ctx.fillStyle = '#1a2a4a';
  for (let k = 0; k < 4; k++) { const w = h * (0.42 - k * 0.08), yy = y - k * h * 0.22; ctx.beginPath(); ctx.moveTo(x - w, yy); ctx.lineTo(x, yy - h * 0.38); ctx.lineTo(x + w, yy); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#f0e6ff'; ctx.fillRect(x - w * 0.7, yy - 4, w * 1.4, 4); ctx.fillStyle = '#1a2a4a'; }
  for (let i = 0; i < h / 7; i++) { const u = rng(), yy = y - u * h * 0.9, w = (1 - u) * h * 0.38; ctx.fillStyle = ['#ffd23e', '#ff5fc8', '#3ef0e0', '#ffffff'][i % 4]; ctx.beginPath(); ctx.arc(x + (rng() * 2 - 1) * w, yy, 2.6, 0, TAU); ctx.fill(); }
}

// 하얀 리무진 (오른쪽 뒷문이 열린 채)
function limo(ctx, x, y, L) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.beginPath(); ctx.ellipse(L / 2, 4, L * 0.55, 18, 0, 0, TAU); ctx.fill();
  const body = new Path2D(); body.moveTo(0, -40); body.quadraticCurveTo(0, -70, 40, -76); body.lineTo(90, -80); body.quadraticCurveTo(120, -132, 170, -134); body.lineTo(L - 150, -134); body.quadraticCurveTo(L - 100, -132, L - 76, -84); body.lineTo(L - 20, -78); body.quadraticCurveTo(L, -70, L, -40); body.lineTo(L, -14); body.lineTo(0, -14); body.closePath();
  ctx.fillStyle = lin(ctx, -134, -14, [[0, '#ffffff'], [0.5, '#f2e6f6'], [0.8, '#d8b8e6'], [1, '#ff9fd0']]); ctx.fill(body);
  ctx.fillStyle = 'rgba(255,90,180,0.35)'; ctx.fillRect(0, -44, L, 30); // 카펫 반사
  ctx.fillStyle = '#2a1840'; ctx.beginPath(); ctx.moveTo(130, -88); ctx.quadraticCurveTo(150, -124, 176, -124); ctx.lineTo(L - 160, -124); ctx.quadraticCurveTo(L - 120, -122, L - 104, -88); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#f6eefa'; ctx.lineWidth = 6; for (let xx = 260; xx < L - 160; xx += 150) { ctx.beginPath(); ctx.moveTo(xx, -126); ctx.lineTo(xx, -86); ctx.stroke(); }
  ctx.fillStyle = 'rgba(255,170,230,0.25)'; ctx.fillRect(180, -120, L - 360, 10);
  ctx.strokeStyle = 'rgba(120,80,150,0.45)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(10, -60); ctx.lineTo(L - 10, -60); ctx.stroke();
  // 열린 문
  ctx.fillStyle = lin(ctx, -150, -10, [[0, '#ffffff'], [1, '#e6c8ee']], L - 250, L - 120);
  ctx.beginPath(); ctx.moveTo(L - 250, -128); ctx.lineTo(L - 180, -150); ctx.lineTo(L - 172, -20); ctx.lineTo(L - 246, -12); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2a1840'; ctx.beginPath(); ctx.moveTo(L - 242, -122); ctx.lineTo(L - 186, -140); ctx.lineTo(L - 184, -96); ctx.lineTo(L - 242, -86); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd0f0'; ctx.fillRect(L - 300, -124, 50, 108); // 문 안쪽 실내등
  for (const wx of [110, L - 120]) {
    ctx.fillStyle = '#1a1024'; ctx.beginPath(); ctx.arc(wx, -14, 34, 0, TAU); ctx.fill();
    ctx.fillStyle = lin(ctx, -40, 10, [[0, '#ffffff'], [1, '#9a8aa8']]); ctx.beginPath(); ctx.arc(wx, -14, 20, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#5a4a68'; ctx.lineWidth = 2; for (let a = 0; a < 6; a++) { ctx.beginPath(); ctx.moveTo(wx, -14); ctx.lineTo(wx + Math.cos(a) * 18, -14 + Math.sin(a) * 18); ctx.stroke(); }
  }
  ctx.fillStyle = '#fff6c8'; ctx.beginPath(); ctx.ellipse(6, -50, 8, 12, 0, 0, TAU); ctx.fill();
  ctx.restore();
}

// 카메라를 든 기자 실루엣 (뒤쪽 무대 조명에 테두리가 빛남)
function paparazzo(ctx, x, y, s, flip, kind) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s * flip, s);
  const p = new Path2D();
  p.moveTo(-70, 0); p.quadraticCurveTo(-90, -160, -50, -250); p.quadraticCurveTo(0, -290, 50, -250); p.quadraticCurveTo(90, -160, 70, 0); p.closePath();
  if (kind === 'elephant') { p.ellipse(10, -300, 70, 64, 0, 0, TAU); p.ellipse(-50, -300, 46, 60, 0.3, 0, TAU); p.moveTo(60, -290); p.quadraticCurveTo(120, -240, 110, -170); p.lineTo(90, -170); p.quadraticCurveTo(95, -230, 50, -260); }
  else if (kind === 'wolf') { p.ellipse(10, -300, 48, 50, 0, 0, TAU); p.moveTo(-20, -330); p.lineTo(-30, -390); p.lineTo(5, -345); p.moveTo(25, -340); p.lineTo(35, -395); p.lineTo(50, -330); p.moveTo(40, -310); p.lineTo(100, -290); p.lineTo(40, -270); }
  else { p.ellipse(10, -300, 52, 50, 0, 0, TAU); p.ellipse(-26, -346, 18, 18, 0, 0, TAU); p.ellipse(44, -346, 18, 18, 0, 0, TAU); }
  // 팔 + 카메라
  p.moveTo(20, -200); p.quadraticCurveTo(80, -230, 100, -280); p.lineTo(130, -270); p.quadraticCurveTo(110, -200, 40, -160);
  // 뒤에서 오는 무대 조명이 윤곽에 걸리도록: 분홍 실루엣을 살짝 비켜 깔고 그 위에 어두운 몸
  ctx.save(); ctx.translate(flip > 0 ? 6 : -6, -5); ctx.fillStyle = '#ff6ad0'; ctx.filter = 'blur(2px)'; ctx.fill(p); ctx.restore();
  ctx.fillStyle = '#12061e'; ctx.fill(p);
  ctx.fillStyle = '#20202a'; ctx.fillRect(84, -320, 70, 46); ctx.fillStyle = '#3a3a48'; ctx.fillRect(150, -312, 34, 30);
  ctx.fillStyle = '#7ad7ff'; ctx.beginPath(); ctx.arc(184, -297, 9, 0, TAU); ctx.fill();
  ctx.fillStyle = '#d8d8e8'; ctx.fillRect(100, -334, 26, 14);
  ctx.restore();
}

// ======================= 배경 그림 (미리 그림) =======================
export function paintCarpet() {
  const c = cv(), ctx = c.getContext('2d'), rng = mulberry32(71);
  sky(ctx, rng, 640);
  mountains(ctx, rng, 600, 150, '#2a1658');
  mountains(ctx, rng, 640, 80, '#1c0e42');
  drawHall(ctx, 1240, 600, 0.42);
  ctx.globalCompositeOperation = 'lighter'; drawHall(ctx, 1240, 600, 0.42, 'glow'); ctx.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 9; i++) tree(ctx, rng, 900 + i * 70 + rng() * 30, 640, 60 + rng() * 40);
  // 도로
  ctx.fillStyle = lin(ctx, 610, 720, [[0, '#1a0a30'], [1, '#2e1046']]); ctx.fillRect(0, 630, W, 100);
  limo(ctx, -120, 712, 1060);
  // 레드카펫 (가로로 길게, 앞으로 갈수록 커짐)
  ctx.fillStyle = lin(ctx, 720, H, [[0, '#8e0f38'], [0.35, '#cf1a52'], [1, '#ff3a72']]);
  ctx.beginPath(); ctx.moveTo(0, 724); ctx.lineTo(W, 724); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,200,230,0.18)'; for (let y = 760; y < H; y += (y - 690) * 0.4) ctx.fillRect(0, y, W, 2);
  ctx.fillStyle = rad(ctx, 960, 760, 900, [[0, 'rgba(255,190,230,0.35)'], [1, 'rgba(255,190,230,0)']]); ctx.fillRect(0, 720, W, H - 720);
  // 뒤쪽 기둥 줄
  let prev = null;
  for (let x = 30; x < W; x += 150) { if (prev) rope(ctx, prev, 724 - 44, x, 724 - 44, 9); post(ctx, x, 728, 0.58); prev = x; }
  // 기자들
  paparazzo(ctx, 90, 760, 1.0, 1, 'elephant');
  paparazzo(ctx, 240, 800, 0.8, 1, 'bear');
  paparazzo(ctx, 1830, 770, 1.0, -1, 'wolf');
  paparazzo(ctx, 1690, 800, 0.78, -1, 'bear');
  return c;
}

function hallScene(seed, by, s, { stage = true, crowdSea = false } = {}) {
  const c = cv(), ctx = c.getContext('2d'), rng = mulberry32(seed);
  sky(ctx, rng, by);
  mountains(ctx, rng, by - 80, 120, '#25134e');
  for (let i = 0; i < 12; i++) tree(ctx, rng, (i < 6 ? 40 + i * 80 : 1400 + (i - 6) * 80) + rng() * 30, by + 4, 90 + rng() * 60);
  drawHall(ctx, 960, by, s);
  plaza(ctx, rng, by, { carpet: true, stageY: by + 60 });
  if (crowdSea) { // 광장을 가득 메운 관객 (멀리)
    for (let i = 0; i < 900; i++) {
      const u = rng(), y = by + 30 + u * 120, x = rng() * W;
      if (Math.abs(x - 960) < 130 + u * 200) continue;
      ctx.fillStyle = `rgba(${20 + rng() * 30},${8 + rng() * 10},${40 + rng() * 30},0.95)`; ctx.beginPath(); ctx.arc(x, y, 4 + u * 7, 0, TAU); ctx.fill();
      if (rng() < 0.08) { ctx.fillStyle = rng() < 0.5 ? '#bfe9ff' : '#ff9fe0'; ctx.fillRect(x - 1.5, y - 10 - u * 6, 3, 4); }
    }
  }
  if (stage) stagePlatform(ctx, 960, by + 66, 560);
  for (let i = 0; i < 6; i++) tree(ctx, rng, i < 3 ? 60 + i * 110 : 1640 + (i - 3) * 110, by + 160 + rng() * 40, 150 + rng() * 60);
  return c;
}
export const paintParty = () => hallScene(81, 650, 0.92);
export function paintSpot() { // 파티 장면을 어둡게 (조명이 주인공)
  const c = hallScene(81, 650, 0.92), ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(6,2,26,0.55)'; ctx.fillRect(0, 0, W, H);
  return c;
}
export const paintGalaFinale = () => hallScene(91, 700, 0.66, { crowdSea: true });

// 창문 번짐 레이어 (박자에 맞춰 밝아짐)
export function paintHallGlow(by, s) { const c = cv(W / 2, H / 2), ctx = c.getContext('2d'); ctx.scale(0.5, 0.5); drawHall(ctx, 960, by, s, 'glow'); return c; } // 번짐이라 반 해상도로 충분

// ======================= 빛 스프라이트 =======================
function beamSprite(col) {
  const c = cv(160, 1024), x = c.getContext('2d');
  x.filter = 'blur(7px)';
  x.fillStyle = lin(x, 1024, 0, [[0, `rgba(${col},0.95)`], [0.35, `rgba(${col},0.45)`], [1, `rgba(${col},0)`]]);
  x.beginPath(); x.moveTo(74, 1024); x.lineTo(86, 1024); x.lineTo(150, 0); x.lineTo(10, 0); x.closePath(); x.fill();
  x.fillStyle = lin(x, 1024, 0, [[0, 'rgba(255,255,255,0.45)'], [0.4, 'rgba(255,255,255,0)']]);
  x.beginPath(); x.moveTo(78, 1024); x.lineTo(82, 1024); x.lineTo(100, 300); x.lineTo(60, 300); x.closePath(); x.fill();
  return c;
}
function discSprite(col, rimA = 0.85) { // 초점 밖 전구 (보케)
  const c = cv(96, 96), x = c.getContext('2d');
  x.filter = 'blur(2px)';
  x.fillStyle = rad(x, 48, 48, 44, [[0, `rgba(${col},0.42)`], [0.82, `rgba(${col},0.6)`], [0.93, `rgba(${col},${rimA})`], [1, `rgba(${col},0)`]]);
  x.beginPath(); x.arc(48, 48, 44, 0, TAU); x.fill();
  return c;
}
function glowSprite(col, size = 256) {
  const c = cv(size, size), x = c.getContext('2d');
  x.fillStyle = rad(x, size / 2, size / 2, size / 2, [[0, `rgba(${col},1)`], [0.25, `rgba(${col},0.5)`], [1, `rgba(${col},0)`]]);
  x.fillRect(0, 0, size, size); return c;
}
function flashSprite() {
  const c = cv(256, 256), x = c.getContext('2d');
  x.fillStyle = rad(x, 128, 128, 128, [[0, 'rgba(255,255,255,1)'], [0.12, 'rgba(230,245,255,0.8)'], [0.4, 'rgba(180,210,255,0.18)'], [1, 'rgba(180,210,255,0)']]); x.fillRect(0, 0, 256, 256);
  x.globalCompositeOperation = 'lighter';
  for (const [w, h] of [[256, 6], [6, 256], [120, 3], [3, 120]]) { x.fillStyle = lin(x, 0, 0, [[0, 'rgba(255,255,255,0)'], [0.5, 'rgba(255,255,255,0.9)'], [1, 'rgba(255,255,255,0)']], 128 - w / 2, 128 + w / 2); if (w < h) x.fillStyle = lin(x, 128 - h / 2, 128 + h / 2, [[0, 'rgba(255,255,255,0)'], [0.5, 'rgba(255,255,255,0.9)'], [1, 'rgba(255,255,255,0)']]); x.fillRect(128 - w / 2, 128 - h / 2, w, h); }
  return c;
}
function projFlake() { // 외벽에 비친 눈꽃 조명
  const c = cv(256, 256), x = c.getContext('2d');
  x.translate(128, 128); x.lineCap = 'round';
  for (const [w, a, b] of [[22, 0.18, 10], [10, 0.5, 4], [4, 1, 0]]) {
    x.filter = b ? `blur(${b}px)` : 'none'; x.strokeStyle = `rgba(200,250,255,${a})`; x.lineWidth = w;
    x.beginPath();
    for (let k = 0; k < 6; k++) { const an = (k / 6) * TAU, ca = Math.cos(an), sa = Math.sin(an); x.moveTo(0, 0); x.lineTo(ca * 100, sa * 100); const bx = ca * 58, by = sa * 58; for (const d of [0.6, -0.6]) { x.moveTo(bx, by); x.lineTo(bx + Math.cos(an + d) * 34, by + Math.sin(an + d) * 34); } }
    x.stroke();
  }
  return c;
}
function hazeLayer() {
  const c = cv(384, 216), x = c.getContext('2d');
  x.filter = 'blur(14px)';
  for (const [px, py, r, col, a] of [[192, 130, 150, '255,60,180', 0.6], [50, 80, 130, '150,80,255', 0.45], [334, 80, 130, '150,80,255', 0.45], [192, 40, 120, '255,140,230', 0.25], [192, 210, 160, '255,40,140', 0.35]]) {
    x.fillStyle = rad(x, px, py, r, [[0, `rgba(${col},${a})`], [1, `rgba(${col},0)`]]); x.fillRect(0, 0, 384, 216);
  }
  return c;
}

// ======================= 움직이는 효과 =======================
export class GalaFx {
  constructor() {
    this.beams = { pink: beamSprite('255,90,200'), violet: beamSprite('160,110,255'), teal: beamSprite('90,240,230'), white: beamSprite('255,240,255') };
    this.bokehS = ['255,80,190', '255,210,90', '90,230,255', '170,120,255', '120,255,170', '255,255,255'].map((c) => discSprite(c));
    this.glow = { pink: glowSprite('255,120,210'), white: glowSprite('255,235,250'), teal: glowSprite('120,240,255'), gold: glowSprite('255,210,120') };
    this.flashImg = flashSprite();
    this.flakeImg = projFlake();
    this.haze = hazeLayer();
    this.hallGlow = { party: paintHallGlow(650, 0.92), finale: paintHallGlow(700, 0.66) };
    const r = mulberry32(9);
    // 위쪽 전구 줄 (보케)
    this.bokeh = [];
    for (const [x0, y0, x1, y1, sag] of [[-80, 40, 980, 120, 90], [940, 120, 2000, 40, 90], [-80, 230, 700, 180, 50], [1220, 180, 2000, 230, 50]]) {
      for (let u = 0; u <= 1; u += 0.045 + r() * 0.02) this.bokeh.push({ x: x0 + (x1 - x0) * u + (r() - 0.5) * 20, y: y0 + (y1 - y0) * u + Math.sin(u * Math.PI) * sag + (r() - 0.5) * 18, r: 12 + r() * 26, c: Math.floor(r() * 6), ph: r() * TAU });
    }
    this.flashes = [];
    this.fw = new Fireworks();
  }

  /** 조명 빔: 아래 한 점에서 하늘로 */
  beam(ctx, col, x, y, ang, len, wid, a) {
    ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.rotate(ang);
    ctx.drawImage(this.beams[col], -wid / 2, -len, wid, len); ctx.restore();
  }
  drawBokeh(ctx, t, pulse, alpha = 1) {
    for (const b of this.bokeh) {
      ctx.globalAlpha = alpha * Math.max(0.25, Math.min(1, 0.6 + 0.4 * Math.sin(t * 2.2 + b.ph) + pulse * 0.4));
      const s = b.r * 2; ctx.drawImage(this.bokehS[b.c], b.x - s / 2, b.y - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
  }
  /** 카메라 플래시 터뜨리기: 영역 [x0,y0,x1,y1] 안 무작위 위치 */
  pop(n, area = [60, 760, 1860, 1060]) {
    for (let i = 0; i < n && this.flashes.length < 40; i++) this.flashes.push({ x: area[0] + Math.random() * (area[2] - area[0]), y: area[1] + Math.random() * (area[3] - area[1]), life: 1, s: 0.5 + Math.random() * 0.7, delay: Math.random() * 0.25 });
  }
  drawFlashes(ctx, dt) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const f of this.flashes) {
      if (f.delay > 0) { f.delay -= dt; continue; }
      f.life -= dt * 6;
      if (f.life <= 0) continue;
      ctx.globalAlpha = Math.min(1, f.life * 1.4); const s = 180 * f.s * (0.7 + f.life * 0.5);
      ctx.drawImage(this.flashImg, f.x - s / 2, f.y - s / 2, s, s);
    }
    ctx.restore();
    this.flashes = this.flashes.filter((f) => f.life > 0);
  }
}

// ======================= 불꽃놀이 =======================
const FW_COLORS = [['90,240,230', '200,255,250'], ['90,150,255', '210,230,255'], ['190,120,255', '240,220,255'], ['255,90,200', '255,210,240'], ['255,210,120', '255,245,210']];
export class Fireworks {
  constructor() { this.shells = []; this.parts = []; this.blooms = []; }
  launch(x, yTop, type) {
    const pal = FW_COLORS[Math.floor(Math.random() * FW_COLORS.length)];
    type = type || ['peony', 'peony', 'ring', 'willow', 'chrys'][Math.floor(Math.random() * 5)];
    this.shells.push({ x, y: H * 0.72, tx: x + (Math.random() - 0.5) * 80, ty: yTop, t: 0, dur: 0.75 + Math.random() * 0.25, pal: type === 'willow' ? FW_COLORS[4] : pal, type });
  }
  burst(x, y, pal, type) {
    const n = type === 'ring' ? 54 : type === 'willow' ? 70 : 90;
    const sp = type === 'willow' ? 190 : 250;
    for (let i = 0; i < n && this.parts.length < 1100; i++) {
      const a = (i / n) * TAU + (type === 'ring' ? 0 : Math.random() * 0.12);
      const v = type === 'ring' ? sp : sp * (0.35 + Math.sqrt(Math.random()) * 0.75);
      this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, decay: type === 'willow' ? 0.42 : 0.75 + Math.random() * 0.3, g: type === 'willow' ? 120 : 70, c: i % 4 === 0 ? pal[1] : pal[0], w: type === 'willow' ? 2.4 : 3, glit: type === 'chrys' || type === 'willow' });
    }
    if (type === 'chrys') this.burst(x, y, FW_COLORS[(FW_COLORS.indexOf(pal) + 2) % FW_COLORS.length], 'ring');
    this.blooms.push({ x, y, life: 1, c: pal[1] });
  }
  update(dt) {
    for (const s of this.shells) {
      s.t += dt / s.dur;
      const e = 1 - Math.pow(1 - Math.min(1, s.t), 2);
      s.px = s.x; s.py = s.y;
      s.x = s.x + (s.tx - s.x) * Math.min(1, dt * 3); s.y = H * 0.72 + (s.ty - H * 0.72) * e;
      if (s.t >= 1) { this.burst(s.tx, s.ty, s.pal, s.type); s.done = true; }
    }
    this.shells = this.shells.filter((s) => !s.done);
    const drag = Math.pow(0.12, dt);
    for (const p of this.parts) { p.vx *= drag; p.vy = p.vy * drag + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= p.decay * dt; }
    this.parts = this.parts.filter((p) => p.life > 0);
    for (const b of this.blooms) b.life -= dt * 4;
    this.blooms = this.blooms.filter((b) => b.life > 0);
  }
  draw(ctx, fx) {
    const base = ctx.globalAlpha;
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    for (const b of this.blooms) { ctx.globalAlpha = base * b.life * 0.6; ctx.drawImage(fx.glow.white, b.x - 160, b.y - 160, 320, 320); }
    for (const s of this.shells) { ctx.globalAlpha = base * 0.9; ctx.strokeStyle = 'rgba(255,230,200,0.9)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(s.x, s.y + 26); ctx.lineTo(s.x, s.y); ctx.stroke(); }
    for (const p of this.parts) {
      let a = Math.min(1, p.life * 1.5);
      if (p.glit && p.life < 0.6) a *= Math.random() < 0.5 ? 1 : 0.15;
      ctx.globalAlpha = base * a; ctx.strokeStyle = `rgb(${p.c})`; ctx.lineWidth = p.w;
      ctx.beginPath(); ctx.moveTo(p.x - p.vx * 0.07, p.y - p.vy * 0.07); ctx.lineTo(p.x, p.y); ctx.stroke();
    }
    ctx.restore();
  }
}
