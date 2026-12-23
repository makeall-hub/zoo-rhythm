// 단일 HTML 빌드: node tools/build-single.mjs  (또는 npm run build)
// 결과: dist/zoo-rhythm.html — 서버·설치 없이 더블클릭으로 실행 (Chrome/Edge)
// 게임 코드 + MediaPipe 라이브러리 + 엔진(wasm) + lite 모델 + 검증 도구를 한 파일에 넣는다.
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rd = (p, enc = 'utf8') => fs.readFileSync(path.join(ROOT, p), enc);
const b64 = (p) => fs.readFileSync(path.join(ROOT, p)).toString('base64');
const MODELS = (process.argv.find((a) => a.startsWith('--models=')) || '--models=lite').slice(9).split(',');

// 1) 코드 묶기
const res = await build({
  entryPoints: [path.join(ROOT, 'tools/single-entry.js')],
  bundle: true, format: 'iife', minify: true, write: false, target: 'chrome100',
  logLevel: 'error', legalComments: 'none',
});
const js = res.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');

// 2) 페이지 조립
const css = rd('css/style.css');
const index = rd('index.html');
const body = index.slice(index.indexOf('<body>') + 6, index.indexOf('</body>')).replace(/<script[\s\S]*?<\/script>/g, '');
const verify = rd('tools/verify.html');
// 검증 도구 CSS 는 body.verify 아래로 한정 (게임 CSS 와 충돌 방지)
const scope = (css) => css.split('}').map((rule) => {
  const i = rule.indexOf('{');
  if (i < 0) return rule;
  const sel = rule.slice(0, i).split(',').map((x) => x.trim()).filter(Boolean)
    .map((x) => (x === 'body' ? 'body.verify' : x === '*' ? 'body.verify *' : `body.verify ${x}`)).join(', ');
  return `${sel} ${rule.slice(i)}`;
}).join('}');
const vStyle = scope(verify.match(/<style>([\s\S]*?)<\/style>/)[1]) + '\nhtml:has(body.verify), body.verify { overflow: auto; height: auto; }';
const vBody = verify.slice(verify.indexOf('<body>') + 6, verify.indexOf('</body>')).replace(/<script[\s\S]*?<\/script>/g, '');
const data = (id, p) => `<script type="application/octet-stream" id="${id}">${b64(p)}</script>\n`;
// 자세 인식 Worker: MediaPipe IIFE 번들(self.Vision) + Worker 코드를 한 스크립트로 (Blob 주소로 실행)
const workerSrc = rd('vendor/mediapipe/vision_bundle.js').replace(/\/\/# sourceMappingURL=.*$/m, '') + '\n;\n' + rd('js/vision/poseWorker.js');
const workerBlock = `<script type="application/octet-stream" id="zr-worker">${Buffer.from(workerSrc).toString('base64')}</script>\n`;
// 곡 음원 (songs/audio/*.mp3) → zr-audio-<이름>
const audioDir = path.join(ROOT, 'songs/audio');
const audioBlocks = fs.existsSync(audioDir) ? fs.readdirSync(audioDir).filter((f) => f.endsWith('.mp3')).map((f) => data(`zr-audio-${f.replace(/\.mp3$/, '')}`, `songs/audio/${f}`)).join('') : '';
const version = new Date().toISOString().slice(0, 16).replace('T', ' ');

const html = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>ZOO RHYTHM — 동물 도시 리듬 페스티벌</title>
<!-- 단일 파일 빌드 ${version} · 원본: zoo-rhythm 폴더 · MediaPipe(Apache-2.0) 포함 -->
<style>
${css}
${vStyle}
</style>
</head>
<body>
${body}
<template id="zr-verify">${vBody}</template>
${workerBlock}${audioBlocks}${data('zr-loader', 'vendor/mediapipe/wasm/vision_wasm_internal.js')}${data('zr-wasm', 'vendor/mediapipe/wasm/vision_wasm_internal.wasm')}${MODELS.map((m) => data(`zr-model-${m}`, `models/pose_landmarker_${m}.task`)).join('')}<script>
${js}
</script>
</body>
</html>
`;
fs.mkdirSync(path.join(ROOT, 'dist'), { recursive: true });
const out = path.join(ROOT, 'dist/zoo-rhythm.html');
fs.writeFileSync(out, html);
console.log(`✔ ${path.relative(ROOT, out)}  ${(html.length / 1024 / 1024).toFixed(1)}MB  (모델: ${MODELS.join(', ')})`);
