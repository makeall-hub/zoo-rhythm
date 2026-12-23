// InputHub: 신체 인식 계층과 게임 로직 사이의 유일한 연결점.
// 포즈 결과 → 추적(트랙 ID) → 플레이어 슬롯(P1~P4) → 슬롯별 GestureRecognizer → 타임스탬프가 붙은 입력 이벤트
// 게임은 이 이벤트만 구독하므로 실제 카메라 / 가상 플레이어 / 디버그 키보드를 같은 방식으로 다룬다.
import { CONFIG } from '../config.js';
import { MultiPersonTracker } from './tracker.js';
import { TurnDetector } from './turn.js';
import { GestureRecognizer } from './gestures.js';
import { LandmarkFilterBank } from './filters.js';

const MAXP = CONFIG.vision.maxPlayers;

function makeSlot(i) {
  return { i, trackId: null, status: 'empty', lm: null, quality: null, active: [], lastSeenT: -1e9, anchorX: null, bound: false, lostSince: null };
}

// 카메라 좌우 반전 (설정 '카메라 좌우 반전')
// 전자칠판 카메라 중에는 영상을 이미 거울처럼 뒤집어 보내는 것이 있다. 그러면 인식기의 '왼팔'이 실제로는 오른팔이 되고
// 플레이어 순서도 반대가 된다. 좌표를 좌우로 뒤집고 왼쪽/오른쪽 관절 번호를 맞바꾸면 뒤집지 않은 영상의 결과와 같아진다.
const LR_PAIRS = [[1, 4], [2, 5], [3, 6], [7, 8], [9, 10], [11, 12], [13, 14], [15, 16], [17, 18], [19, 20], [21, 22], [23, 24], [25, 26], [27, 28], [29, 30], [31, 32]];
const LR_SWAP = Array.from({ length: 33 }, (_, i) => i);
for (const [a, b] of LR_PAIRS) { LR_SWAP[a] = b; LR_SWAP[b] = a; }
export function flipPose(lm) {
  return lm.map((_, i) => { const p = lm[LR_SWAP[i]]; return p ? { ...p, x: 1 - p.x } : p; });
}

export class InputHub {
  constructor({ aspect = 16 / 9, sensitivity = 1 } = {}) {
    this.aspect = aspect;
    this.sensitivity = sensitivity;
    this.tracker = new MultiPersonTracker({ aspect });
    this.trackState = new Map(); // trackId -> { rec, filt }
    this.mode = 'lobby';         // lobby | locked | bots
    this.slots = Array.from({ length: MAXP }, (_, i) => makeSlot(i));
    this.numLocked = 0;
    this.listeners = new Set();
    this.bots = null;
    this.botRecs = [];
    this.lastPoseT = 0;
    this.realPresence = 0;       // 실제 카메라에 확정된 사람 수 (데모 중에도 계산)
    this.keyState = new Map();
  }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  _emit(slot, ev) { for (const fn of this.listeners) fn(slot, ev); }

  setAspect(a) { this.aspect = a; this.tracker.aspect = a; for (const s of this.trackState.values()) s.rec.aspect = a; }
  setSensitivity(k) {
    this.sensitivity = k;
    for (const s of this.trackState.values()) s.rec.setSensitivity(k);
    for (const r of this.botRecs) r.setSensitivity(1);
  }

  _stateFor(trackId) {
    let st = this.trackState.get(trackId);
    if (!st) {
      st = { rec: new GestureRecognizer({ aspect: this.aspect, sensitivity: this.sensitivity }), filt: new LandmarkFilterBank(CONFIG.gesture.filter), lm: null, turn: new TurnDetector(), turnOffAt: 0, turnAt: 0 };
      this.trackState.set(trackId, st);
    }
    return st;
  }

