// 오리지널 동물 밴드 캐릭터 (이 게임만의 디자인)
//  지라(기린 댄서) · 펭고(펭귄 키타리스트) · 타이가(호랑이 DJ) · 포포(하마 드러머) · 루루(코끼리 트럼펫)
// 모두 단순 도형으로 그려 가볍게 동작하고, 박자(beat)와 흥(hype)에 맞춰 춤춘다.

const TAU = Math.PI * 2;
function ell(ctx, x, y, rx, ry, fill, rot = 0) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, TAU); ctx.fillStyle = fill; ctx.fill(); }
function eye(ctx, x, y, r, look = 0) { ell(ctx, x, y, r, r * 1.1, '#fff'); ell(ctx, x + look * r * 0.3, y + r * 0.1, r * 0.55, r * 0.62, '#1b0f2e'); ell(ctx, x + look * r * 0.3 - r * 0.18, y - r * 0.15, r * 0.18, r * 0.18, '#fff'); }
function smile(ctx, x, y, w, open = 0) {
  ctx.beginPath();
  if (open > 0.2) { ctx.ellipse(x, y, w * 0.5, w * 0.35 * open + w * 0.1, 0, 0, Math.PI); ctx.fillStyle = '#5a1530'; ctx.fill(); }
  else { ctx.arc(x, y - w * 0.3, w * 0.5, 0.2 * Math.PI, 0.8 * Math.PI); ctx.strokeStyle = '#2a1030'; ctx.lineWidth = w * 0.12; ctx.lineCap = 'round'; ctx.stroke(); }
}
function arm(ctx, x1, y1, ang, len, w, color) {
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 + Math.cos(ang) * len, y1 + Math.sin(ang) * len); ctx.stroke();
}

// beat: 박 위상(0~1), hype: 0~1, cheer: 0~1(환호 동작)
export function drawGiraffe(ctx, x, y, s, beat, hype, cheer) {
  const b = Math.sin(beat * TAU), bob = Math.abs(Math.sin(beat * Math.PI)) * 8 * s;
  const sway = b * 0.12 * (0.5 + hype);
  ctx.save(); ctx.translate(x, y - bob); ctx.scale(s, s);
  const Y = '#ffc94a', SP = '#d98a2b';
  // 다리
  ell(ctx, -22, 0, 12, 40, Y); ell(ctx, 22, 0, 12, 40, Y);
  // 몸
  ell(ctx, 0, -50, 46, 40, Y);
  ell(ctx, -18, -60, 9, 7, SP); ell(ctx, 16, -40, 11, 8, SP); ell(ctx, 4, -72, 7, 6, SP);
  // 팔 (환호 시 위로)
  const up = -Math.PI / 2 - 0.4 - cheer * 0.3;
  arm(ctx, -38, -62, cheer > 0.3 ? up : Math.PI * 0.75 + b * 0.3, 42, 13, Y);
  arm(ctx, 38, -62, cheer > 0.3 ? -Math.PI - up : Math.PI * 0.25 - b * 0.3, 42, 13, Y);
  // 목 + 머리
  ctx.save(); ctx.translate(0, -84); ctx.rotate(sway);
  ctx.fillStyle = Y; ctx.fillRect(-13, -120, 26, 124);
  ell(ctx, 0, -95, 6, 8, SP); ell(ctx, 3, -45, 7, 6, SP);
  ell(ctx, 0, -140, 34, 28, Y);
  ell(ctx, 0, -126, 22, 14, '#ffe3a1');
  ctx.fillStyle = SP; ctx.fillRect(-18, -178, 6, 20); ctx.fillRect(12, -178, 6, 20);
  ell(ctx, -15, -180, 7, 7, '#a65f1a'); ell(ctx, 15, -180, 7, 7, '#a65f1a');
  ell(ctx, -36, -150, 13, 7, Y, -0.4); ell(ctx, 36, -150, 13, 7, Y, 0.4);
  // 네온 선글라스
  ctx.fillStyle = '#ff4fd8'; ctx.fillRect(-26, -152, 22, 12); ctx.fillRect(4, -152, 22, 12); ctx.fillRect(-4, -149, 8, 4);
  smile(ctx, 0, -122, 16, cheer);
  ctx.restore();
  ctx.restore();
}

