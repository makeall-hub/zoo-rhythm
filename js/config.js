// ZOO RHYTHM — 전역 설정값 (튜닝 포인트는 모두 여기 모아 둔다)
// 운영 중 바뀌는 값(음량, 민감도, 난이도, 지연 보정 등)은 settings.js 에서 localStorage 로 저장된다.

export const ACTIONS = ['L-UP', 'R-UP', 'L-OUT', 'R-OUT', 'L-KNEE', 'R-KNEE'];

export const CONFIG = {
  ui: {
    title: 'Zootopia Festival',
    subtitle: '',               // 타이틀 로고 아래 문구 (비우면 표시 안 함). 예전: '100주년 겨울 축제 · 몸으로 즐기는 협동 리듬게임'
    startHoldSec: 1.5,   // 타이틀에서 양손 들고 유지 → 시작
    readyHoldSec: 1.0,   // 준비 화면에서 양손 들고 유지 → 준비 완료
    readyWaitSec: 10,    // 첫 준비 완료 후, 다른 사람을 기다리는 최대 시간
    resultAutoSec: 25,   // 결과 화면 → 자동으로 처음 화면
  },
  vision: {
    maxPlayers: 2,                // 한 번에 참여할 수 있는 최대 인원
    numPoses: 4,                 // MediaPipe PoseLandmarker 다중 인물 수
    model: 'lite',               // 'lite' | 'full'  (설정에서 변경)
    localModelPath: 'models/pose_landmarker_{m}.task',   // 프로젝트 루트 기준
    remoteModelPath: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_{m}/float16/latest/pose_landmarker_{m}.task',
    localLibPath: 'vendor/mediapipe/vision_bundle.mjs',
    localWasmPath: 'vendor/mediapipe/wasm',
    localWorkerLibPath: 'vendor/mediapipe/vision_bundle.js', // Worker 용 IIFE 번들 (@mediapipe/tasks-vision 1.2.3 공식 배포본)
    soloLayout: true,            // 혼자(1명)일 때 화면을 나누지 않고 전체 화면을 한 번에 검출 (2구역 경계에 서서 몸이 잘리는 문제 방지)
    soloModel: null,             // 혼자용 검출 모델 (null = 설정의 '인식 모델'과 같게 · 기본 Lite. 예전 Full 고정은 추론이 ~1.4배 느렸음)
    inferMaxH: 360,              // 전체 화면 검출(혼자·전체 1장) 때 인식에 넣는 영상 높이 상한 (640×360). 모델 입력이 256px 이라 가까이 선 사람은 차이 거의 없음
    pairWindow: 0.6,             // 2인 플레이 '짝 창' 가로 폭 (화면 폭 비율, 플레이어 자리를 가운데에 둠)
    stripMaxH: 540,              // 구역 검출 때 구역 영상 높이 상한 (예전 720)
    useWorker: true,             // 자세 인식을 별도 스레드(Worker)에서 실행 (실패 시 자동으로 메인 스레드). 주소에 ?worker=0 이면 끔
    remoteLibPath: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/vision_bundle.mjs',
    remoteWasmPath: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm',
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
    videoWidth: 1280,
    videoHeight: 720,
    maxInferenceFps: 30,
    visibilityMin: 0.5,          // 관절 가시성 최소값
  },

  tracker: {
    gateX: 0.22,                 // 프레임 간 같은 사람으로 볼 최대 x 이동(정규화 폭)
    confirmHits: 3,              // 새 트랙 확정까지 필요한 연속 검출 수
    lostTimeoutMs: 1500,         // 트랙 삭제까지 유예
    duplicateDist: 0.045,        // 중복 검출(같은 사람 2번) 억제 거리
    slotRebindDist: 0.2,         // 게임 중 끊긴 슬롯을 같은 위치의 새 트랙에 다시 연결할 거리
    slotLostGraceMs: 900,        // 이 시간 이상 끊기면 해당 플레이어 노트는 '보류'(감점 없음)
  },

  gesture: {
    // 모든 거리값은 몸통 길이(어깨 중심~엉덩이 중심) 대비 비율. 각도는 도(degree).
    up:   { onRise: 0.22, offRise: 0.08, onElev: 55, offElev: 40, highRise: 0.28, highElev: 40 }, // high*: 손이 머리 높이인 만세 자세 (gestures.js)
    out:  { onReach: 0.62, offReach: 0.45, onElevMax: 32, onElevMin: -28, offElevMax: 50, offElevMin: -45, onElbow: 140, offElbow: 115 },
    knee: { onRatio: 0.70, offRatio: 0.82, diffOn: 0.16, ankleDiffOn: 0.10 }, // 양 무릎 동시 입력 없음 (gestures.js)
    confirmFrames: 2,            // 활성화 확정 프레임 수 (온셋 시각은 첫 프레임 시각을 사용)
    releaseFrames: 2,            // 해제 확정 프레임 수
    occlusionHoldMs: 350,        // 관절이 가려졌을 때 상태 유지 시간
    filter: { minCutoff: 2.2, beta: 0.35, dCutoff: 1.0 },
  },

  judge: {
    // 초기 설계값 (ms). 난이도별 배율은 difficulty 에서 적용
    perfect: 120, great: 240, good: 420, // 성공 인정 범위 (2026-12-23 약 20% 넓힘, 예전 100·200·350)
    turnWindowScale: 1.8,        // 턴은 0.8~1.2초 걸리는 큰 동작이라 판정 창을 넓게 (완료 순간 기준)
    lateProcessingMarginMs: 180, // 카메라 처리 지연을 고려해 MISS 확정을 늦추는 여유
  },

  score: {
    points: { PERFECT: 100, GREAT: 80, GOOD: 50, MISS: 0 },
    missionBonusPerPlayer: 60,   // 전체 동시/역할 분담 미션 전원 성공 시 1인당 보너스
    combo30Bonus: 1000,
    holdBonus: 100,              // 롱노트 끝까지 유지 성공 보너스 (1인당)
    holdBreaksCombo: true,       // 롱노트를 중간에 놓치면 콤보도 끊김 (MISS 와 같은 규칙: 그 노트에서 절반 이상이 놓치면 팀 콤보 0)
    holdGraceSec: 0.35,          // 유지 중 인식이 잠깐 끊겨도 봐주는 시간
    comboSuccessRatio: 0.5,      // 한 이벤트에서 이 비율 이상 성공해야 팀 콤보 유지
  },

  // 축제 게이지: 성공하면 100 쪽으로, MISS 면 0 쪽으로 일정 비율 이동 (최근 공연의 '열기'를 표현)
  // 정상 상태 게이지 ≈ 성공률 p 일 때 p / (p + missWeight·(1-p)) → (보너스 제외) 성공률 ≈ 게이지
  gauge: {
    start: 30,
    rate: 0.035,                 // 이벤트 1개(전원 기준)당 이동 비율
    weight: { PERFECT: 1.0, GREAT: 0.85, GOOD: 0.6 },
    missWeight: 1.0,
    missionWeight: 0.6,          // 협동 미션 전원 성공 시 추가 상승
    combo10Weight: 1.5,          // 10콤보마다 보너스 상승
  },

  // 클리어 기준: 곡이 끝났을 때 축제 게이지(%)가 이 값 이상이면 CLEAR, 미만이면 FAILED
  clear: { easy: 40, normal: 50, hard: 60 },

  grades: [
    { min: 90, id: 'legend', name: '전설적인 축제', en: 'LEGENDARY' },
    { min: 75, id: 'great', name: '성공적인 축제', en: 'SUCCESS' },
    { min: 50, id: 'fun', name: '즐거운 축제', en: 'FUN' },
    { min: 0, id: 'sad', name: '아쉬운 축제', en: 'NICE TRY' },
  ],

  // 협동 방식 기본 비율 (설정에서 조정 가능)
  coopRatio: { solo: 0.4, unison: 0.3, role: 0.3 },

  difficulty: {
    // actions: 이 난이도에 나오는 동작 / approach: 노트가 먼 곳에서 판정선까지 오는 시간(초, 클수록 천천히)
    // turns: 구간(GROOVE·CHALLENGE·FINALE)마다 턴 노트 수 (보통 1 · 어려움 2)
    // holds: 롱노트(팔 자세 유지) — perSection: 구간마다 개수(OPENING 은 1개), dur: 유지 시간(초)
    easy:   { windowScale: 1.25, maxCombo: 2, minGap: 0.95, approach: 3.0, repeatGap: 1.0, actions: ['L-UP', 'R-UP', 'L-KNEE', 'R-KNEE'], holds: { perSection: 1, dur: 1.5 } },
    normal: { windowScale: 1.0,  maxCombo: 3, minGap: 0.5,  approach: 2.5, repeatGap: 0.8, actions: ['L-UP', 'R-UP', 'L-OUT', 'R-OUT', 'L-KNEE', 'R-KNEE'], turns: 1, holds: { perSection: 2, dur: 2.0 } },
    hard:   { windowScale: 0.85, maxCombo: 3, minGap: 0.4,  approach: 2.0, repeatGap: 0.7, actions: ['L-UP', 'R-UP', 'L-OUT', 'R-OUT', 'L-KNEE', 'R-KNEE'], turns: 2, holds: { perSection: 2, dur: 2.5 },
      // 어려움: 여러 동작을 한꺼번에 하는 조합 노트를 많이 (구간별 동작 어휘·최대 동시 동작 수를 덮어씀)
      vocab: {
        opening: { maxCombo: 2, solo: [['arms2', 0.6], ['single', 0.4]], unison: [['arms2', 0.6], ['single', 0.4]] },
        groove: { maxCombo: 3, solo: [['arms2', 0.4], ['armLeg', 0.45], ['single', 0.15]], unison: [['arms2', 0.5], ['armLeg', 0.5]] },
        challenge: { maxCombo: 3, solo: [['armLeg', 0.4], ['triple', 0.35], ['arms2', 0.25]], unison: [['triple', 0.45], ['armLeg', 0.45], ['arms2', 0.1]] },
        finale: { maxCombo: 3, solo: [['triple', 0.5], ['armLeg', 0.4], ['arms2', 0.1]], unison: [['triple', 0.6], ['armLeg', 0.4]] },
      },
      comboFirst: true, // 원하는 조합이 안 되면 단일 동작보다 2동작 조합을 먼저 시도
    }, // turns: 구간(GROOVE·CHALLENGE·FINALE)마다 턴 노트 수
  },

  playerColors: ['#3ee8ff', '#ff4fd8', '#ffd23e', '#7dff5a'],
  sideColors: { L: '#38c8ff', R: '#ff6aa8', C: '#ffd23e' },
};
