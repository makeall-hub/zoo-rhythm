// 눈표범 디바 '스노우' (3D 애니메이션풍) — 이 게임만의 오리지널 캐릭터
// 부위를 고해상도로 한 번 그려 두고(buildDiva), 매 프레임 관절 각도로 조립(drawDiva)한다.
import { roundEye, mouthShape, blush, EXPRESSIONS } from './face.js';
import { makeCanvas, volume, rim, furEdge, softSpot, catEye, sampleCurve, tubeShape, tubeShading, along, rosette, furStrands, furEdgeAuto, furColor, rosetteMask } from './hdkit.js';

const S = 2;           // 내부 해상도 배율
const HEAD_S = 0.66;   // 몸 대비 머리 크기
const FUR = ['#fdfdff', '#e4e8ef', '#a9b1c0'];
const SPOT = 'rgba(66,70,88,0.85)';
const RIM = { color: 'rgba(160,220,255,0.95)', dx: -7, dy: 4, blur: 2.5 };
const LIGHT = 'rgb(255,255,255)', DARK = 'rgb(168,176,196)';
const norm = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
// 얼굴 털 흐름: 코(0,14)에서 바깥으로 퍼지고, 이마는 위로, 볼 아래는 아래로
const faceFlow = (x, y) => { const [dx, dy] = norm(x, y - 14); return norm(dx + (y > 40 ? 0 : 0) , dy + (y > 30 ? 0.6 : -0.1)); };
const HEAD_ROS = [[0, -88, 9, 0], [-30, -96, 8, 0.4], [30, -97, 8, -0.4], [-18, -70, 5, 0], [18, -70, 5, 0], [-64, -74, 9, 0.6], [64, -76, 9, -0.6], [-94, -30, 10, 1.1], [96, -28, 10, -1.1], [-102, 14, 9, 1.4], [104, 16, 9, -1.4], [-82, 44, 7, 1.6], [84, 46, 7, -1.6], [-46, -48, 4, 0], [46, -48, 4, 0]];

function sprite(w, h, ox, oy, draw) {
  const c = makeCanvas(w * S, h * S);
  const ctx = c.getContext('2d');
  ctx.scale(S, S); ctx.translate(ox, oy);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  draw(ctx);
  return { c, w, h, ox, oy };
}
const path = (fn) => (c) => { c.beginPath(); fn(c); };

// ================= 머리 =================
function headPath(ctx) {
  ctx.moveTo(0, -110);
  ctx.bezierCurveTo(58, -112, 100, -90, 112, -46);
  ctx.bezierCurveTo(126, -8, 132, 22, 116, 46);
  ctx.lineTo(128, 58); ctx.lineTo(104, 64); ctx.lineTo(112, 80); ctx.lineTo(84, 80);
  ctx.bezierCurveTo(62, 102, 28, 110, 0, 110);
  ctx.bezierCurveTo(-28, 110, -62, 102, -84, 80);
  ctx.lineTo(-112, 80); ctx.lineTo(-104, 64); ctx.lineTo(-128, 58); ctx.lineTo(-116, 46);
  ctx.bezierCurveTo(-132, 22, -126, -8, -112, -46);
  ctx.bezierCurveTo(-100, -90, -58, -112, 0, -110);
  ctx.closePath();
}
function muzzlePath(ctx) {
  ctx.moveTo(0, -4);
  ctx.bezierCurveTo(14, -4, 18, 18, 22, 26);
  ctx.bezierCurveTo(50, 22, 58, 50, 44, 68);
  ctx.bezierCurveTo(36, 92, 14, 98, 0, 98);
  ctx.bezierCurveTo(-14, 98, -36, 92, -44, 68);
  ctx.bezierCurveTo(-58, 50, -50, 22, -22, 26);
  ctx.bezierCurveTo(-18, 18, -14, -4, 0, -4);
  ctx.closePath();
}