export function drawPenguin(ctx, x, y, s, beat, hype, cheer) {
  const bob = Math.abs(Math.sin(beat * Math.PI)) * 10 * s;
  const tilt = Math.sin(beat * TAU) * 0.08;
  ctx.save(); ctx.translate(x, y - bob); ctx.scale(s, s); ctx.rotate(tilt);
  ell(ctx, -18, 4, 16, 8, '#ff9a3c'); ell(ctx, 18, 4, 16, 8, '#ff9a3c');
  ell(ctx, 0, -60, 52, 64, '#26304f');
  ell(ctx, 0, -50, 38, 50, '#f4f7ff');
  // 키타(키보드 기타)
  ctx.save(); ctx.rotate(-0.35);
  ctx.fillStyle = '#3ee8ff'; ctx.fillRect(-70, -52, 130, 30);
  ctx.fillStyle = '#fff'; for (let i = 0; i < 8; i++) ctx.fillRect(-62 + i * 14, -48, 10, 18);
  ctx.fillStyle = '#14062b'; for (let i = 0; i < 7; i++) if (i % 3 !== 2) ctx.fillRect(-54 + i * 14, -48, 6, 10);
  ctx.restore();
  // 날개
  const flap = cheer > 0.3 ? -1.2 : Math.sin(beat * TAU * 2) * 0.2;
  ell(ctx, -50, -62, 12, 32, '#26304f', 0.5 + flap);
  ell(ctx, 50, -62, 12, 32, '#26304f', -0.5 - flap);
  // 머리
  ell(ctx, 0, -130, 40, 36, '#26304f');
  ell(ctx, 0, -124, 28, 24, '#f4f7ff');
  eye(ctx, -12, -132, 7, Math.sin(beat * TAU)); eye(ctx, 12, -132, 7, Math.sin(beat * TAU));
  ctx.beginPath(); ctx.moveTo(-8, -118); ctx.lineTo(8, -118); ctx.lineTo(0, -106); ctx.closePath(); ctx.fillStyle = '#ff9a3c'; ctx.fill();
  // 헤드폰 비니
  ell(ctx, 0, -160, 30, 10, '#ff4fd8');
  ctx.restore();
}

