// 템포 맵: 마디(bar) 단위로 BPM 이 바뀌는 곡을 박(beat) <-> 초(second)로 정확히 변환한다.
// segments: [{ bar: 0, bpm: 100 }, { bar: 18, bpm: 112 }, ...]  (박자 beatsPerBar 공통)

export class TempoMap {
  constructor(segments, beatsPerBar = 4, offsetSec = 0) {
    if (!segments || !segments.length) throw new Error('TempoMap: segments 필요');
    this.beatsPerBar = beatsPerBar;
    this.offset = offsetSec; // 음악 파일 사용 시 첫 박의 위치(초)
    const segs = [...segments].sort((a, b) => a.bar - b.bar);
    let t = 0;
    this.segs = segs.map((s, i) => {
      const beat = s.bar * beatsPerBar;
      if (i > 0) {
        const p = segs[i - 1];
        t += (beat - p.bar * beatsPerBar) * 60 / p.bpm;
      }
      return { bar: s.bar, beat, bpm: s.bpm, time: t, spb: 60 / s.bpm };
    });
  }

  segAtBeat(b) {
    let s = this.segs[0];
    for (const x of this.segs) { if (x.beat <= b) s = x; else break; }
    return s;
  }

  segAtTime(t) {
    let s = this.segs[0];
    for (const x of this.segs) { if (x.time <= t - this.offset) s = x; else break; }
    return s;
  }

  beatToTime(b) {
    const s = this.segAtBeat(b);
    return this.offset + s.time + (b - s.beat) * s.spb;
  }

  timeToBeat(t) {
    const s = this.segAtTime(t);
    return s.beat + (t - this.offset - s.time) / s.spb;
  }

  barToTime(bar) { return this.beatToTime(bar * this.beatsPerBar); }
  bpmAtTime(t) { return this.segAtTime(t).bpm; }
}
