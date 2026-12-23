// 웹캠 연결 (영상은 화면 표시와 실시간 인식에만 사용; 녹화·저장·전송하지 않는다)
import { CONFIG } from '../config.js';

export class Camera {
  constructor() {
    this.video = document.createElement('video');
    this.video.playsInline = true;
    this.video.muted = true;
    this.video.autoplay = true;
    this.stream = null;
    this.status = 'off'; // off | starting | on | error | ended
    this.error = '';
    this.onStatus = null;
  }

  _set(status, error = '') {
    this.status = status; this.error = error;
    if (this.onStatus) this.onStatus(status, error);
  }

  /** @param opts { width, height, fps } 요청 해상도·초당 프레임 (기본: config.js) */
  async start(deviceId, opts = {}) {
    this.stop();
    this._set('starting');
    if (!navigator.mediaDevices?.getUserMedia) {
      this._set('error', '이 브라우저는 카메라를 지원하지 않거나, 보안 연결(https 또는 localhost)이 아닙니다.');
      return false;
    }
    try {
      const video = {
        width: { ideal: opts.width || CONFIG.vision.videoWidth }, height: { ideal: opts.height || CONFIG.vision.videoHeight },
        frameRate: { ideal: opts.fps || 30, max: Math.max(30, opts.fps || 30) },
      };
      if (deviceId) video.deviceId = { exact: deviceId };
      this.stream = await navigator.mediaDevices.getUserMedia({ video, audio: false });
      this.video.srcObject = this.stream;
      await this.video.play().catch(() => {});
      await new Promise((res) => {
        if (this.video.readyState >= 2 && this.video.videoWidth) return res();
        this.video.onloadeddata = () => res();
        setTimeout(res, 3000);
      });
      const track = this.stream.getVideoTracks()[0];
      track.addEventListener('ended', () => this._set('ended', '카메라 연결이 끊어졌습니다. 케이블을 확인한 뒤 [카메라 재연결]을 눌러 주세요.'));
      this._set('on');
      return true;
    } catch (e) {
      const map = {
        NotAllowedError: '카메라 권한이 거부되었습니다. 주소창의 카메라 아이콘에서 권한을 허용해 주세요.',
        NotFoundError: '연결된 카메라를 찾을 수 없습니다. 웹캠 연결을 확인해 주세요.',
        NotReadableError: '카메라를 다른 프로그램(줌, 카메라 앱 등)이 사용 중입니다. 해당 프로그램을 종료해 주세요.',
        OverconstrainedError: '카메라가 요청한 해상도를 지원하지 않습니다.',
        SecurityError: '보안 정책 때문에 카메라를 열 수 없습니다. localhost 또는 https 로 실행해 주세요.',
      };
      this._set('error', map[e.name] || `카메라 오류: ${e.message || e.name}`);
      return false;
    }
  }

  /** 카메라가 실제로 보내는 해상도·초당 프레임 (요청과 다를 수 있음) */
  get actual() {
    const t = this.stream?.getVideoTracks()[0];
    const s = t?.getSettings?.() || {};
    return { width: s.width || this.video.videoWidth || 0, height: s.height || this.video.videoHeight || 0, fps: s.frameRate || 0, label: t?.label || '' };
  }

  get aspect() { return (this.video.videoWidth || 16) / (this.video.videoHeight || 9); }

  stop() {
    if (this.stream) this.stream.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
    this._set('off');
  }

  static async listDevices() {
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      return all.filter((d) => d.kind === 'videoinput');
    } catch (_) { return []; }
  }
}