function drawHead(ctx) {
  // 귀
  for (const sg of [-1, 1]) {
    const ear = path((c) => { c.moveTo(sg * 50, -96); c.bezierCurveTo(sg * 58, -152, sg * 122, -152, sg * 113, -76); c.closePath(); });
    volume(ctx, ear, { base: ['#f2f4f8', '#d3d9e2', '#8c94a6'], bounds: [-150, -160, 150, -60], shadows: [[sg * 70, -78, 50, 26, 'rgba(60,70,100,0.5)', 10]] });
    furStrands(ctx, ear, { bounds: [sg > 0 ? 48 : -126, -150, sg > 0 ? 126 : -48, -70], density: 14, len: [4, 8], width: [0.8, 1.4], flow: (x, y) => norm(sg * 0.4, -1), color: furColor(LIGHT, DARK, { alpha: 0.35 }), seed: 41 + sg });
    rim(ctx, ear, RIM);
    ctx.save(); ctx.beginPath(); ctx.moveTo(sg * 62, -100); ctx.bezierCurveTo(sg * 68, -138, sg * 108, -138, sg * 103, -84); ctx.closePath();
    const ig = ctx.createRadialGradient(sg * 84, -104, 2, sg * 84, -104, 36); ig.addColorStop(0, '#f7cdd4'); ig.addColorStop(1, '#b4879a'); ctx.fillStyle = ig; ctx.fill(); ctx.restore();
    furEdge(ctx, [[sg * 64, -96], [sg * 74, -112], [sg * 90, -118], [sg * 100, -104]], { color: 'rgba(255,255,255,0.95)', len: 14, width: 2.2, dir: -sg, jitter: 0.9, seed: 3 + sg });
    ctx.save(); ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(60,64,80,0.85)'; ctx.beginPath(); ctx.moveTo(sg * 58, -128); ctx.bezierCurveTo(sg * 80, -152, sg * 122, -142, sg * 114, -86); ctx.stroke(); ctx.restore();
  }
  // 얼굴 바탕 (입체 명암)
  volume(ctx, path(headPath), {
    base: FUR, bounds: [-130, -120, 130, 110],
    shadows: [[64, 70, 110, 80, 'rgba(90,100,140,0.5)', 30], [0, -16, 92, 24, 'rgba(110,118,155,0.32)', 14], [0, 110, 120, 30, 'rgba(80,88,120,0.6)', 16]],
    lights: [[-40, -70, 72, 46, 'rgba(255,255,255,0.95)', 26], [-82, 12, 30, 50, 'rgba(255,250,240,0.5)', 20]],
    paint: (c) => {
      for (const [x, y, r, rot] of HEAD_ROS) { c.save(); c.filter = 'blur(1.6px)'; rosette(c, x, y, r, rot, 'rgba(74,78,96,0.75)'); c.restore(); }
      for (const sg of [-1, 1]) softSpot(c, sg * 52, -30, 32, 12, 'rgba(110,185,255,0.22)', 7, sg * -0.2); // 은은한 아이섀도
      for (const sg of [-1, 1]) softSpot(c, sg * 72, 30, 18, 10, 'rgba(255,140,170,0.18)', 8);           // 살짝 홍조
      for (const sg of [-1, 1]) { c.save(); c.filter = 'blur(1.2px)'; c.strokeStyle = 'rgba(70,74,90,0.8)'; c.lineWidth = 5; c.beginPath(); c.moveTo(sg * 22, -48); c.quadraticCurveTo(sg * 50, -64, sg * 84, -46); c.stroke(); c.restore(); }
    },
  });
  // ▶ 털 한 올 한 올 (얼굴)
  const headShape = path(headPath);
  const fcol = furColor(LIGHT, DARK, { alpha: 0.38, spots: rosetteMask(HEAD_ROS) });
  furStrands(ctx, headShape, { bounds: [-132, -115, 132, 112], density: 16, len: [5, 9], width: [0.6, 1.2], flow: faceFlow, color: fcol, seed: 11 });
  rim(ctx, headShape, RIM);
  // ▶ 보송한 윤곽 (볼 털은 길고 풍성하게)
  furEdgeAuto(ctx, headShape, { step: 2.5, len: [3, 7], width: [0.7, 1.3], per: 2, color: furColor(LIGHT, DARK, { alpha: 0.7, base: 0.7 }), seed: 4, only: (x, y) => !(Math.abs(x) > 86 && y > -36) });
  furEdgeAuto(ctx, headShape, { step: 2.5, len: [7, 14], width: [0.8, 1.6], per: 3, tilt: 0.7, color: furColor(LIGHT, DARK, { alpha: 0.8, base: 0.75 }), seed: 5, only: (x, y) => Math.abs(x) > 86 && y > -36 });
  // 옆으로 넘긴 앞머리 털 (캐릭터 포인트)
  const fringe = path((c) => { c.moveTo(-60, -98); c.bezierCurveTo(-20, -128, 50, -124, 78, -92); c.bezierCurveTo(52, -98, 30, -88, 12, -72); c.bezierCurveTo(14, -86, 0, -94, -16, -90); c.bezierCurveTo(-30, -88, -44, -86, -60, -98); c.closePath(); });
  volume(ctx, fringe, { base: ['#ffffff', '#e8ecf2', '#aab2c2'], bounds: [-60, -130, 80, -70], shadows: [[30, -80, 40, 10, 'rgba(90,100,135,0.5)', 6]], lights: [[-10, -112, 40, 8, 'rgba(255,255,255,1)', 5]], rim: RIM });
  furStrands(ctx, fringe, { bounds: [-62, -130, 80, -70], density: 16, len: [9, 15], width: [0.6, 1.2], flow: (x, y) => norm(1, 0.25 + (x > 20 ? 0.5 : 0)), color: furColor(LIGHT, DARK, { alpha: 0.45, base: 0.7 }), seed: 23 });
  furEdgeAuto(ctx, fringe, { step: 3, len: [3, 7], width: [0.7, 1.3], per: 2, color: furColor(LIGHT, DARK, { alpha: 0.85, base: 0.75 }), seed: 24, only: (x, y) => y > -100 });
  // 주둥이
  volume(ctx, path(muzzlePath), {
    base: ['#ffffff', '#f5f7fb', '#c6ccd8'], bounds: [-60, -10, 60, 100],
    shadows: [[30, 80, 50, 26, 'rgba(110,118,150,0.45)', 14], [0, 30, 10, 20, 'rgba(110,118,150,0.25)', 6]],
    lights: [[-18, 36, 26, 16, 'rgba(255,255,255,1)', 10], [18, 40, 18, 12, 'rgba(255,255,255,0.7)', 10]],
  });
  const muzShape = path(muzzlePath);
  furStrands(ctx, muzShape, { bounds: [-60, -6, 60, 100], density: 14, len: [4, 8], width: [0.8, 1.4], flow: (x, y) => norm(x, y - 20 + 10), color: furColor('rgb(255,255,255)', 'rgb(190,196,212)', { alpha: 0.6, base: 0.75 }), seed: 31 });
  furEdgeAuto(ctx, muzShape, { step: 3, len: [4, 9], width: [0.8, 1.5], per: 2, color: () => 'rgba(255,255,255,0.85)', seed: 32, only: (x, y) => y > 14 });
  for (const sg of [-1, 1]) for (const [x, y] of [[26, 44], [36, 52], [30, 60], [42, 62]]) softSpot(ctx, sg * x, y, 2.2, 2.2, 'rgba(90,90,110,0.75)', 0.6);
  // 코
  ctx.save();
  ctx.beginPath(); ctx.moveTo(-17, 14); ctx.bezierCurveTo(-18, 6, 18, 6, 17, 14); ctx.bezierCurveTo(14, 24, 4, 32, 0, 33); ctx.bezierCurveTo(-4, 32, -14, 24, -17, 14); ctx.closePath();
  const ng = ctx.createLinearGradient(0, 6, 0, 33); ng.addColorStop(0, '#ec9fae'); ng.addColorStop(1, '#a5546a'); ctx.fillStyle = ng; ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ctx.ellipse(-6, 12, 6, 3, -0.2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(120,80,95,0.8)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, 33); ctx.lineTo(0, 46); ctx.stroke();
  // 수염
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.6;
  for (const sg of [-1, 1]) for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(sg * 44, 52 + k * 7); ctx.quadraticCurveTo(sg * 90, 40 + k * 12, sg * 134, 44 + k * 18); ctx.stroke(); }
  // 얼음 결정 귀걸이
  for (const sg of [-1, 1]) {
    ctx.save(); ctx.translate(sg * 118, 72);
    const eg = ctx.createLinearGradient(-8, -14, 8, 22); eg.addColorStop(0, '#ffffff'); eg.addColorStop(0.5, '#9fe8ff'); eg.addColorStop(1, '#3d8fe0');
    ctx.fillStyle = eg; ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(9, 4); ctx.lineTo(0, 26); ctx.lineTo(-9, 4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(4, 2); ctx.lineTo(0, 6); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

// 디바 표정 (고양잇과 눈 + 입)
function divaFace(ctx, expr) {
  for (const sg of [-1, 1]) {
    const x = sg * 50, y = -12;
    const closed = expr === 'joy' || (expr === 'wink' && sg > 0);
    if (closed) {
      ctx.save(); ctx.strokeStyle = '#1c1a26'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - 26, y + 4); ctx.quadraticCurveTo(x, y - 20, x + 26, y + 4); ctx.stroke();
      ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x + sg * 24, y); ctx.lineTo(x + sg * 36, y - 10); ctx.stroke(); ctx.restore();
    } else if (expr === 'star') roundEye(ctx, x, y, 28, { state: 'star', lash: true, side: sg, rot: sg * 0.14 });
    else catEye(ctx, x, y, 31, expr === 'surprised' ? 27 : expr === 'sing' ? 18 : 23, sg * 0.14, { look: 0.15, lid: expr === 'sing' ? 0.45 : 0.18 });
  }
  if (['joy', 'star', 'wink', 'happy'].includes(expr)) blush(ctx, 74, 28, 18, 0.3);
  const kind = { normal: 'smile', happy: 'open', joy: 'big', wink: 'open', star: 'big', surprised: 'o', sing: 'sing' }[expr];
  mouthShape(ctx, 0, 47, 54, kind, { teeth: kind !== 'o' && kind !== 'smile' });
}