  // ---------------- 실제 카메라 입력 ----------------
  onPose({ poses, tMs }) {
    this.lastPoseT = tMs;
    if (this.flip) poses = poses.map(flipPose); // 카메라 반전: 이미 거울처럼 뒤집혀 들어오는 카메라용
    const updated = this.tracker.update(poses, tMs);
    const seen = new Set();
    for (const tr of updated) {
      const st = this._stateFor(tr.id);
      st.lm = st.filt.filter(tr.lm, tMs / 1000);
      const evs = st.rec.update(st.lm, tMs);
      this._turn(st, tr.lm, tMs, evs); // 턴은 스무딩 전 원본 랜드마크로 (짧은 옆모습 순간을 놓치지 않게)
      seen.add(tr.id);
      st.pendingEvents = evs;
    }
    // 이번 프레임에 못 찾은 트랙: 가려짐 처리 진행
    for (const tr of this.tracker.tracks) {
      if (seen.has(tr.id)) continue;
      const st = this._stateFor(tr.id);
      st.pendingEvents = st.rec.update(null, tMs);
      this._turn(st, null, tMs, st.pendingEvents);
    }
    // 삭제된 트랙 정리
    const alive = new Set(this.tracker.tracks.map((t) => t.id));
    for (const id of [...this.trackState.keys()]) if (!alive.has(id)) this.trackState.delete(id);

    this.realPresence = this.tracker.confirmedTracks(tMs).length;
    if (this.mode === 'bots') return;
    if (this.mode === 'lobby') this._updateLobby(tMs);
    else this._updateLocked(tMs);

    // 슬롯에 묶인 트랙의 이벤트만 게임으로 전달
    for (const s of this.slots) {
      if (s.trackId === null) continue;
      const st = this.trackState.get(s.trackId);
      if (!st || !st.pendingEvents) continue;
      for (const ev of st.pendingEvents) this._emit(s.i, ev);
      st.pendingEvents = null;
    }
  }

  /** 턴 감지: 완료되면 'TURN on' 을 보내고 0.3초 뒤 'off' */
  _turn(st, lm, tMs, evs) {
    if (st.turnOffAt && tMs >= st.turnOffAt) { evs.push({ action: 'TURN', type: 'off', t: tMs }); st.turnOffAt = 0; }
    if (st.turn.update(lm, tMs / 1000, this.aspect)) { evs.push({ action: 'TURN', type: 'on', t: tMs }); st.turnOffAt = tMs + 300; st.turnAt = performance.now(); }
  }

  _fillSlotFromTrack(s, tr, tMs) {
    const st = this.trackState.get(tr.id);
    s.trackId = tr.id;
    s.lm = st?.lm || null;
    s.quality = st?.rec.quality || null;
    s.active = st ? [...st.rec.activeActions(), ...(st.turnOffAt ? ['TURN'] : [])] : [];
    s.turnAt = st?.turnAt || 0;
    s.turnRatio = st?.turn.ratio;
    s.features = st?.rec.features;
    s.rec = st?.rec;
    const fresh = tMs - tr.lastT < 250;
    if (fresh) s.lastSeenT = tr.lastT;
    s.screenX = 1 - tr.x;
    s.size = tr.size;
    if (!fresh) s.status = 'lost';
    else if (!s.quality?.body) s.status = 'partial';
    else if (!s.quality.legs || !s.quality.arms) s.status = 'partial';
    else s.status = 'ok';
  }

  _updateLobby(tMs) {
    // 가장 가까운(큰) 최대 3명(CONFIG.vision.maxPlayers)을 고르고, 화면 왼쪽부터 P1~P3 (미러 화면 기준)
    let tracks = this.tracker.confirmedTracks(tMs, 400);
    tracks.sort((a, b) => b.size - a.size);
    const participants = tracks.slice(0, MAXP);
    participants.sort((a, b) => (1 - a.x) - (1 - b.x));
    this.audienceCount = Math.max(0, tracks.length - MAXP);
    for (let i = 0; i < MAXP; i++) {
      const s = this.slots[i];
      const tr = participants[i];
      if (tr) this._fillSlotFromTrack(s, tr, tMs);
      else Object.assign(s, makeSlot(i));
    }
  }

  /** 현재 로비 슬롯 중 지정된 슬롯들을 참가자로 확정 (P 번호는 왼쪽부터 다시 0..N-1) */
  lock(slotIndices) {
    const chosen = slotIndices.map((i) => this.slots[i]).filter((s) => s.trackId !== null)
      .sort((a, b) => a.screenX - b.screenX);
    const newSlots = Array.from({ length: MAXP }, (_, i) => makeSlot(i));
    chosen.forEach((s, k) => {
      Object.assign(newSlots[k], s, { i: k, bound: true, anchorX: s.screenX, lostSince: null });
    });
    this.slots = newSlots;
    this.numLocked = chosen.length;
    this.mode = 'locked';
    return this.numLocked;
  }

  unlock() {
    this.mode = 'lobby';
    this.numLocked = 0;
    this.bots = null;
    this.slots = Array.from({ length: MAXP }, (_, i) => makeSlot(i));
  }

