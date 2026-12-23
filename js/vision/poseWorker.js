// 자세 인식 전용 Worker (1단계 최적화)
// - MediaPipe 추론을 화면 그리기(메인 스레드)와 다른 스레드에서 실행해, 추론 시간이 화면 프레임을 막지 않게 한다.
// - 일반(classic) Worker 로 실행: MediaPipe 가 importScripts 로 기존 엔진(vision_wasm_internal.js)을 그대로 불러온다
//   → Worker 전용 엔진 파일을 추가로 넣지 않아도 된다 (단일 HTML 크기 유지).
// - 라이브러리: 단일 HTML 빌드에서는 이 스크립트 앞에 IIFE 번들(self.Vision)이 붙어 있고,
//   폴더 실행에서는 메인이 알려 준 주소(vendor/mediapipe/vision_bundle.js)를 importScripts 한다.
// - 메시지
//   메인 → { type:'init', libUrl, wasmLoaderPath, wasmBinaryPath | loaderData, wasmData (ArrayBuffer), model(ArrayBuffer), delegate, strips, conf }
//   메인 → { type:'frame', id, frame(VideoFrame|ImageBitmap), ts }      (frame 은 transfer, 여기서 close)
//   Worker → { type:'ready', delegate } | { type:'error', msg } | { type:'result', id, landmarks, inferMs, error? }
/* eslint-env worker */
'use strict';

let instances = []; // [{ lm, strip, canvas, ctx }]
let busy = null;     // numPoses 바꾸는 중이면 그 Promise (끝날 때까지 프레임 처리 대기)
let delegate = 'GPU';

function torsoCenterX(lm) {
  let s = 0, n = 0;
  for (const i of [11, 12, 23, 24]) if (lm[i]) { s += lm[i].x; n++; }
  return n ? s / n : 0.5;
}

async function init(m) {
  // m.soloModel: 혼자용 전체 화면 검출기(strip.solo)에 쓸 모델 (없으면 m.model)
  for (const it of instances) { try { it.lm.close(); } catch (_) {} }
  instances = [];
  if (!self.Vision) importScripts(m.libUrl);
  const lib = self.Vision;
  if (!lib || !lib.PoseLandmarker) throw new Error('MediaPipe 라이브러리를 불러오지 못했습니다');
  if (typeof OffscreenCanvas === 'undefined') throw new Error('OffscreenCanvas 미지원');
  // 단일 HTML(특히 file://)에서는 엔진 데이터를 받아 Worker 안에서 blob 주소를 만든다
  const loader = m.loaderData ? URL.createObjectURL(new Blob([m.loaderData], { type: 'text/javascript' })) : m.wasmLoaderPath;
  const binary = m.wasmData ? URL.createObjectURL(new Blob([m.wasmData], { type: 'application/wasm' })) : m.wasmBinaryPath;
  const fileset = { wasmLoaderPath: loader, wasmBinaryPath: binary };
  const buf = new Uint8Array(m.model);
  const soloBuf = m.soloModel ? new Uint8Array(m.soloModel) : buf;
  const c = m.conf;
  delegate = m.delegate || 'GPU';
  for (const strip of m.strips) {
    const make = (dlg) => lib.PoseLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetBuffer: strip.solo ? soloBuf : buf, delegate: dlg },
      runningMode: 'VIDEO',
      numPoses: strip.numPoses,
      minPoseDetectionConfidence: c.minPoseDetectionConfidence,
      minPosePresenceConfidence: c.minPosePresenceConfidence,
      minTrackingConfidence: c.minTrackingConfidence,
      outputSegmentationMasks: false,
    });
    let lm;
    try { lm = await make(delegate); }
    catch (e) { if (delegate === 'CPU') throw e; delegate = 'CPU'; lm = await make(delegate); } // GPU 를 못 쓰면 CPU 로
    const multi = m.strips.length > 1 && !strip.solo;
    const canvas = multi ? new OffscreenCanvas(1, 1) : null;
    instances.push({ lm, strip, canvas, ctx: null });
  }
}

