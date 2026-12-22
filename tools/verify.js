// 1단계 검증 도구: 게임과 '같은 모듈'(PoseEngine·Tracker·GestureRecognizer)을 그대로 사용해
// 실제 교실 웹캠 환경에서 1~4인 동시 인식과 6동작 인식을 수치로 확인한다. (영상은 저장하지 않음)
import { CONFIG, ACTIONS } from '../js/config.js';
import { Camera } from '../js/vision/camera.js';
import { PoseEngine } from '../js/vision/poseEngine.js';
import { InputHub } from '../js/vision/inputHub.js';
import { drawSkeleton, actionIcon } from '../js/render/icons.js';

const $ = (id) => document.getElementById(id);
const cv = $('view'), ctx = cv.getContext('2d');
const cam = new Camera(), pose = new PoseEngine(), hub = new InputHub({});
const COMBOS = [['L-UP'], ['R-UP'], ['L-OUT'], ['R-OUT'], ['L-KNEE'], ['R-KNEE'],
  ['L-UP', 'R-UP'], ['L-OUT', 'R-OUT'], ['L-UP', 'R-OUT'], ['L-UP', 'R-KNEE'], ['L-KNEE', 'R-UP'], ['L-OUT', 'R-KNEE'], ['L-UP', 'R-UP', 'L-KNEE']];

const S = {
  onsets: Array.from({ length: 4 }, () => Object.fromEntries(ACTIONS.map((a) => [a, 0]))),
  combo: Object.fromEntries(COMBOS.map((c) => [c.join('+'), { ok: 0, fail: 0, wrong: 0 }])),
  infer: [], posesHist: [], tracksCreated: 0, startT: performance.now(), lrConfusions: 0,
};
let test = null; // { combo, t0, done: Set(slot) , wrong:Set }

hub.on((slot, ev) => { if (ev.type === 'on') S.onsets[slot][ev.action]++; });

async function start() {
  $('stat').textContent = '카메라 연결 중…';
  if (!(await cam.start())) { $('stat').textContent = cam.error; return; }
  hub.setAspect(cam.aspect);
  hub.setSensitivity(+$('sens').value);
  await pose.init({ model: $('model').value, strategy: $('strategy').value, onProgress: (m) => { $('stat').textContent = m; } });
  hub.tracker.reset();
  const lastId = hub.tracker.nextId;
  pose.start(cam.video, (r) => {
    hub.onPose(r);
    if (r.inferMs) { S.infer.push(r.inferMs); if (S.infer.length > 300) S.infer.shift(); }
    S.posesHist.push(r.poses.length); if (S.posesHist.length > 300) S.posesHist.shift();
    S.tracksCreated = hub.tracker.nextId - lastId;
  });
  $('stat').textContent = `실행 중 (${pose.delegate}, ${pose.modelName}, ${pose.strategy}, ${pose.source}, ${pose.threaded ? "Worker" : "메인 스레드"})`;
}

$('start').onclick = start;
$('strategy').onchange = () => cam.status === 'on' && start();
$('model').onchange = () => cam.status === 'on' && start();
$('sens').onchange = () => hub.setSensitivity(+$('sens').value);
$('testBtn').onclick = () => nextTest(0);
$('export').onclick = () => {
  const inf = [...S.infer].sort((a, b) => a - b);
  const report = {
    date: new Date().toISOString(), userAgent: navigator.userAgent,
    video: `${cam.video.videoWidth}x${cam.video.videoHeight}`, delegate: pose.delegate, model: pose.modelName, strategy: pose.strategy,
    inferMsMedian: inf[Math.floor(inf.length / 2)], inferMsP95: inf[Math.floor(inf.length * 0.95)], poseFps: pose.stats.fps,
    posesHistogram: hist(S.posesHist), tracksCreated: S.tracksCreated, onsets: S.onsets, combo: S.combo, lrConfusions: S.lrConfusions,
  };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
  a.download = `zoo-rhythm-verify-${Date.now()}.json`; a.click();
};

function hist(arr) { const h = {}; for (const v of arr) h[v] = (h[v] || 0) + 1; return h; }

