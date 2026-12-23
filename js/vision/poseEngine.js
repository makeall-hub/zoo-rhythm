// MediaPipe Pose Landmarker (다중 인물, numPoses=4) 실행 엔진.
// - 라이브러리/모델은 로컬(vendor/, models/)을 먼저 쓰고, 없으면 공식 CDN 으로 대체 → 인터넷 없는 교실에서도 동작
// - requestVideoFrameCallback 으로 '새 카메라 프레임이 왔을 때만' 추론 → 렌더 루프(rAF)와 분리
// - 프레임 촬영 시각(captureTime)을 결과에 붙여 보내므로, 판정은 처리 지연과 무관하게 실제 동작 시각 기준
// - 검출 전략(strategy)
//     multi   : 전체 화면 1장에 numPoses=4 (가장 빠름. 사람이 화면에 크게 잡힐 때 적합)
//     strips2 : 화면을 겹치는 세로 2구역으로 나눠 각각 검출 → 멀리 선 4명처럼 '작은 사람' 검출률이 크게 오름 (기본값)
//     strips3 : 3구역 (가장 잘 잡히지만 연산량 최대)
//   구역 경계에 걸친 사람은 '몸 중심이 속한 구역(core)'의 결과만 사용해 중복을 없앤다.
// - 실행 스레드 (최적화)
//     Worker(기본): 추론을 별도 스레드(poseWorker.js)에서 실행 → 추론 시간이 화면 프레임을 막지 않는다.
//     메인(대체)  : Worker 를 만들 수 없거나(구형 브라우저 등) Worker 에서 GPU 초기화·실행이 실패하면 자동으로 예전 방식으로 실행.
//                   이때는 추론이 길면 추론 간격을 넓혀 화면 그릴 시간을 남긴다.
import { CONFIG } from '../config.js';

// 프로젝트 루트 (index.html 이든 tools/verify.html 이든 같은 위치의 vendor/, models/ 를 쓰도록)
// (단일 HTML 빌드에서는 import.meta 가 없으므로 페이지 위치로 대체)
const ROOT = (() => { try { return new URL('../../', import.meta.url); } catch (_) { return new URL('./', location.href); } })();
const fromRoot = (p) => new URL(p, ROOT).href;
// 단일 HTML 빌드: 라이브러리·엔진·모델이 파일 안에 내장되어 있음 (tools/build-single.mjs)
const EMBED = () => globalThis.__ZR_EMBED__ || null;

export const STRATEGIES = {
  multi: [{ x0: 0, x1: 1, core: [0, 1], numPoses: CONFIG.vision.maxPlayers }],
  strips2: [{ x0: 0, x1: 0.65, core: [0, 0.5], numPoses: 2 }, { x0: 0.35, x1: 1, core: [0.5, 1], numPoses: 2 }],
  strips3: [
    { x0: 0, x1: 0.45, core: [0, 0.3625], numPoses: 2 },
    { x0: 0.275, x1: 0.725, core: [0.3625, 0.6375], numPoses: 2 },
    { x0: 0.55, x1: 1, core: [0.6375, 1], numPoses: 2 },
  ],
};

// 혼자(1명)일 때 쓰는 전체 화면 검출기. 2구역 방식은 화면 가운데(구역 경계)에 선 사람의 몸·팔이 잘리고
// 프레임마다 다른 구역 결과가 번갈아 쓰여 인식이 흔들리므로, 1명일 때는 화면 전체를 정확한 모델로 한 번 검출한다
// (Lite 2구역 2회 대신 Full 전체 1회라 부담은 비슷).
const SOLO_STRIP = { x0: 0, x1: 1, core: [0, 1], numPoses: CONFIG.vision.maxPlayers, solo: true }; // 최대 참가 인원 (2명)

