// 성능 측정 도구 (0단계)
// - 프레임 간격(실제 화면 갱신 주기)과 구간별 CPU 시간(무대·화면·오버레이·메인 스레드 인식)을 최근 2초 창으로 집계
// - 디버그 화면(` 키)에 요약 표시, 주소에 ?perf=1 을 붙이면 1초마다 기록을 쌓고 P 키로 JSON 저장
// - 캔버스 명령은 GPU 에서 나중에 실행되므로 구간 시간은 'CPU 명령 기록 시간'이다. 실제 체감은 프레임 간격(fps, 1% low)으로 본다.

const WINDOW_MS = 2000;

export class PerfMonitor {
  constructor() {
    this.frames = [];        // [{ t, dt }]  dt = 직전 프레임과의 간격(ms)
    this.sec = {};           // 이번 프레임 구간 누적 { name: ms }
    this.hist = {};          // 구간별 최근 값 [{t, ms}]
    this.longFrames = 0;     // 시작 후 33ms 초과 프레임 수 (누적)
    this.longFrames50 = 0;   // 50ms 초과 (누적)
    this.record = /[?&]perf=1/.test(location.search);
    this.log = [];
    this._lastLog = 0;
    this._t = 0;
  }

  /** 프레임 시작 (rAF 시각) */
  frame(now) {
    if (this._t) {
      const dt = now - this._t;
      this.frames.push({ t: now, dt });
      if (dt > 33.4) this.longFrames++;
      if (dt > 50) this.longFrames50++;
    }
    this._t = now;
    while (this.frames.length && now - this.frames[0].t > WINDOW_MS) this.frames.shift();
    for (const k in this.hist) { const h = this.hist[k]; while (h.length && now - h[0].t > WINDOW_MS) h.shift(); }
    // 직전 프레임 구간값 확정
    for (const k in this.sec) (this.hist[k] ||= []).push({ t: now, ms: this.sec[k] });
    this.sec = {};
  }

  /** 구간 시간 더하기 (ms) */
  add(name, ms) { this.sec[name] = (this.sec[name] || 0) + ms; }

  /** 함수 실행 시간 측정 */
  time(name, fn) { const t0 = performance.now(); try { return fn(); } finally { this.add(name, performance.now() - t0); } }

  /** 최근 2초 요약. 정렬이 들어가므로 0.25초마다만 다시 계산 (매 프레임 호출돼도 가볍게) */
  summary() {
    const now = performance.now();
    if (this._sum !== undefined && now - this._sumAt < 250) return this._sum;
    this._sumAt = now;
    return (this._sum = this._summary());
  }

  _summary() {
    const f = this.frames;
    if (f.length < 5) return null;
    const dts = f.map((x) => x.dt).sort((a, b) => a - b);
    const avg = dts.reduce((a, b) => a + b, 0) / dts.length;
    const p99 = dts[Math.min(dts.length - 1, Math.floor(dts.length * 0.99))];
    const p95 = dts[Math.min(dts.length - 1, Math.floor(dts.length * 0.95))];
    const secs = {};
    for (const k in this.hist) {
      const h = this.hist[k];
      if (!h.length) continue;
      const v = h.map((x) => x.ms).sort((a, b) => a - b);
      secs[k] = { avg: v.reduce((a, b) => a + b, 0) / v.length, max: v[v.length - 1] };
    }
    return { fps: 1000 / avg, low1: 1000 / p99, frameAvg: avg, frameP95: p95, frameP99: p99, long33: dts.filter((d) => d > 33.4).length, secs };
  }

  /** ?perf=1 기록 (1초마다) */
  tick(now, extra) {
    if (!this.record || now - this._lastLog < 1000) return;
    this._lastLog = now;
    const s = this.summary();
    if (s) this.log.push({ t: Math.round(now), ...s, ...extra });
    if (this.log.length > 3600) this.log.shift();
  }

  /** 디버그 화면용 한 줄 */
  line() {
    const s = this.summary();
    if (!s) return 'perf: 측정 중…';
    const sec = Object.entries(s.secs).map(([k, v]) => `${k} ${v.avg.toFixed(1)}/${v.max.toFixed(0)}`).join(' · ');
    return `perf ${s.fps.toFixed(0)}fps 1%low ${s.low1.toFixed(0)} | p95 ${s.frameP95.toFixed(1)}ms | 33ms초과 ${s.long33}(누적 ${this.longFrames}) | ${sec}`;
  }

  download(meta = {}) {
    const data = { meta: { ua: navigator.userAgent, at: new Date().toISOString(), ...meta }, log: this.log, last: this.summary() };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    a.download = `zoo-rhythm-perf-${Date.now()}.json`;
    a.click();
  }
}
