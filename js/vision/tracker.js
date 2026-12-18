// 다중 인물 추적기: 프레임마다 순서가 바뀌는 MediaPipe 다중 포즈 결과를 '같은 사람 = 같은 트랙 ID' 로 묶는다.
// 위치(몸 중심 x,y)와 크기(어깨 폭)로 비용을 계산해 최적 할당(완전 탐색, 최대 4명이라 충분히 빠름)을 한다.
import { CONFIG } from '../config.js';

function describe(lm, aspect) {
  const ids = [11, 12, 23, 24];
  let sx = 0, sy = 0, n = 0, vsum = 0;
  for (const i of ids) {
    const p = lm[i];
    if (!p) continue;
    const v = typeof p.visibility === 'number' ? p.visibility : 1;
    vsum += v;
    if (v > 0.3 || i < 13) { sx += p.x; sy += p.y; n++; }
  }
  if (!n) return null;
  const ls = lm[11], rs = lm[12];
  const size = Math.hypot((ls.x - rs.x) * aspect, ls.y - rs.y) || 0.01;
  return { x: sx / n, y: sy / n, size, vis: vsum / ids.length };
}

export class MultiPersonTracker {
  constructor(opts = {}) {
    this.cfg = { ...CONFIG.tracker, ...opts };
    this.aspect = opts.aspect ?? 16 / 9;
    this.tracks = [];
    this.nextId = 1;
    this.idSwitchEvents = 0; // 검증용 통계
  }

  reset() { this.tracks = []; }

  /**
   * @param poses NormalizedLandmark[][]
   * @param tMs 촬영 시각
   * @returns 이번 프레임에 갱신된 트랙들
   */
  update(poses, tMs) {
    // 1) 기술자 계산 + 중복 검출 억제
    let dets = [];
    for (const lm of poses || []) {
      const d = describe(lm, this.aspect);
      if (d) dets.push({ ...d, lm });
    }
    dets.sort((a, b) => b.vis - a.vis);
    const kept = [];
    for (const d of dets) {
      const dup = kept.some((k) => Math.abs(k.x - d.x) < this.cfg.duplicateDist && Math.abs(k.y - d.y) < this.cfg.duplicateDist * 2 &&
        Math.abs(Math.log(k.size / d.size)) < 0.35);
      if (!dup) kept.push(d);
    }
    dets = kept;

    // 2) 오래된 트랙 제거
    this.tracks = this.tracks.filter((t) => tMs - t.lastT < this.cfg.lostTimeoutMs);

    // 3) 최적 할당 (DFS)
    const T = this.tracks;
    const cost = (tr, d) => {
      const age = Math.min(1, (tMs - tr.lastT) / 1000);
      const gate = this.cfg.gateX * (1 + age);
      const dx = Math.abs(tr.x - d.x);
      if (dx > gate) return Infinity;
      return dx + 0.5 * Math.abs(tr.y - d.y) + 0.15 * Math.abs(Math.log(tr.size / d.size));
    };
    const NEW_COST = this.cfg.gateX * 2.5;
    let best = { c: Infinity, assign: null };
    const assign = new Array(dets.length).fill(-1);
    const used = new Array(T.length).fill(false);
    const dfs = (i, acc) => {
      if (acc >= best.c) return;
      if (i === dets.length) { best = { c: acc, assign: assign.slice() }; return; }
      for (let j = 0; j < T.length; j++) {
        if (used[j]) continue;
        const c = cost(T[j], dets[i]);
        if (!Number.isFinite(c)) continue;
        used[j] = true; assign[i] = j;
        dfs(i + 1, acc + c);
        used[j] = false; assign[i] = -1;
      }
      dfs(i + 1, acc + NEW_COST);
    };
    dfs(0, 0);

    const updated = [];
    const a = best.assign || assign;
    dets.forEach((d, i) => {
      let tr;
      if (a[i] >= 0) {
        tr = T[a[i]];
        const k = 0.6;
        tr.x += (d.x - tr.x) * k; tr.y += (d.y - tr.y) * k; tr.size += (d.size - tr.size) * k;
        tr.hits++;
      } else {
        tr = { id: this.nextId++, x: d.x, y: d.y, size: d.size, hits: 1, firstT: tMs };
        this.tracks.push(tr);
      }
      tr.lastT = tMs;
      tr.lm = d.lm;
      tr.vis = d.vis;
      if (!tr.confirmed && tr.hits >= this.cfg.confirmHits) tr.confirmed = true;
      updated.push(tr);
    });
    return updated;
  }

  confirmedTracks(tMs, maxAgeMs = 400) {
    return this.tracks.filter((t) => t.confirmed && tMs - t.lastT <= maxAgeMs);
  }
}