/** 검출 전략의 구역 목록 (+ 여러 구역이면 혼자용 전체 화면 검출기 추가) */
export function stripsFor(strategy) {
  const base = STRATEGIES[strategy] || STRATEGIES.strips2;
  return base.length > 1 && CONFIG.vision.soloLayout !== false ? [...base, SOLO_STRIP] : base;
}

function torsoCenterX(lm) {
  let s = 0, n = 0;
  for (const i of [11, 12, 23, 24]) if (lm[i]) { s += lm[i].x; n++; }
  return n ? s / n : 0.5;
}

export class PoseEngine {
  constructor() {
    this.landmarker = null;   // 첫 번째 인스턴스 (호환용)
    this.instances = [];      // [{ lm, strip, canvas }]
    this.strategy = 'strips2';
    this.vision = null;
    this.running = false;
    this.delegate = null;
    this.modelName = null;
    this.stats = { fps: 0, inferMs: 0, poses: 0, frames: 0 };
    this._lastTs = 0;
    this._fpsWin = [];
    this.lib = null;
    this.layout = 'strips';   // 'solo'(전체 화면 1회) | 'strips'(구역별) — updateLayout() 으로 결정
    this._layoutFrame = 0;
    this.threaded = false;    // true: Worker 에서 추론 중
    this.worker = null;
    this.workerError = null;  // Worker 를 못 쓴 이유 (디버그 표시용)
    this._initOpts = null;
  }

  // ---------------- Worker ----------------
  _workerAvailable() {
    if (CONFIG.vision.useWorker === false) return false;
    if (/[?&]worker=0/.test(location.search)) return false;
    return typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && (typeof VideoFrame !== 'undefined' || typeof createImageBitmap !== 'undefined');
  }

  _workerSources() {
    const E = EMBED();
    if (E) {
      if (!E.workerUrl) throw new Error('내장 Worker 없음');
      // 더블클릭(file://) 실행에서는 메인이 만든 blob 주소를 Worker 가 읽지 못하므로 엔진 데이터를 직접 넘겨 Worker 안에서 주소를 만든다
      const lb = E.loaderBytes?.(), wb = E.wasmBytes?.();
      if (!lb || !wb) throw new Error('내장 엔진 없음');
      return { url: E.workerUrl(), libUrl: '', loaderData: lb.buffer, wasmData: wb.buffer };
    }
    const V = CONFIG.vision;
    return {
      url: fromRoot('js/vision/poseWorker.js'),
      libUrl: fromRoot(V.localWorkerLibPath),
      wasmLoaderPath: fromRoot(V.localWasmPath + '/vision_wasm_internal.js'),
      wasmBinaryPath: fromRoot(V.localWasmPath + '/vision_wasm_internal.wasm'),
    };
  }