export function drawTiger(ctx, x, y, s, beat, hype, cheer) {
  const bob = Math.abs(Math.sin(beat * Math.PI)) * 6 * s;
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  // DJ 부스
  ctx.fillStyle = '#1d0b3d'; ctx.fillRect(-120, -70, 240, 70);
  ctx.fillStyle = '#ff4fd8'; ctx.fillRect(-120, -74, 240, 6);
  ell(ctx, -60, -76, 34, 8, '#2c1a55'); ell(ctx, 60, -76, 34, 8, '#2c1a55');
  ell(ctx, -60, -76, 10, 3, '#3ee8ff'); ell(ctx, 60, -76, 10, 3, '#3ee8ff');
  ctx.translate(0, -bob);
  const O = '#ff8a2a', W = '#fff1df', K = '#2a1030';
  ell(ctx, 0, -110, 50, 40, O);
  // 팔: 박자에 맞춰 디스크 스크래치, 환호 시 위로
  const a = Math.sin(beat * TAU) * 0.35;
  arm(ctx, -40, -120, cheer > 0.3 ? -2.2 : 2.5 + a, 52, 16, O);
  arm(ctx, 40, -120, cheer > 0.3 ? -0.9 : 0.6 - a, 52, 16, O);
  // 머리
  ell(ctx, 0, -175, 52, 46, O);
  ell(ctx, -38, -212, 14, 14, O); ell(ctx, 38, -212, 14, 14, O);
  ell(ctx, -38, -212, 7, 7, '#ffd0b0'); ell(ctx, 38, -212, 7, 7, '#ffd0b0');
  ctx.fillStyle = K;
  for (const sx of [-1, 1]) { ctx.save(); ctx.scale(sx, 1); ctx.beginPath(); ctx.moveTo(48, -190); ctx.lineTo(30, -184); ctx.lineTo(48, -178); ctx.fill(); ctx.beginPath(); ctx.moveTo(50, -168); ctx.lineTo(34, -164); ctx.lineTo(50, -158); ctx.fill(); ctx.restore(); }
  ctx.beginPath(); ctx.moveTo(-8, -220); ctx.lineTo(0, -200); ctx.lineTo(8, -220); ctx.fill();
  ell(ctx, 0, -158, 30, 22, W);
  eye(ctx, -18, -184, 8, 0); eye(ctx, 18, -184, 8, 0);
  ell(ctx, 0, -164, 8, 6, '#e0457b');
  smile(ctx, 0, -150, 18, 0.3 + cheer * 0.7);
  // 헤드폰
  ctx.strokeStyle = '#3ee8ff'; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.arc(0, -180, 56, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
  ell(ctx, -54, -172, 12, 18, '#3ee8ff'); ell(ctx, 54, -172, 12, 18, '#3ee8ff');
  ctx.restore();
}

export function drawHippo(ctx, x, y, s, beat, hype, cheer) {
  const hit = Math.pow(1 - (beat % 0.5) * 2, 3);
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  const P = '#a58bd9', D = '#8c70c4';
  // 드럼
  ell(ctx, -70, -40, 40, 14, '#ffd23e'); ctx.fillStyle = '#d93f8c'; ctx.fillRect(-110, -40, 80, 40); ell(ctx, -70, 0, 40, 14, '#b02a6c');
  ell(ctx, 70, -40, 40, 14, '#ffd23e'); ctx.fillStyle = '#3e7bff'; ctx.fillRect(30, -40, 80, 40); ell(ctx, 70, 0, 40, 14, '#2a55b5');
  ell(ctx, 0, -95, 62, 54, P);
  // 스틱
  const ang = -0.6 - hit * 0.9;
  ctx.save(); ctx.translate(-48, -110); ctx.rotate(cheer > 0.3 ? -2.4 : -Math.PI + 0.3 - ang * 0.5); arm(ctx, 0, 0, 0, 48, 18, P); ctx.fillStyle = '#fff'; ctx.fillRect(40, -3, 40, 6); ctx.restore();
  ctx.save(); ctx.translate(48, -110); ctx.rotate(cheer > 0.3 ? -0.7 : ang * 0.5); arm(ctx, 0, 0, 0, 48, 18, P); ctx.fillStyle = '#fff'; ctx.fillRect(40, -3, 40, 6); ctx.restore();
  // 머리
  const by = -165 - hit * 4;
  ell(ctx, 0, by, 50, 40, P);
  ell(ctx, 0, by + 22, 46, 26, D);
  ell(ctx, -14, by + 18, 5, 6, '#5a3d8f'); ell(ctx, 14, by + 18, 5, 6, '#5a3d8f');
  ell(ctx, -30, by - 38, 10, 10, P); ell(ctx, 30, by - 38, 10, 10, P);
  eye(ctx, -18, by - 14, 8, 0); eye(ctx, 18, by - 14, 8, 0);
  smile(ctx, 0, by + 34, 20, cheer);
  ctx.restore();
}

export function drawElephant(ctx, x, y, s, beat, hype, cheer) {
  const bob = Math.abs(Math.sin(beat * Math.PI)) * 7 * s;
  ctx.save(); ctx.translate(x, y - bob); ctx.scale(s, s);
  const G = '#8fd3ff', D = '#6cb6e6';
  ell(ctx, -20, -4, 16, 22, G); ell(ctx, 20, -4, 16, 22, G);
  ell(ctx, 0, -60, 50, 50, G);
  ell(ctx, 0, -50, 30, 34, '#ffffff33');
  // 귀 (박자에 맞춰 펄럭)
  const f = Math.sin(beat * TAU) * 0.15;
  ell(ctx, -58, -130, 34, 40, D, -0.3 - f); ell(ctx, 58, -130, 34, 40, D, 0.3 + f);
  ell(ctx, -58, -130, 22, 28, '#ffb3d1', -0.3 - f); ell(ctx, 58, -130, 22, 28, '#ffb3d1', 0.3 + f);
  ell(ctx, 0, -130, 44, 40, G);
  eye(ctx, -16, -142, 7, 0); eye(ctx, 16, -142, 7, 0);
  // 코 + 트럼펫 (환호 시 코를 위로)
  ctx.strokeStyle = G; ctx.lineWidth = 18; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, -118);
  if (cheer > 0.3) ctx.quadraticCurveTo(30, -150, 40, -200); else ctx.quadraticCurveTo(10, -80, 40, -78 - Math.sin(beat * TAU) * 6);
  ctx.stroke();
  ctx.fillStyle = '#ffd23e';
  ctx.save(); ctx.translate(cheer > 0.3 ? 40 : 40, cheer > 0.3 ? -200 : -78); ctx.rotate(cheer > 0.3 ? -1.2 : 0);
  ctx.fillRect(0, -6, 40, 12); ctx.beginPath(); ctx.moveTo(40, -6); ctx.lineTo(60, -18); ctx.lineTo(60, 18); ctx.lineTo(40, 6); ctx.fill();
  ctx.restore();
  ctx.restore();
}

