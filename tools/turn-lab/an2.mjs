import fs from 'fs';
import { TurnDetector } from '../zoo-rhythm/js/vision/turn.js';
const runs = JSON.parse(fs.readFileSync(process.argv[2] || 'data/exp2.json'));
const toLm = (p) => p.map(([x, y, z, v]) => ({ x, y, z, visibility: v }));
for (const strict of [true, false]) {
  const agg = {};
  const lines = [];
  for (const r of runs) {
    const det = new TurnDetector({ strict });
    const ev = [];
    for (const f of r.frames) if (det.update(f.poses[0] ? toLm(f.poses[0]) : null, f.t)) ev.push(f.t);
    const key = r.kind === 'turn' ? `turn ${r.m} ${r.dur}s ${r.fps}fps` : `${r.kind} ${r.m} ${r.anim}`;
    const good = r.kind === 'turn' ? ev.length === 1 : ev.length === 0;
    const end = r.kind === 'turn' ? 0.8 + r.dur : null;
    (agg[key] ||= []).push(good ? 'O' : 'X');
    if (r.kind === 'turn' && ev.length) lines.push(`${key} dir${r.dir}: 감지 ${ev.map((t) => (t - end >= 0 ? '+' : '') + (t - end).toFixed(2) + 's').join(',')}`);
    if (r.kind !== 'turn') lines.push(`${key}: 오감지 ${ev.length}회`);
  }
  console.log(`\n=== strict=${strict}`);
  for (const [k, v] of Object.entries(agg)) console.log(k.padEnd(36), v.join(' '));
  const t = runs.filter((r) => r.kind === 'turn');
  console.log(lines.filter((l) => !l.startsWith('turn')).join('\n'));
  console.log(lines.filter((l) => l.startsWith('turn')).slice(0, 40).join('\n'));
}