function nextTest(i) {
  if (i >= COMBOS.length) { test = null; $('target').textContent = '완료!'; return; }
  test = { i, combo: COMBOS[i], t0: performance.now() + 1500, done: new Set(), wrong: new Set() };
}

function evalTest(now) {
  if (!test || now < test.t0) return;
  const present = hub.slots.filter((s) => s.trackId !== null && s.status !== 'lost');
  const want = new Set(test.combo);
  for (const s of present) {
    if (test.done.has(s.i)) continue;
    const act = new Set(s.active);
    const exact = act.size === want.size && [...want].every((a) => act.has(a));
    // 좌우 혼동: 목표의 좌우 반전 입력이 켜짐
    const mirrored = [...act].some((a) => !want.has(a) && want.has((a[0] === 'L' ? 'R' : 'L') + a.slice(1)));
    if (mirrored && !test.wrong.has(s.i)) { test.wrong.add(s.i); S.lrConfusions++; }
    if (exact) test.done.add(s.i);
    else if ([...act].some((a) => !want.has(a)) && [...want].every((a) => act.has(a))) test.wrong.add(s.i);
  }
  const key = test.combo.join('+');
  if (present.length && test.done.size === present.length || now - test.t0 > 3000) {
    for (const s of present) {
      if (test.done.has(s.i)) S.combo[key].ok++; else S.combo[key].fail++;
      if (test.wrong.has(s.i)) S.combo[key].wrong++;
    }
    const i = test.i; test = null;
    setTimeout(() => nextTest(i + 1), 900);
  }
}

function render(now) {
  requestAnimationFrame(render);
  evalTest(now);
  pose.updateLayout(hub.tracker.tracks.filter((t) => t.confirmed).length); // 게임과 같은 규칙: 혼자면 전체 화면
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 1280, 720);
  const R = { x: 0, y: 0, w: 1280, h: 720 };
  if (cam.status === 'on') { ctx.save(); ctx.translate(1280, 0); ctx.scale(-1, 1); ctx.drawImage(cam.video, 0, 0, 1280, 720); ctx.restore(); ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, 0, 1280, 720); }
  // 검출 구역 표시 (혼자 모드에서는 전체 화면 검출이라 표시 안 함)
  if (pose.instances.filter((i) => !i.strip.solo).length > 1 && pose.layout !== 'solo') {
    ctx.strokeStyle = 'rgba(255,210,62,0.6)'; ctx.setLineDash([8, 8]);
    for (const it of pose.instances.filter((i) => !i.strip.solo)) for (const c of [it.strip.core[0], it.strip.core[1]]) { const x = (1 - c) * 1280; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 720); ctx.stroke(); }
    ctx.setLineDash([]);
  }
  hub.slots.forEach((s) => {
    if (s.trackId === null || !s.lm) return;
    const col = CONFIG.playerColors[s.i];
    drawSkeleton(ctx, s.lm, R, { color: col, active: s.active, lw: 6 });
    const hx = (1 - s.lm[0].x) * 1280, hy = Math.max(30, s.lm[0].y * 720 - 70);
    ctx.fillStyle = col; ctx.font = '900 30px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(`P${s.i + 1} (#${s.trackId})`, hx, hy);
    const order = ['L-UP', 'L-OUT', 'L-KNEE', 'R-KNEE', 'R-OUT', 'R-UP'];
    order.forEach((a, k) => actionIcon(ctx, a, hx - 125 + k * 50, hy + 30, 20, { lit: s.active.includes(a), label: false }));
    if (s.status !== 'ok') { ctx.fillStyle = '#ff6aa8'; ctx.font = '700 20px sans-serif'; ctx.fillText(s.status === 'lost' ? '인식 끊김' : '일부만 보임', hx, hy + 70); }
  });
  if (test) {
    $('target').textContent = (now < test.t0 ? '준비… ' : '') + test.combo.join(' + ');
    ctx.fillStyle = 'rgba(20,6,50,0.85)'; ctx.fillRect(390, 10, 500, 70);
    test.combo.forEach((a, k) => actionIcon(ctx, a, 640 - (test.combo.length - 1) * 40 + k * 80, 45, 30));
  }
  if (Math.floor(now / 250) !== render._t) { render._t = Math.floor(now / 250); tables(); }
}