  async _initWorker(buf, soloBuf, strips, onProgress, delegate = 'GPU') {
    this._killWorker();
    const src = this._workerSources();
    onProgress?.('인식 엔진 초기화 중 (Worker)…');
    const w = new Worker(src.url, { name: 'zr-pose' });
    const V = CONFIG.vision;
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Worker 초기화 시간 초과')), 45000);
      w.onmessage = (e) => {
        if (e.data.type === 'ready') { clearTimeout(timer); this._workerDelegate = e.data.delegate || delegate; resolve(); }
        else if (e.data.type === 'error') { clearTimeout(timer); reject(new Error(e.data.msg)); }
      };
      w.onerror = (e) => { clearTimeout(timer); e.preventDefault?.(); reject(new Error(e.message || 'Worker 오류')); };
      w.postMessage({
        type: 'init', libUrl: src.libUrl, wasmLoaderPath: src.wasmLoaderPath, wasmBinaryPath: src.wasmBinaryPath, loaderData: src.loaderData, wasmData: src.wasmData,
        model: buf.slice().buffer, soloModel: soloBuf !== buf ? soloBuf.slice().buffer : null, delegate, strips: strips.map((s) => ({ ...s })),
        conf: { minPoseDetectionConfidence: V.minPoseDetectionConfidence, minPosePresenceConfidence: V.minPosePresenceConfidence, minTrackingConfidence: V.minTrackingConfidence },
      }, [src.loaderData, src.wasmData].filter(Boolean));
    }).catch((e) => { try { w.terminate(); } catch (_) {} throw e; });
    this.worker = w;
  }

  _killWorker() {
    if (this.worker) { try { this.worker.terminate(); } catch (_) {} }
    this.worker = null;
    this.threaded = false;
  }

  async _loadLib(onProgress) {
    const V = CONFIG.vision;
    const E = EMBED();
    if (E) {
      onProgress?.('인식 엔진 준비 중 (내장)…');
      return { lib: E.lib, fileset: { wasmLoaderPath: E.loaderUrl(), wasmBinaryPath: E.binaryUrl() }, source: 'embedded' };
    }
    try {
      onProgress?.('인식 엔진 불러오는 중 (로컬)…');
      const lib = await import(fromRoot(V.localLibPath));
      const fileset = await lib.FilesetResolver.forVisionTasks(fromRoot(V.localWasmPath));
      return { lib, fileset, source: 'local' };
    } catch (e) {
      console.warn('[PoseEngine] 로컬 라이브러리 실패 → CDN 사용', e);
      onProgress?.('인식 엔진 불러오는 중 (인터넷)…');
      const lib = await import(/* @vite-ignore */ V.remoteLibPath);
      const fileset = await lib.FilesetResolver.forVisionTasks(V.remoteWasmPath);
      return { lib, fileset, source: 'cdn' };
    }
  }

  async _modelBuffer(model, onProgress) {
    const V = CONFIG.vision;
    const tryFetch = async (url) => {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      return new Uint8Array(await r.arrayBuffer());
    };
    const E = EMBED();
    if (E) {
      const buf = E.model(model);
      if (buf) return buf;
      console.warn(`[PoseEngine] 내장 모델 없음(${model}) → 인터넷에서 시도 후 실패 시 lite 사용`);
      try { return await tryFetch(V.remoteModelPath.replaceAll('{m}', model)); } catch (_) { return E.model('lite'); }
    }
    try {
      onProgress?.(`자세 인식 모델(${model}) 불러오는 중…`);
      return await tryFetch(fromRoot(V.localModelPath.replaceAll('{m}', model)));
    } catch (e) {
      console.warn('[PoseEngine] 로컬 모델 실패 → 원격', e);
      return await tryFetch(V.remoteModelPath.replaceAll('{m}', model));
    }
  }

  async init({ model = 'lite', delegate = 'GPU', strategy = 'strips2', onProgress, _noWorker = false } = {}) {
    if (!this.lib) {
      const { lib, fileset, source } = await this._loadLib(onProgress);
      this.lib = lib; this.vision = fileset; this.source = source;
    }
    const buf = await this._modelBuffer(model, onProgress);
    const V = CONFIG.vision;
    const strips = stripsFor(strategy);
    const soloModel = CONFIG.vision.soloModel || model;
    let soloBuf = buf;
    if (strips.some((s) => s.solo) && soloModel !== model) {
      try { soloBuf = await this._modelBuffer(soloModel, onProgress); } catch (e) { console.warn('[PoseEngine] 혼자용 모델 실패 → 같은 모델 사용', e); }
    }
    this.soloModelName = strips.some((s) => s.solo) ? (soloBuf === buf ? model : soloModel) : null;
    this.layout = strips.some((s) => s.solo) ? 'solo' : 'strips';
    this._initOpts = { model, delegate, strategy, onProgress };
    this.stats.inferMs = 0; this._nInfer = 0; this._inferHist = [];
    this._numPoses = strips.map((s) => s.numPoses); this._players = -1;
    // 1순위: Worker (GPU 또는 CPU). 실패하면 아래 메인 스레드 방식으로 진행
    if (!_noWorker && this._workerAvailable()) {
      try {
        for (const it of this.instances) { try { it.lm?.close(); } catch (_) {} }
        await this._initWorker(buf, soloBuf, strips, onProgress, delegate);
        this.instances = strips.map((strip) => ({ lm: null, strip, canvas: null }));
        this.landmarker = { worker: true };
        this.threaded = true; this.workerError = null;
        this.delegate = this._workerDelegate || delegate; this.strategy = strategy; this.modelName = model;
        return true;
      } catch (e) {
        console.warn('[PoseEngine] Worker 사용 불가 → 메인 스레드에서 실행', e);
        this.workerError = String(e?.message || e);
        this._killWorker();
      }
    } else {
      this._killWorker();
    }
    const make = (dlg, numPoses, b = buf) => this.lib.PoseLandmarker.createFromOptions(this.vision, {
      baseOptions: { modelAssetBuffer: b, delegate: dlg },
      runningMode: 'VIDEO',
      numPoses,
      minPoseDetectionConfidence: V.minPoseDetectionConfidence,
      minPosePresenceConfidence: V.minPosePresenceConfidence,
      minTrackingConfidence: V.minTrackingConfidence,
      outputSegmentationMasks: false,
    });
    for (const it of this.instances) { try { it.lm?.close(); } catch (_) {} }
    this.instances = [];
    this.landmarker = null;
    onProgress?.('인식 엔진 초기화 중…');
    let dlg = delegate;
    for (const strip of strips) {
      let lm;
      const b = strip.solo ? soloBuf : buf;
      try { lm = await make(dlg, strip.numPoses, b); }
      catch (e) {
        if (dlg === 'CPU') throw e;
        console.warn('[PoseEngine] GPU 초기화 실패 → CPU', e);
        dlg = 'CPU';
        lm = await make(dlg, strip.numPoses, b);
      }
      const canvas = strips.length > 1 && !strip.solo ? document.createElement('canvas') : null;
      this.instances.push({ lm, strip, canvas });
    }
    this.landmarker = this.instances[0].lm;
    this.delegate = dlg;
    this.strategy = strategy;
    this.modelName = model;
    return true;
  }

  /** 전체 화면 검출용으로 영상을 inferMaxH 높이로 줄인 캔버스 (작으면 그대로). 좌표는 0~1 정규화라 변환 불필요 */
  _small(source) {
    const sw = source.videoWidth || source.width, sh = source.videoHeight || source.height;
    const H = CONFIG.vision.inferMaxH;
    if (!H || !sh || sh <= H) return source;
    const c = (this._smallCv ||= document.createElement('canvas'));
    const w = Math.round((sw * H) / sh);
    if (c.width !== w || c.height !== H) { c.width = w; c.height = H; this._smallCtx = c.getContext('2d'); }
    this._smallCtx.drawImage(source, 0, 0, w, H);
    return c;
  }

  /** 한 프레임 추론 → 전체 화면 기준 정규화 좌표의 포즈 목록 */
  detect(source, tMs, layout = 'strips', wins = this._pairWins) {
    const ts = Math.max(this._lastTs + 1, Math.round(tMs ?? performance.now()));
    this._lastTs = ts;
    const solo = this.instances.find((i) => i.strip.solo);
    if (layout === 'pair' && wins) return { landmarks: this._detectPair(source, ts, wins) };
    if (solo && layout === 'solo') return { landmarks: solo.lm.detectForVideo(this._small(source), ts).landmarks };
    const list = this.instances.filter((i) => !i.strip.solo);
    if (list.length === 1) return { landmarks: list[0].lm.detectForVideo(this._small(source), ts).landmarks };
    const sw = source.videoWidth || source.width, sh = source.videoHeight || source.height;
    const out = [];
    for (const it of list) {
      const { x0, x1, core } = it.strip;
      const srcW = (x1 - x0) * sw;
      const scale = Math.min(1, (CONFIG.vision.stripMaxH || 720) / sh);
      const cw = Math.round(srcW * scale), ch = Math.round(sh * scale);
      if (it.canvas.width !== cw || it.canvas.height !== ch) { it.canvas.width = cw; it.canvas.height = ch; it.ctx = it.canvas.getContext('2d', { willReadFrequently: false }); }
      it.ctx.drawImage(source, x0 * sw, 0, srcW, sh, 0, 0, cw, ch);
      const r = it.lm.detectForVideo(it.canvas, ts);
      for (const pose of r.landmarks) {
        const mapped = pose.map((p) => ({ x: x0 + p.x * (x1 - x0), y: p.y, z: p.z, visibility: p.visibility, presence: p.presence }));
        const cx = torsoCenterX(mapped);
        if (cx >= core[0] && cx < core[1]) out.push(mapped);
      }
    }
    return { landmarks: out };
  }

  /**
   * 2인 플레이 전용 '짝 창' 검출: 두 플레이어 각자의 위치를 가운데에 둔 창(가로 0.6)을 잘라 창마다 1명만 찾는다.
   * 고정 2구역(경계에서 몸이 잘리고, 구역마다 최대 2명이라 매번 사람 찾기까지 돎)보다
   * ① 플레이어가 늘 창 가운데라 잘림이 없고 ② numPoses=1 이라 따라가기만 해서 더 정확하고 가볍다.
   * @param wins [{ x0, x1, cx }] 카메라 원본 좌표(0~1), 왼쪽부터
   */
  _detectPair(source, ts, wins) {
    const list = this.instances.filter((i) => !i.strip.solo);
    const sw = source.videoWidth || source.width, sh = source.videoHeight || source.height;
    const out = [];
    list.forEach((it, k) => {
      const w = wins[k]; if (!w) return;
      const srcW = (w.x1 - w.x0) * sw;
      const scale = Math.min(1, (CONFIG.vision.stripMaxH || 720) / sh);
      const cw = Math.round(srcW * scale), ch = Math.round(sh * scale);
      if (it.canvas.width !== cw || it.canvas.height !== ch) { it.canvas.width = cw; it.canvas.height = ch; it.ctx = it.canvas.getContext('2d', { willReadFrequently: false }); }
      it.ctx.drawImage(source, w.x0 * sw, 0, srcW, sh, 0, 0, cw, ch);
      const r = it.lm.detectForVideo(it.canvas, ts);
      let best = null, bd = 0.22; // 창 가운데(그 플레이어 자리)에서 가장 가까운 사람만
      for (const pose of r.landmarks) {
        const mapped = pose.map((p) => ({ x: w.x0 + p.x * (w.x1 - w.x0), y: p.y, z: p.z, visibility: p.visibility, presence: p.presence }));
        const d = Math.abs(torsoCenterX(mapped) - w.cx);
        if (d < bd) { bd = d; best = mapped; }
      }
      if (best) out.push(best);
    });
    return out;
  }

  /**
   * 2인 플레이 중 두 플레이어 위치(카메라 원본 x, 0~1)를 알려 주면 '짝 창' 검출로 바꾼다. null 이면 해제.
   * 창은 플레이어가 0.06 이상 움직였을 때만 옮긴다 (창이 자주 움직이면 모델의 따라가기가 끊김)
   */
  setPairTargets(xs) {
    const pairOk = xs && xs.length === 2 && this.instances.filter((i) => !i.strip.solo).length === 2;
    if (!pairOk) { this._pairWins = null; return; }
    const sorted = [...xs].sort((a, b) => a - b);
    const W = CONFIG.vision.pairWindow || 0.6;
    const prev = this._pairWins || [];
    this._pairWins = sorted.map((x, k) => {
      const p = prev[k];
      if (p && Math.abs(p.cx - x) < 0.06) return p;
      const x0 = Math.max(0, Math.min(1 - W, x - W / 2));
      return { x0, x1: x0 + W, cx: x };
    });
  }

  get hasSolo() { return this.instances.some((i) => i.strip.solo); }

  /** 최근 추론 시간 중앙값 (ms, 표본 부족하면 0) */
  get inferMedian() {
    const h = this._inferHist || [];
    return h.length >= 5 ? [...h].sort((a, b) => a - b)[h.length >> 1] : 0;
  }

  /**
   * 플레이 인원에 맞춰 '한 번에 찾을 최대 인원(numPoses)'을 줄인다 (매 프레임 호출, 바뀔 때만 적용).
   * MediaPipe 는 따라가고 있는 사람 수가 numPoses 보다 적으면 매 프레임 '사람 찾기(검출기)'를 다시 돌리므로,
   * 혼자 플레이할 때 numPoses=4 이면 매번 검출기까지 돌아 느리다 → 1로 줄이면 검출기는 사람을 놓쳤을 때만 돈다.
   * @param n 플레이 중 참가 인원 (0 = 대기 화면 · 기본값 사용)
   */
  setPlayers(n) {
    if (n === this._players || !this.instances.length) return;
    this._players = n;
    const want = this.instances.map((it) => {
      const s = it.strip;
      if (s.solo) return n === 1 ? 1 : s.numPoses;            // 혼자 플레이: 1명만 따라감
      if (this.instances.length === 1) return n > 0 ? Math.min(s.numPoses, n) : s.numPoses; // 전체 1장 방식
      return n === 2 ? 1 : s.numPoses;                          // 2인 플레이: 짝 창마다 1명 (setPairTargets)
    });
    if (want.every((v, i) => v === this._numPoses[i])) return;
    this._numPoses = want;
    if (this.threaded && this.worker) this.worker.postMessage({ type: 'opts', numPoses: want });
    else {
      this._optsBusy = true;
      Promise.all(this.instances.map((it, i) => it.lm?.setOptions?.({ numPoses: want[i] })))
        .catch((e) => console.warn('[PoseEngine] numPoses 변경 실패', e)).finally(() => { this._optsBusy = false; });
    }
  }

  /**
   * 검출 방식 결정 (매 렌더 프레임 호출)
   * @param count 지금 확인된 사람 수
   * @param forced 'solo' | 'strips' | null  (플레이 중에는 참가 인원으로 고정)
   */
  updateLayout(count, forced = null) {
    if (!this.hasSolo) { this.layout = 'strips'; return; }
    if (forced) { this.layout = forced; this._layoutForced = true; return; }
    this._layoutForced = false;
    const now = performance.now();
    if (count >= 2) { this.layout = 'strips'; this._multiAt = now; }
    else if (this.layout === 'strips' && now - (this._multiAt || 0) > 1500) this.layout = 'solo';
  }

  /** 이번 카메라 프레임에 쓸 방식. 혼자 모드(대기 화면)에서도 12프레임마다 한 번은 구역 검출로 새로 들어온 작은 사람을 찾는다 */
  _frameLayout() {
    if (!this.hasSolo) return 'strips';
    this._layoutFrame++;
    if (this.layout === 'solo' && !this._layoutForced && this._layoutFrame % 12 === 0) return 'strips';
    if (this.layout === 'strips' && this._pairWins) return 'pair';
    return this.layout;
  }

  start(video, onResult) {
    this.stop();
    this.running = true;
    this.video = video;
    this._onResult = onResult;
    if (this.threaded && this.worker) this._startWorker(video, onResult);
    else this._startMain(video, onResult);
  }

  _recordStats(perfNow, inferMs, poses) {
    // 처음 3번은 GPU 셰이더 준비 등으로 아주 길 수 있어 통계에서 뺀다
    this._nInfer = (this._nInfer || 0) + 1;
    if (this._nInfer > 3) {
      this.stats.inferMs = this.stats.inferMs ? this.stats.inferMs * 0.9 + inferMs * 0.1 : inferMs;
      const h = (this._inferHist ||= []); h.push(inferMs); if (h.length > 9) h.shift();
    }
    this.stats.poses = poses;
    this.stats.frames++;
    this._fpsWin.push(perfNow);
    while (this._fpsWin.length && perfNow - this._fpsWin[0] > 1000) this._fpsWin.shift();
    this.stats.fps = this._fpsWin.length;
  }

  /** Worker 방식: 새 카메라 프레임을 떼어 Worker 로 넘기고, 처리 중이면 그 프레임은 건너뛴다 (항상 최신 프레임만 처리) */
  _startWorker(video, onResult) {
    const minInterval = 1000 / CONFIG.vision.maxInferenceFps;
    const useRVFC = 'requestVideoFrameCallback' in HTMLVideoElement.prototype;
    const w = this.worker;
    const gen = (this._gen = (this._gen || 0) + 1);
    let lastRun = 0, nextId = 1, inflight = null, firstDone = false;
    this.stats.dropped = 0;
    w.onmessage = (e) => {
      const m = e.data;
      if (m.type !== 'result' || gen !== this._gen) return;
      if (!inflight || m.id !== inflight.id) return;
      const f = inflight; inflight = null; firstDone = true;
      if (m.error) { console.error('[PoseEngine] 추론 오류 (Worker)', m.error); onResult({ poses: [], tMs: f.capT, error: m.error }); return; }
      this._recordStats(f.perfNow, m.inferMs, m.landmarks.length);
      onResult({ poses: m.landmarks, tMs: f.capT, inferMs: m.inferMs });
    };
    w.onerror = (e) => { e.preventDefault?.(); if (gen === this._gen) this._fallbackToMain('Worker 오류: ' + (e.message || '')); };

    const step = async (now, meta) => {
      if (!this.running || gen !== this._gen) return;
      schedule();
      if (video.readyState < 2 || !video.videoWidth) return;
      const perfNow = performance.now();
      // 감시: 응답이 너무 오래 없으면 (첫 프레임은 셰이더 준비로 길 수 있어 넉넉히) 메인 스레드 방식으로 전환
      if (inflight) {
        if (perfNow - inflight.perfNow > (firstDone ? 5000 : 15000)) this._fallbackToMain('Worker 응답 없음');
        else this.stats.dropped++;
        return;
      }
      if (perfNow - lastRun < minInterval * 0.9) return;
      lastRun = perfNow;
      let capT = meta && typeof meta.captureTime === 'number' && meta.captureTime > 0 ? meta.captureTime : perfNow - 35;
      if (capT > perfNow || perfNow - capT > 500) capT = perfNow - 35;
      const ts = Math.max(this._lastTs + 1, Math.round(perfNow));
      this._lastTs = ts;
      const id = nextId++;
      inflight = { id, capT, perfNow };
      try {
        const layout = this._frameLayout();
        // 전체 화면 검출(혼자·전체 1장)은 작게 줄인 영상만 넘긴다 (Worker 의 영상 변환·복사 비용 감소). 구역 검출은 Worker 가 구역별로 줄임
        const full = layout === 'solo' || this.instances.filter((i) => !i.strip.solo).length === 1;
        const H = CONFIG.vision.inferMaxH, vh = video.videoHeight;
        let frame = null;
        if (full && H && vh > H) {
          try { frame = await createImageBitmap(video, { resizeWidth: Math.round((video.videoWidth * H) / vh), resizeHeight: H, resizeQuality: 'low' }); } catch (_) { frame = null; }
        }
        if (!frame && typeof VideoFrame !== 'undefined') { try { frame = new VideoFrame(video, { timestamp: Math.round(perfNow * 1000) }); } catch (_) { frame = null; } }
        if (!frame) frame = await createImageBitmap(video);
        if (!this.running || gen !== this._gen) { frame.close(); inflight = null; return; }
        w.postMessage({ type: 'frame', id, frame, ts, layout, stripMaxH: CONFIG.vision.stripMaxH, wins: layout === 'pair' ? this._pairWins : null }, [frame]);
      } catch (e) {
        inflight = null;
        console.warn('[PoseEngine] 프레임 전달 실패', e);
      }
    };
    const schedule = () => {
      if (!this.running || gen !== this._gen) return;
      if (useRVFC) this._h = video.requestVideoFrameCallback(step);
      else this._h = requestAnimationFrame((n) => step(n, null));
    };
    schedule();
  }

  /** 실행 중 Worker 가 실패하면 메인 스레드 방식으로 다시 초기화해 이어서 실행 */
  async _fallbackToMain(reason) {
    if (!this.threaded) return;
    console.warn('[PoseEngine] ' + reason + ' → 메인 스레드 방식으로 전환');
    this.workerError = reason;
    const wasRunning = this.running, video = this.video, onResult = this._onResult;
    this.stop();
    this._killWorker();
    try {
      const o = this._initOpts || {};
      await this.init({ model: o.model || this.modelName || 'lite', delegate: o.delegate || 'GPU', strategy: o.strategy || this.strategy, onProgress: o.onProgress, _noWorker: true });
      if (wasRunning && video) this.start(video, onResult);
    } catch (e) { console.error('[PoseEngine] 메인 스레드 전환 실패', e); }
  }

  /** 메인 스레드 방식 (예전 방식 + 추론이 길면 간격을 넓혀 화면 그릴 시간을 남김) */
  _startMain(video, onResult) {
    const baseInterval = 1000 / CONFIG.vision.maxInferenceFps;
    let lastRun = 0;
    const useRVFC = 'requestVideoFrameCallback' in HTMLVideoElement.prototype;

    const step = (now, meta) => {
      if (!this.running) return;
      schedule();
      if (!this.landmarker || video.readyState < 2 || !video.videoWidth || this._optsBusy) return;
      const perfNow = performance.now();
      // 추론이 33ms 를 넘으면 (최근 중앙값 × 1.5) 간격으로 → 추론 사이에 화면을 그릴 여유가 생긴다.
      // 단, 인식이 너무 드물어지지 않게 최대 66ms (최소 초당 15회)
      const h = this._inferHist || [];
      const med = h.length >= 3 ? [...h].sort((a, b) => a - b)[h.length >> 1] : 0;
      const minInterval = med > 33 ? Math.min(66, Math.max(baseInterval, med * 1.5)) : baseInterval;
      if (perfNow - lastRun < minInterval * 0.9) return;
      lastRun = perfNow;
      // 프레임 촬영 시각: captureTime(지원 시) → 없으면 현재 시각 - 추정 지연
      let capT = meta && typeof meta.captureTime === 'number' && meta.captureTime > 0 ? meta.captureTime : perfNow - 35;
      if (capT > perfNow || perfNow - capT > 500) capT = perfNow - 35;
      const t0 = performance.now();
      let res;
      try {
        res = this.detect(video, perfNow, this._frameLayout());
      } catch (e) {
        console.error('[PoseEngine] 추론 오류', e);
        onResult({ poses: [], tMs: capT, error: e });
        return;
      }
      const inferMs = performance.now() - t0;
      this.prof?.add('pose(main)', inferMs);
      this._recordStats(perfNow, inferMs, res.landmarks.length);
      onResult({ poses: res.landmarks, tMs: capT, inferMs });
    };
    const schedule = () => {
      if (!this.running) return;
      if (useRVFC) this._h = video.requestVideoFrameCallback(step);
      else this._h = requestAnimationFrame((n) => step(n, null));
    };
    schedule();
  }

  stop() {
    this.running = false;
    this._gen = (this._gen || 0) + 1; // 진행 중인 Worker 결과는 버림
    if (this.video && this._h && 'cancelVideoFrameCallback' in this.video) {
      try { this.video.cancelVideoFrameCallback(this._h); } catch (_) {}
    }
  }
}