// 관객(실루엣): 다양한 동물 귀 모양
export function drawCrowdMember(ctx, x, y, s, kind, color, beat, jump) {
  const b = Math.abs(Math.sin((beat + kind * 0.13) * Math.PI)) * 10 * s * (0.4 + jump);
  ctx.save(); ctx.translate(x, y - b); ctx.scale(s, s);
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.ellipse(0, 40, 46, 50, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(0, -10, 32, 0, TAU); ctx.fill();
  switch (kind % 5) {
    case 0: ctx.beginPath(); ctx.ellipse(-14, -52, 8, 26, -0.15, 0, TAU); ctx.ellipse(14, -52, 8, 26, 0.15, 0, TAU); ctx.fill(); break; // 토끼 귀
    case 1: ctx.beginPath(); ctx.moveTo(-28, -24); ctx.lineTo(-20, -52); ctx.lineTo(-6, -36); ctx.moveTo(28, -24); ctx.lineTo(20, -52); ctx.lineTo(6, -36); ctx.fill(); break; // 고양이 귀
    case 2: ctx.beginPath(); ctx.arc(-24, -34, 12, 0, TAU); ctx.arc(24, -34, 12, 0, TAU); ctx.fill(); break; // 곰 귀
    case 3: ctx.beginPath(); ctx.ellipse(-36, -8, 18, 24, 0.3, 0, TAU); ctx.ellipse(36, -8, 18, 24, -0.3, 0, TAU); ctx.fill(); break; // 코끼리 귀
    default: ctx.beginPath(); ctx.moveTo(-10, -40); ctx.lineTo(-16, -62); ctx.lineTo(-2, -44); ctx.moveTo(10, -40); ctx.lineTo(16, -62); ctx.lineTo(2, -44); ctx.fill(); // 사슴 뿔
  }
  // 응원봉
  if (jump > 0.3) { ctx.strokeStyle = ['#3ee8ff', '#ff4fd8', '#ffd23e', '#7dff5a'][kind % 4]; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(30, 20); ctx.lineTo(48, -40 - b); ctx.stroke(); }
  ctx.restore();
}