/** poseEngine.js 의 detect 와 같은 계산 (혼자 모드: 전체 화면 1회 / 구역 모드: 구역별 검출 → 전체 화면 좌표로 변환, 몸 중심 구역만 채택) */
/** 2인 '짝 창' 검출 (poseEngine._detectPair 와 같은 계산) */
function detectPair(source, ts, wins, stripMaxH) {
  const list = instances.filter((i) => !i.strip.solo);
  const sw = source.displayWidth || source.videoWidth || source.width, sh = source.displayHeight || source.videoHeight || source.height;
  const out = [];
  list.forEach((it, k) => {
    const w = wins[k]; if (!w) return;
    const srcW = (w.x1 - w.x0) * sw;
    const scale = Math.min(1, stripMaxH / sh);
    const cw = Math.round(srcW * scale), ch = Math.round(sh * scale);
    if (it.canvas.width !== cw || it.canvas.height !== ch || !it.ctx) { it.canvas.width = cw; it.canvas.height = ch; it.ctx = it.canvas.getContext('2d', { willReadFrequently: false }); }
    it.ctx.drawImage(source, w.x0 * sw, 0, srcW, sh, 0, 0, cw, ch);
    const r = it.lm.detectForVideo(it.canvas, ts);
    let best = null, bd = 0.22;
    for (const pose of r.landmarks) {
      const mapped = pose.map((p) => ({ x: w.x0 + p.x * (w.x1 - w.x0), y: p.y, z: p.z, visibility: p.visibility, presence: p.presence }));
      const d = Math.abs(torsoCenterX(mapped) - w.cx);
      if (d < bd) { bd = d; best = mapped; }
    }
    if (best) out.push(best);
  });
  return out;
}

function detect(source, ts, layout, stripMaxH = 720, wins = null) {
  if (layout === 'pair' && wins) return detectPair(source, ts, wins, stripMaxH);
  const solo = instances.find((i) => i.strip.solo);
  if (solo && layout === 'solo') return solo.lm.detectForVideo(source, ts).landmarks;
  const list = instances.filter((i) => !i.strip.solo);
  if (list.length === 1) return list[0].lm.detectForVideo(source, ts).landmarks;
  const sw = source.displayWidth || source.videoWidth || source.width, sh = source.displayHeight || source.videoHeight || source.height;
  const out = [];
  for (const it of list) {
    const { x0, x1, core } = it.strip;
    const srcW = (x1 - x0) * sw;
    const scale = Math.min(1, stripMaxH / sh);
    const cw = Math.round(srcW * scale), ch = Math.round(sh * scale);
    if (it.canvas.width !== cw || it.canvas.height !== ch || !it.ctx) { it.canvas.width = cw; it.canvas.height = ch; it.ctx = it.canvas.getContext('2d', { willReadFrequently: false }); }
    it.ctx.drawImage(source, x0 * sw, 0, srcW, sh, 0, 0, cw, ch);
    const r = it.lm.detectForVideo(it.canvas, ts);
    for (const pose of r.landmarks) {
      const mapped = pose.map((p) => ({ x: x0 + p.x * (x1 - x0), y: p.y, z: p.z, visibility: p.visibility, presence: p.presence }));
      const cx = torsoCenterX(mapped);
      if (cx >= core[0] && cx < core[1]) out.push(mapped);
    }
  }
  return out;
}

self.onmessage = async (e) => {
  const m = e.data;
  if (m.type === 'init') {
    try { await init(m); self.postMessage({ type: 'ready', delegate }); }
    catch (err) { self.postMessage({ type: 'error', msg: String((err && err.message) || err) }); }
  } else if (m.type === 'opts') {
    // 플레이 인원에 맞춰 numPoses 변경 (poseEngine.setPlayers)
    busy = Promise.all(instances.map((it, i) => (m.numPoses[i] ? it.lm.setOptions({ numPoses: m.numPoses[i] }) : null)))
      .catch((err) => console.warn('[poseWorker] numPoses 변경 실패', err))
      .finally(() => { busy = null; });
  } else if (m.type === 'frame') {
    if (busy) await busy;
    const t0 = performance.now();
    try {
      const landmarks = detect(m.frame, m.ts, m.layout, m.stripMaxH || 720, m.wins);
      // 랜드마크를 일반 객체로 복사 (구조화 복제 대상)
      const plain = landmarks.map((pose) => pose.map((p) => ({ x: p.x, y: p.y, z: p.z, visibility: p.visibility, presence: p.presence })));
      self.postMessage({ type: 'result', id: m.id, landmarks: plain, inferMs: performance.now() - t0 });
    } catch (err) {
      self.postMessage({ type: 'result', id: m.id, landmarks: [], inferMs: performance.now() - t0, error: String((err && err.message) || err) });
    } finally {
      try { m.frame.close(); } catch (_) {}
    }
  } else if (m.type === 'close') {
    for (const it of instances) { try { it.lm.close(); } catch (_) {} }
    instances = [];
  }
};
