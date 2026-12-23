// 단일 HTML 빌드의 진입점 (tools/build-single.mjs 가 사용)
// - MediaPipe 라이브러리는 코드에 함께 묶고, 엔진(wasm)·모델은 HTML 안의 데이터 블록에서 꺼내 씀
// - 주소 끝이 #verify 이면 게임 대신 1단계 검증 도구를 연다
import * as visionLib from '../vendor/mediapipe/vision_bundle.mjs';

function bytes(id) {
  const el = document.getElementById(id);
  if (!el) return null;
  const bin = atob(el.textContent.trim());
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}
const cache = {};
globalThis.__ZR_EMBED__ = {
  lib: visionLib,
  loaderUrl: () => (cache.loader ||= URL.createObjectURL(new Blob([bytes('zr-loader')], { type: 'text/javascript' }))),
  binaryUrl: () => (cache.wasm ||= URL.createObjectURL(new Blob([bytes('zr-wasm')], { type: 'application/wasm' }))),
  model: (name) => bytes(`zr-model-${name}`),
  loaderBytes: () => bytes('zr-loader'),
  wasmBytes: () => bytes('zr-wasm'),
  // 곡 음원: songs/audio/xxx.mp3 → 데이터 블록 zr-audio-xxx
  audio: (url) => { const m = /([^/]+)\.mp3$/.exec(url || ''); return m ? bytes(`zr-audio-${m[1]}`) : null; },
  workerUrl: () => (cache.worker ||= URL.createObjectURL(new Blob([bytes('zr-worker')], { type: 'text/javascript' }))),
};

const isVerify = location.hash === '#verify' || new URLSearchParams(location.search).has('verify');
if (isVerify) {
  const tpl = document.getElementById('zr-verify');
  document.title = 'ZOO RHYTHM · 1단계 동작 인식 검증 도구';
  document.body.className = 'verify';
  // 게임 화면 요소만 지우고 검증 도구 화면을 넣는다 (내장 데이터 블록은 그대로 둠)
  for (const id of ['game', 'boot', 'settings']) document.getElementById(id)?.remove();
  const wrap = document.createElement('div');
  wrap.innerHTML = tpl.innerHTML;
  document.body.prepend(...wrap.childNodes);
  import('./verify.js');
} else {
  import('../js/main.js');
}
