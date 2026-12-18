// 4인 실험 분석: 게임의 InputHub(추적·자리 배정·동작 인식) + 턴 감지기
import fs from 'fs';
import { InputHub } from '../zoo-rhythm/js/vision/inputHub.js';
import { TurnDetector } from '../zoo-rhythm/js/vision/turn.js';
const data = JSON.parse(fs.readFileSync('data/exp3.json'));
const toLm = (p) => p.map(([x, y, z, v]) => ({ x, y, z, visibility: v }));
const who = { one: [1], 'one-b': [2], all: [0, 1, 2, 3], none: [] };
for (const [name, frames] of Object.entries(data)) {
  const hub = new InputHub({ aspect: 16 / 9 });
  const det = [0, 1, 2, 3].map(() => new TurnDetector({ strict: false }));
  const turns = [[], [], [], []], ids = [new Set(), new Set(), new Set(), new Set()], evs = [[], [], [], []];
  hub.on((slot, ev) => { if (ev.type === 'on') evs[slot].push([+(curT).toFixed(2), ev.action]); });
  let locked = false, curT = 0;
  for (const f of frames) {
    curT = f.t; const tMs = 10000 + f.t * 1000;
    hub.onPose({ poses: f.poses.map(toLm), tMs });
    if (!locked && f.t >= 1.0) { hub.lock([0, 1, 2, 3]); locked = true; }
    if (!locked) continue;
    for (let i = 0; i < 4; i++) {
      const s = hub.slots[i]; if (s.trackId === null) continue;
      ids[i].add(s.trackId);
      const tr = hub.tracker.tracks.find((t) => t.id === s.trackId);
      const fresh = tr && tMs - tr.lastT < 100;
      if (det[i].update(fresh ? tr.lm : null, f.t)) turns[i].push(f.t.toFixed(2));
    }
  }
  // 화면(거울) 기준 P1 = 원본 영상 오른쪽 사람 → 사람 번호 = 3 - 슬롯
  console.log(`\n[${name}] 돌린 사람(원본 왼쪽부터): ${who[name].join(',') || '없음'} (턴 2.0~3.0초)`);
  for (let i = 0; i < 4; i++) {
    const person = 3 - i;
    const during = evs[i].filter(([t]) => t >= 1.9 && t <= 3.2).map(([t, a]) => a);
    console.log(`  P${i + 1}(사람${person}): 추적ID ${[...ids[i]].join(',')} · 턴 감지 ${turns[i].join(',') || '-'} · 턴 중 오입력 ${during.length ? during.join(',') : '없음'}`);
  }
}