function tables() {
  // 조합 결과
  $('combo').innerHTML = '<tr><th>조합</th><th>성공</th><th>실패</th><th>오인식</th><th>성공률</th></tr>' + COMBOS.map((c) => {
    const r = S.combo[c.join('+')]; const n = r.ok + r.fail;
    return `<tr><td>${c.join('+')}</td><td>${r.ok}</td><td>${r.fail}</td><td class="${r.wrong ? 'bad' : ''}">${r.wrong}</td><td class="${n ? (r.ok / n >= 0.9 ? 'ok' : 'bad') : ''}">${n ? Math.round((100 * r.ok) / n) + '%' : '-'}</td></tr>`;
  }).join('') + `<tr><td colspan=5>좌우 혼동: <b class="${S.lrConfusions ? 'bad' : 'ok'}">${S.lrConfusions}</b>회</td></tr>`;
  $('acts').innerHTML = '<tr><th></th>' + ACTIONS.map((a) => `<th>${a}</th>`).join('') + '<th>상태</th></tr>' + [0, 1, 2, 3].map((i) => {
    const s = hub.slots[i];
    return `<tr><td>P${i + 1}</td>${ACTIONS.map((a) => `<td class="${S.onsets[i][a] ? 'ok' : ''}">${S.onsets[i][a]}</td>`).join('')}<td>${s.trackId === null ? '-' : s.status}</td></tr>`;
  }).join('');
  const inf = [...S.infer].sort((a, b) => a - b);
  const h = hist(S.posesHist);
  const present = hub.realPresence;
  const steady = S.posesHist.length ? (S.posesHist.filter((n) => n === Math.max(...S.posesHist)).length / S.posesHist.length) : 0;
  $('perf').innerHTML = [
    `영상 ${cam.video.videoWidth || '-'}x${cam.video.videoHeight || '-'} · ${pose.delegate || '-'} · ${pose.modelName || '-'} · ${pose.strategy}${pose.hasSolo ? ' · ' + (pose.layout === 'solo' ? '혼자: 전체 화면(' + pose.soloModelName + ')' : '구역별') : ''}`,
    `인식 FPS ${pose.stats.fps} · 추론 중앙값 ${inf.length ? inf[Math.floor(inf.length / 2)].toFixed(1) : '-'}ms · p95 ${inf.length ? inf[Math.floor(inf.length * 0.95)].toFixed(1) : '-'}ms`,
    `현재 확정 인원 ${present}명 · 최근 프레임별 검출 수 ${JSON.stringify(h)}`,
    `최대 인원 동시 인식 비율 ${(steady * 100).toFixed(0)}% · 새로 생긴 트랙 수 ${S.tracksCreated} (사람 수보다 많이 늘면 ID 교체 발생)`,
  ].join('<br>');
  $('feat').innerHTML = hub.slots.filter((s) => s.features?.valid).map((s) => {
    const f = s.features, a = f.arms, kd = s.rec?.kneeDebug;
    const arm = (x) => (x.vis ? `rise ${x.rise.toFixed(2)} reach ${x.reach.toFixed(2)} elev ${x.elev.toFixed(0)}° elbow ${x.elbow.toFixed(0)}°` : '가려짐');
    return `P${s.i + 1}: L[${arm(a.L)}]<br>&nbsp;&nbsp;&nbsp;R[${arm(a.R)}]<br>&nbsp;&nbsp;&nbsp;knee ratio L ${kd?.rL?.toFixed(2) ?? '-'} R ${kd?.rR?.toFixed(2) ?? '-'} (on&lt;${kd?.onR.toFixed(2)} off&gt;${kd?.offR.toFixed(2)})`;
  }).join('<br>');
}

requestAnimationFrame(render);
if (new URLSearchParams(location.search).get('autostart')) start();