  _updateLocked(tMs) {
    const live = this.tracker.confirmedTracks(tMs, 1200);
    const byId = new Map(live.map((t) => [t.id, t]));
    const boundIds = new Set(this.slots.filter((s) => s.bound).map((s) => s.trackId));
    for (let i = 0; i < this.numLocked; i++) {
      const s = this.slots[i];
      let tr = byId.get(s.trackId);
      if (!tr || tMs - tr.lastT > 300) {
        // 끊김: 같은 자리(앵커 근처)에 새로 잡힌 트랙이 있으면 다시 연결 (ID 유지)
        const cands = live.filter((t) => !boundIds.has(t.id) && tMs - t.lastT < 250 && Math.abs((1 - t.x) - s.anchorX) < CONFIG.tracker.slotRebindDist);
        cands.sort((a, b) => Math.abs((1 - a.x) - s.anchorX) - Math.abs((1 - b.x) - s.anchorX));
        if (cands[0]) {
          boundIds.delete(s.trackId);
          tr = cands[0];
          boundIds.add(tr.id);
          s.trackId = tr.id;
        }
      }
      if (tr) {
        this._fillSlotFromTrack(s, tr, tMs);
        if (s.status !== 'lost') { s.anchorX += (s.screenX - s.anchorX) * 0.05; s.lostSince = null; }
      } else s.status = 'lost';
      if (s.status === 'lost') {
        if (s.lostSince === null) s.lostSince = tMs;
        s.active = [];
      }
    }
  }

  /** 실제 카메라에 잡힌 사람 중 누군가 양손을 들고 있는지 (데모 중 참가 감지용) */
  anyRealBothHandsUp() {
    for (const tr of this.tracker.confirmedTracks(this.lastPoseT, 300)) {
      const a = this.trackState.get(tr.id)?.rec.activeActions() || [];
      if (a.includes('L-UP') && a.includes('R-UP')) return true;
    }
    return false;
  }

  /** 슬롯이 '보류' 상태인지 (오래 끊겨서 노트를 감점 없이 넘겨야 하는지) */
  isSlotAway(i, tMs) {
    const s = this.slots[i];
    if (this.mode === 'bots') return false;
    return s.status === 'lost' && s.lostSince !== null && tMs - s.lostSince > CONFIG.tracker.slotLostGraceMs;
  }

  // ---------------- 가상 플레이어(데모) ----------------
  setBots(bots) {
    this.bots = bots;
    this.mode = 'bots';
    this.numLocked = bots.length;
    this.botRecs = bots.map(() => new GestureRecognizer({ aspect: bots[0]?.aspect || this.aspect, sensitivity: 1 }));
    this.botTurn = bots.map(() => ({ turn: new TurnDetector(), turnOffAt: 0, turnAt: 0 }));
    this.slots = Array.from({ length: MAXP }, (_, i) => makeSlot(i));
  }

  tickBots(perfMs, songT, beatPhase) {
    if (this.mode !== 'bots' || !this.bots) return;
    this.bots.forEach((b, i) => {
      const lm = b.landmarks(songT, beatPhase);
      const rec = this.botRecs[i];
      const evs = rec.update(lm, perfMs);
      const bt = this.botTurn[i];
      this._turn(bt, lm, perfMs, evs);
      const s = this.slots[i];
      Object.assign(s, { trackId: -1 - i, bound: true, lm, quality: rec.quality, active: [...rec.activeActions(), ...(bt.turnOffAt ? ['TURN'] : [])], status: 'ok', lastSeenT: perfMs, screenX: 1 - b.cx, rec, turnAt: bt.turnAt });
      for (const ev of evs) this._emit(i, ev);
    });
  }

  // ---------------- 개발용 키보드 (설정에서 켰을 때만) ----------------
  debugKey(code, down, perfMs) {
    const map = {
      KeyQ: [0, 'L-UP'], KeyW: [0, 'R-UP'], KeyA: [0, 'L-OUT'], KeyS: [0, 'R-OUT'], KeyZ: [0, 'L-KNEE'], KeyX: [0, 'R-KNEE'],
      KeyU: [1, 'L-UP'], KeyI: [1, 'R-UP'], KeyJ: [1, 'L-OUT'], KeyK: [1, 'R-OUT'], KeyM: [1, 'L-KNEE'], Comma: [1, 'R-KNEE'],
    };
    const m = map[code];
    if (!m) return false;
    const key = code;
    if (down === !!this.keyState.get(key)) return true;
    this.keyState.set(key, down);
    const [slot, action] = m;
    const s = this.slots[slot];
    const set = new Set(s.active);
    if (down) set.add(action); else set.delete(action);
    s.active = [...set];
    this._emit(slot, { action, type: down ? 'on' : 'off', t: perfMs });
    return true;
  }
}
