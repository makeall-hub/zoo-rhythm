// Conductor: Web Audio 의 오디오 시계를 유일한 시간 기준으로 사용한다.
// - songTime(): 지금 스피커에서 '들리는' 곡의 위치(초)
// - perfToSong(ms): 카메라 프레임 촬영 시각(performance.now 기준)을 곡 시간으로 변환
// 렌더링 프레임률이 떨어져도 판정은 이 시간축으로만 계산되므로 어긋나지 않는다.

export class Conductor {
  constructor(ctx) {
    this.ctx = ctx;
    this.startCtx = null;     // 곡 0초가 스케줄된 AudioContext 시각
    this.delta = null;        // ctxTime - perfSec (출력 지연 포함) 스무딩 값
    this.running = false;
  }

  _sampleDelta() {
    const ctx = this.ctx;
    let d = null;
    try {
      const ts = ctx.getOutputTimestamp ? ctx.getOutputTimestamp() : null;
      if (ts && ts.contextTime > 0 && ts.performanceTime > 0) {
        d = ts.contextTime - ts.performanceTime / 1000;
      }
    } catch (_) { /* 일부 브라우저 미지원 */ }
    if (d === null) {
      const lat = (ctx.outputLatency || 0) + (ctx.baseLatency || 0);
      d = ctx.currentTime - lat - performance.now() / 1000;
    }
    // 지터 제거: 큰 변화(일시정지/복귀)는 즉시 반영, 작은 흔들림은 평활화
    if (this.delta === null || Math.abs(d - this.delta) > 0.05) this.delta = d;
    else this.delta += (d - this.delta) * 0.05;
    return this.delta;
  }

  /** 매 렌더 프레임에서 호출해 시계 매핑을 갱신 */
  tick() { this._sampleDelta(); }

  /** 곡을 leadIn 초 뒤에 시작하도록 예약. 반환값: 곡 0초의 ctx 시각 */
  schedule(leadIn = 0.5) {
    this.startCtx = this.ctx.currentTime + leadIn;
    this.running = true;
    this._sampleDelta();
    return this.startCtx;
  }

  stop() { this.running = false; }

  /** 현재 들리는 곡 시간(초) */
  songTime() {
    if (this.startCtx === null) return -Infinity;
    const d = this.delta ?? this._sampleDelta();
    return performance.now() / 1000 + d - this.startCtx;
  }

  /** performance.now() 기준 ms → 곡 시간(초) */
  perfToSong(perfMs) {
    if (this.startCtx === null) return -Infinity;
    const d = this.delta ?? this._sampleDelta();
    return perfMs / 1000 + d - this.startCtx;
  }
}
