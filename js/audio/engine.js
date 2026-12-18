// 오디오 엔진: AudioContext 하나를 게임 전체에서 공유 (음악·효과음·리듬 시계)
export class AudioEngine {
  constructor() {
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC({ latencyHint: 'interactive' });
    const ctx = this.ctx;
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -14; this.comp.knee.value = 8; this.comp.ratio.value = 4;
    this.comp.attack.value = 0.003; this.comp.release.value = 0.2;
    this.master = ctx.createGain(); this.master.gain.value = 0.9;
    this.music = ctx.createGain(); this.music.gain.value = 0.8;
    this.sfx = ctx.createGain(); this.sfx.gain.value = 0.7;
    this.music.connect(this.comp); this.sfx.connect(this.comp);
    this.comp.connect(this.master); this.master.connect(ctx.destination);
    // 공용 노이즈 버퍼
    const len = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    let seed = 1234567;
    for (let i = 0; i < len; i++) { seed = (seed * 16807) % 2147483647; d[i] = (seed / 2147483647) * 2 - 1; }
  }

  async resume() { if (this.ctx.state !== 'running') { try { await this.ctx.resume(); } catch (_) {} } return this.ctx.state === 'running'; }

  setVolumes(music, sfx) {
    const t = this.ctx.currentTime;
    this.music.gain.setTargetAtTime(music, t, 0.02);
    this.sfx.gain.setTargetAtTime(sfx, t, 0.02);
  }
}