// ================= 몸 =================  (목 아래 = (0,0), 허리 y=120, 바닥 y=400)
function drawCape(ctx) {
  ctx.save();
  const cape = path((c) => { c.moveTo(-58, 18); c.bezierCurveTo(-110, 120, -170, 300, -190, 400); c.quadraticCurveTo(-120, 380, -60, 404); c.quadraticCurveTo(0, 380, 60, 404); c.quadraticCurveTo(120, 380, 190, 400); c.bezierCurveTo(170, 300, 110, 120, 58, 18); c.closePath(); });
  cape(ctx);
  const g = ctx.createLinearGradient(0, 0, 0, 400); g.addColorStop(0, 'rgba(200,240,255,0.55)'); g.addColorStop(1, 'rgba(120,190,255,0.22)');
  ctx.fillStyle = g; ctx.fill();
  ctx.clip();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 3;
  for (const x of [-120, -70, 70, 120]) { ctx.beginPath(); ctx.moveTo(x * 0.3, 20); ctx.quadraticCurveTo(x * 0.9, 200, x * 1.4, 400); ctx.stroke(); }
  for (let i = 0; i < 60; i++) { ctx.fillStyle = `rgba(255,255,255,${0.3 + (i % 5) / 8})`; const y = 40 + ((i * 61) % 360), x = Math.sin(i * 7.7) * (40 + y * 0.35); ctx.beginPath(); ctx.arc(x, y, 1.6, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}

function drawBody(ctx) {
  // 목 + 어깨 + 가슴 털
  const shoulders = path((c) => { c.moveTo(-20, -36); c.lineTo(20, -36); c.bezierCurveTo(22, -6, 40, 12, 62, 20); c.bezierCurveTo(80, 28, 78, 60, 58, 70); c.lineTo(-58, 70); c.bezierCurveTo(-78, 60, -80, 28, -62, 20); c.bezierCurveTo(-40, 12, -22, -6, -20, -36); c.closePath(); });
  volume(ctx, shoulders, {
    base: FUR, bounds: [-80, -40, 80, 70],
    shadows: [[40, 50, 40, 26, 'rgba(90,100,135,0.5)', 12], [0, -26, 26, 14, 'rgba(80,90,125,0.6)', 7]],
    lights: [[-40, 26, 22, 12, 'rgba(255,255,255,0.95)', 8], [0, 40, 26, 16, 'rgba(255,255,255,0.6)', 10]],
  });
  const SH_ROS = [[-52, 34, 6, 0], [52, 36, 6, 0], [-34, 18, 4, 0], [34, 18, 4, 0]];
  for (const [x, y, r] of SH_ROS) { ctx.save(); ctx.filter = 'blur(1.4px)'; rosette(ctx, x, y, r, 0, 'rgba(74,78,96,0.7)'); ctx.restore(); }
  furStrands(ctx, shoulders, { bounds: [-80, -40, 80, 72], density: 16, len: [5, 9], width: [0.6, 1.2], flow: (x, y) => norm(x * 0.02, 1), color: furColor(LIGHT, DARK, { alpha: 0.38, base: 0.6, spots: rosetteMask(SH_ROS) }), seed: 51 });
  rim(ctx, shoulders, RIM);
  furEdgeAuto(ctx, shoulders, { step: 3, len: [3, 7], width: [0.7, 1.3], per: 2, color: furColor(LIGHT, DARK, { alpha: 0.85, base: 0.7 }), seed: 52, only: (x, y) => y < 52 });
  // 드레스: 몸에 맞는 상의 + 머메이드 스커트
  const gown = path((c) => {
    c.moveTo(-50, 52); c.quadraticCurveTo(-26, 40, 0, 58); c.quadraticCurveTo(26, 40, 50, 52);
    c.bezierCurveTo(54, 80, 36, 104, 34, 122);
    c.bezierCurveTo(52, 160, 56, 200, 46, 262);
    c.bezierCurveTo(80, 320, 120, 370, 150, 402);
    c.quadraticCurveTo(120, 392, 96, 406); c.quadraticCurveTo(70, 392, 46, 406); c.quadraticCurveTo(20, 392, 0, 406);
    c.quadraticCurveTo(-20, 392, -46, 406); c.quadraticCurveTo(-70, 392, -96, 406); c.quadraticCurveTo(-120, 392, -150, 402);
    c.bezierCurveTo(-120, 370, -80, 320, -46, 262);
    c.bezierCurveTo(-56, 200, -52, 160, -34, 122);
    c.bezierCurveTo(-36, 104, -54, 80, -50, 52);
    c.closePath();
  });
  volume(ctx, gown, {
    base: ['#e6faff', '#7fcfff', '#2552b8'], bounds: [-150, 40, 150, 400],
    shadows: [[62, 230, 44, 170, 'rgba(15,35,110,0.6)', 24], [0, 126, 46, 10, 'rgba(15,35,110,0.4)', 6], [40, 330, 30, 60, 'rgba(15,35,110,0.45)', 14]],
    lights: [[-26, 86, 14, 26, 'rgba(255,255,255,0.95)', 8], [-26, 200, 10, 70, 'rgba(255,255,255,0.9)', 8], [-70, 340, 16, 50, 'rgba(255,255,255,0.7)', 12]],
    paint: (c) => {
      for (let k = -4; k <= 4; k++) { // 밑단 주름
        c.save(); c.filter = 'blur(4px)'; c.strokeStyle = k % 2 ? 'rgba(15,35,110,0.35)' : 'rgba(255,255,255,0.35)'; c.lineWidth = 8;
        c.beginPath(); c.moveTo(k * 8, 270); c.quadraticCurveTo(k * 14, 330, k * 30, 404); c.stroke(); c.restore();
      }
      for (let i = 0; i < 120; i++) { const y = 56 + (i * 37) % 70, x = Math.sin(i * 12.99) * (30 + (y - 56) * -0.1); c.fillStyle = `rgba(255,255,255,${0.35 + ((i * 31) % 10) / 15})`; c.beginPath(); c.arc(x, y, 1.3, 0, Math.PI * 2); c.fill(); }
      for (let i = 0; i < 110; i++) { const y = 150 + ((i * 53) % 250), x = Math.sin(i * 12.9898) * (30 + (y - 150) * 0.38); c.fillStyle = `rgba(255,255,255,${0.25 + ((i * 31) % 10) / 16})`; c.beginPath(); c.arc(x, y, 1.6, 0, Math.PI * 2); c.fill(); }
    },
    rim: { color: 'rgba(200,240,255,0.95)', dx: -7, dy: 0, blur: 2 },
  });
  // 은빛 벨트 + 눈꽃 브로치
  ctx.save();
  const bg = ctx.createLinearGradient(-36, 0, 36, 0); bg.addColorStop(0, '#9aa7c2'); bg.addColorStop(0.4, '#ffffff'); bg.addColorStop(1, '#7d8aa8');
  ctx.fillStyle = bg; ctx.beginPath(); ctx.moveTo(-35, 116); ctx.quadraticCurveTo(0, 124, 35, 116); ctx.lineTo(35, 124); ctx.quadraticCurveTo(0, 132, -35, 124); ctx.closePath(); ctx.fill();
  ctx.translate(0, 122); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5;
  for (let k = 0; k < 6; k++) { ctx.rotate(Math.PI / 3); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -11); ctx.moveTo(0, -6); ctx.lineTo(-3, -9); ctx.moveTo(0, -6); ctx.lineTo(3, -9); ctx.stroke(); }
  ctx.fillStyle = '#bff3ff'; ctx.beginPath(); ctx.arc(0, 0, 3.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  furEdge(ctx, [[-48, 52], [-26, 44], [0, 58], [26, 44], [48, 52]], { color: 'rgba(255,255,255,0.95)', len: 7, width: 2, dir: -1, jitter: 0.6, seed: 5 });
  softSpot(ctx, 0, -30, 26, 10, 'rgba(80,90,125,0.5)', 6); // 턱 그림자
}

// ================= 팔 =================
const UPPER_LEN = 100, LOWER_LEN = 96;
const upperW = (u) => 40 - u * 12 + Math.sin(u * Math.PI) * 6;     // 어깨 근육 → 팔꿈치
const lowerW = (u) => 29 - u * 9 + Math.sin(u * Math.PI * 0.6) * 4; // 팔꿈치 → 손목

function drawUpper(ctx) {
  const center = sampleCurve([[0, 0], [1, UPPER_LEN * 0.5], [0, UPPER_LEN]], 24);
  const shape = path(tubeShape(center, upperW));
  volume(ctx, shape, { base: FUR, bounds: [-34, 50, 75, 50], paint: (c) => tubeShading(c, center, upperW, { fade: true }) });
  const ros = along(center, [[0.32, -6], [0.55, 8], [0.75, -5]]).map(([x, y]) => [x, y, 6, 0]);
  for (const [x, y, r] of ros) { ctx.save(); shape(ctx); ctx.clip(); ctx.filter = 'blur(1.2px)'; rosette(ctx, x, y, r, 0, 'rgba(74,78,96,0.7)'); ctx.restore(); }
  furStrands(ctx, shape, { bounds: [-26, -20, 26, UPPER_LEN + 20], density: 20, len: [4, 7], width: [0.6, 1.1], flow: (x) => norm(x * 0.03, 1), color: furColor(LIGHT, DARK, { lx: -0.012, ly: 0, alpha: 0.4, spots: rosetteMask(ros) }), seed: 61 });
  rim(ctx, shape, { ...RIM, dx: -5, dy: 0 });
  furEdgeAuto(ctx, shape, { step: 3, len: [2, 5], width: [0.6, 1.1], per: 1, color: furColor(LIGHT, DARK, { lx: -0.012, ly: 0, alpha: 0.85 }), seed: 62 });
}

function drawLower(ctx) {
  const center = sampleCurve([[0, 0], [-1, LOWER_LEN * 0.5], [0, LOWER_LEN]], 24);
  const shape = path(tubeShape(center, lowerW, { capEnd: false }));
  volume(ctx, shape, { base: FUR, bounds: [-30, 50, 65, 50], paint: (c) => tubeShading(c, center, lowerW, { fade: true }) });
  const ros = along(center, [[0.3, 5], [0.62, -4]]).map(([x, y]) => [x, y, 5, 0]);
  for (const [x, y, r] of ros) { ctx.save(); shape(ctx); ctx.clip(); ctx.filter = 'blur(1.2px)'; rosette(ctx, x, y, r, 0, 'rgba(74,78,96,0.7)'); ctx.restore(); }
  furStrands(ctx, shape, { bounds: [-22, -16, 22, LOWER_LEN + 4], density: 20, len: [4, 7], width: [0.6, 1.1], flow: (x) => norm(x * 0.03, 1), color: furColor(LIGHT, DARK, { lx: -0.012, ly: 0, alpha: 0.4, spots: rosetteMask(ros) }), seed: 71 });
  rim(ctx, shape, { ...RIM, dx: -5, dy: 0 });
  furEdgeAuto(ctx, shape, { step: 3, len: [2, 5], width: [0.6, 1.1], per: 1, color: furColor(LIGHT, DARK, { lx: -0.012, ly: 0, alpha: 0.85 }), seed: 72, only: (x, y) => y < LOWER_LEN - 8 });
  // 손 (손바닥 + 손가락 셋 + 엄지)
  const H = LOWER_LEN;
  const hand = path((c) => {
    c.moveTo(-11, H - 4);
    c.bezierCurveTo(-16, H + 6, -18, H + 20, -14, H + 30);
    c.bezierCurveTo(-12, H + 38, -6, H + 40, -4, H + 34);
    c.bezierCurveTo(-3, H + 41, 4, H + 42, 5, H + 34);
    c.bezierCurveTo(7, H + 40, 13, H + 38, 13, H + 30);
    c.bezierCurveTo(16, H + 26, 22, H + 20, 20, H + 12);
    c.bezierCurveTo(19, H + 6, 14, H + 6, 12, H + 10);
    c.lineTo(11, H - 4);
    c.closePath();
  });
  volume(ctx, hand, { base: FUR, bounds: [-22, H + 18, 55, H + 18], shadows: [[8, H + 30, 10, 10, 'rgba(90,100,135,0.5)', 5]], lights: [[-6, H + 12, 7, 9, 'rgba(255,255,255,1)', 4]], rim: { ...RIM, dx: -4, dy: 0, blur: 1.5 } });
  ctx.strokeStyle = 'rgba(120,128,155,0.7)'; ctx.lineWidth = 1.6;
  for (const x of [-4.5, 4.5]) { ctx.beginPath(); ctx.moveTo(x, H + 26); ctx.lineTo(x, H + 35); ctx.stroke(); }
  ctx.save(); const bg = ctx.createLinearGradient(-14, 0, 14, 0); bg.addColorStop(0, '#9fe8ff'); bg.addColorStop(0.5, '#ffffff'); bg.addColorStop(1, '#3d8fe0');
  ctx.fillStyle = bg; ctx.beginPath(); ctx.ellipse(0, H - 6, 13, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.95)'; for (const x of [-7, 0, 7]) { ctx.beginPath(); ctx.arc(x, H - 6, 1.8, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}

// ================= 꼬리 (굵고 복슬복슬) =================
const tailW = (u) => (58 + Math.sin(u * Math.PI) * 8) * (u > 0.8 ? 1 - (u - 0.8) * 1.6 : 1);
function drawTail(ctx) {
  const center = sampleCurve([[0, 150], [70, 150], [130, 110], [150, 40], [132, -30], [96, -70], [104, -116]], 70);
  const tshape = path(tubeShape(center, tailW, { fluff: 0.06, fluffFreq: 7 }));
  const us = [];
  for (let k = 0; k < 9; k++) us.push([0.1 + k * 0.088, (k % 2 ? 1 : -1) * 11]);
  const tros = along(center, us).map(([x, y, r]) => [x, y, 10, r]);
  // 꼬리 털 결: 가장 가까운 중심선의 진행 방향
  const tflow = (x, y) => { let bi = 0, bd = 1e9; for (let i = 0; i < center.length; i += 2) { const d = (center[i][0] - x) ** 2 + (center[i][1] - y) ** 2; if (d < bd) { bd = d; bi = i; } } const j = Math.min(center.length - 1, bi + 1), i0 = Math.max(0, j - 2); return norm(center[j][0] - center[i0][0], center[j][1] - center[i0][1]); };
  volume(ctx, tshape, { base: FUR, bounds: [0, 0, 200, 270], paint: (c) => {
    tubeShading(c, center, tailW, { side: -1 });
    for (const [x, y, r, rot] of tros) { c.save(); c.filter = 'blur(1.6px)'; rosette(c, x, y, r, rot, 'rgba(74,78,96,0.75)'); c.restore(); }
    // 꼬리 끝 근처의 짙은 털 띠
    for (const [x, y, r] of along(center, [[0.9, 0]])) { c.save(); c.translate(x, y); c.rotate(r); c.filter = 'blur(3px)'; c.fillStyle = 'rgba(66,70,88,0.55)'; c.fillRect(-30, -9, 60, 18); c.restore(); }
  } });
  furStrands(ctx, tshape, { bounds: [-40, -150, 230, 190], density: 16, len: [6, 11], width: [0.6, 1.2], flow: tflow, color: furColor(LIGHT, DARK, { lx: -0.006, ly: 0.002, alpha: 0.38, spots: rosetteMask(tros) }), seed: 81 });
  rim(ctx, tshape, { ...RIM, dx: -6, dy: 3 });
  furEdgeAuto(ctx, tshape, { step: 2.5, len: [5, 10], width: [0.7, 1.4], per: 3, tilt: 0.8, color: furColor(LIGHT, DARK, { lx: -0.006, ly: 0.002, alpha: 0.85, base: 0.65 }), seed: 82 });
}

function drawMic(ctx) {
  ctx.save();
  const hg = ctx.createLinearGradient(-6, 0, 6, 0); hg.addColorStop(0, '#2a2f44'); hg.addColorStop(0.5, '#8a95b8'); hg.addColorStop(1, '#1a1e30');
  ctx.fillStyle = hg; ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(5, 0); ctx.lineTo(7, 56); ctx.lineTo(-7, 56); ctx.closePath(); ctx.fill();
  const bg = ctx.createRadialGradient(-6, -10, 2, 0, -6, 18); bg.addColorStop(0, '#ffffff'); bg.addColorStop(0.5, '#c9d2e6'); bg.addColorStop(1, '#5a6482');
  ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(0, -8, 15, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(40,50,80,0.4)'; ctx.lineWidth = 1; for (let k = -12; k <= 12; k += 4) { ctx.beginPath(); ctx.moveTo(k, -20); ctx.lineTo(k, 4); ctx.stroke(); }
  ctx.fillStyle = '#9fe8ff'; ctx.fillRect(-7, 2, 14, 4);
  ctx.restore();
}

// ================= 조립 =================
let PARTS = null;
export function buildDiva() {
  if (PARTS) return PARTS;
  PARTS = {
    head: sprite(320, 330, 160, 175, (c) => drawHead(c)),
    cape: sprite(400, 430, 200, 10, drawCape),
    body: sprite(320, 470, 160, 50, drawBody),
    upper: sprite(80, 130, 40, 24, drawUpper),
    lower: sprite(80, 160, 40, 18, drawLower),
    tail: sprite(260, 330, 40, 160, drawTail),
    mic: sprite(40, 90, 20, 26, drawMic),
    shadowX: null,
    shadow: sprite(400, 80, 200, 40, (c) => { c.filter = 'blur(10px)'; c.fillStyle = 'rgba(20,30,70,0.35)'; c.beginPath(); c.ellipse(0, 0, 160, 22, 0, 0, Math.PI * 2); c.fill(); }),
  };
  // 표정별 머리 = 머리 바탕 복사 + 눈·입 덧그리기
  PARTS.faces = {};
  for (const ex of EXPRESSIONS) {
    const b = PARTS.head, c = makeCanvas(b.c.width, b.c.height), x = c.getContext('2d');
    x.drawImage(b.c, 0, 0); x.scale(S, S); x.translate(b.ox, b.oy); x.lineJoin = 'round'; x.lineCap = 'round';
    divaFace(x, ex);
    PARTS.faces[ex] = { c, w: b.w, h: b.h, ox: b.ox, oy: b.oy };
  }
  return PARTS;
}

function place(ctx, sp, x, y, rot = 0, flip = 1) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(flip, 1);
  ctx.drawImage(sp.c, -sp.ox, -sp.oy, sp.w, sp.h);
  ctx.restore();
}

/**
 * @param pose { arms:{L:{a1,a2},R:{a1,a2}}, bob, tilt, mouth }  (각도: 0 = 아래, π/2 = 바깥 수평, π = 위)
 * 발(드레스 밑단) 중심 = (x, y), s = 배율 (1 이면 키 약 620px)
 */
export function drawDiva(ctx, pose, x, y, s = 1) {
  const P = buildDiva();
  ctx.save();
  ctx.translate(x, y - (pose.bob || 0) * s); ctx.scale(s, s);
  place(ctx, P.shadow, 0, 0);
  const neckY = -400;
  place(ctx, P.cape, 0, neckY);
  place(ctx, P.tail, 30, neckY + 90);
  place(ctx, P.body, 0, neckY);
  for (const side of ['L', 'R']) {
    const sg = side === 'L' ? -1 : 1, a = pose.arms[side];
    const shx = sg * 62, shy = neckY + 34;
    const ex = shx + sg * Math.sin(a.a1) * UPPER_LEN, ey = shy + Math.cos(a.a1) * UPPER_LEN;
    place(ctx, P.lower, ex, ey, -sg * a.a2, sg);
    place(ctx, P.upper, shx, shy, -sg * a.a1, sg);
    if (side === 'R') {
      const hx = ex + sg * Math.sin(a.a2) * (LOWER_LEN + 20), hy = ey + Math.cos(a.a2) * (LOWER_LEN + 20);
      place(ctx, P.mic, hx, hy, a.a2 > 1.9 ? -sg * 0.45 : -sg * a.a2 + Math.PI * 0.85);
    }
  }
  ctx.save(); ctx.translate(0, neckY - 84); ctx.rotate(pose.tilt || 0); ctx.scale(HEAD_S, HEAD_S);
  const head = P.faces[pose.expr || (pose.mouth > 0.3 ? 'sing' : 'normal')] || P.faces.normal;
  ctx.drawImage(head.c, -head.ox, -head.oy, head.w, head.h);
  ctx.restore();
  ctx.restore();
}

/** 게임용 (표정 포함): s 는 drawDiva 와 같은 배율 */
export function drawDivaExpr(ctx, pose, x, y, s) { drawDiva(ctx, pose, x, y, s); return true; }
