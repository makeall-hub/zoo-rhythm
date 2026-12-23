// 운영자 설정 (localStorage 에 저장; 저장이 막힌 환경에서도 동작하도록 try/catch)
const KEY = 'zoo-rhythm-settings-v1';

export const DEFAULT_SETTINGS = {
  musicVolume: 0.8,
  sfxVolume: 0.7,
  sensitivity: 1.0,        // 0.7(엄격) ~ 1.3(관대)
  difficulty: 'normal',    // easy | normal | hard
  turnNotes: true,         // 보통·어려움의 '한 바퀴 돌기' 노트 (현장 인식이 불안하면 끄기)
  latencyMs: 0,            // 카메라/동작 지연 보정 (+ 이면 입력을 그만큼 이르게 본다)
  judgeDelayMs: 700,       // 판정 기다림: 노트가 지나간 뒤 이만큼 더 기다렸다가 MISS 확정 (인식이 늦게 도착해도 동작한 순간 기준으로 성공 처리)
  delegate: 'auto',        // 인식 연산 장치: auto(GPU·CPU 중 빠른 쪽을 한 번 재서 고름) | GPU | CPU
  delegateAuto: '',        // auto 가 고른 결과 (GPU | CPU, 비어 있으면 아직 안 잼)
  model: 'lite',           // lite | full
  detectStrategy: 'strips2', // multi | strips2 | strips3 (poseEngine.js 참고)
  showCamera: true,        // 플레이 중 카메라 미리보기(PiP)
  skipTutorial: false,
  lastSong: 0,             // 곡 선택 화면에서 마지막으로 고른 곡 (songs/index.js 순서)
  demoIdleSec: 25,         // 사람이 없을 때 데모 시작까지 대기 시간
  debugKeyboard: false,    // 개발용 키보드 입력 (축제 운영 시 OFF)
  coopSolo: 0.4,
  coopUnison: 0.3,
  coopRole: 0.3,
  showDebug: false,
  cameraFlip: false,       // 카메라 좌우 반전 (카메라가 이미 거울처럼 뒤집힌 영상을 보내 왼팔·오른팔이 반대로 인식될 때 켬)
  cameraRes: '1280x720',   // 카메라 해상도: 1280x720 | 960x540 | 640x360 (낮을수록 가벼움, 인식은 내부에서 작게 줄여 쓰므로 가까이 서면 차이 적음)
  cameraFps: 30,           // 카메라 초당 프레임: 30 | 24 | 20
  lowLatency: false,       // 저지연 그래픽 가속 (desynchronized 캔버스, 다시 불러와야 적용)
  stageDecor: false,       // 무대 장식: 떨어지는 눈·꽃가루·폭죽·무대 캐릭터·관객 (끄면 모든 화면에서 없음, 가벼움)
  stageMotion: false,      // 플레이 중 무대 움직임(눈 파티클·캐릭터·관객 춤). 끄면 정지 그림 한 장으로 그려 가볍다
  soloLayout: true,        // 혼자 플레이 시 전체 화면으로 인식 (poseEngine.js)
  graphics: 'auto',        // auto(느리면 자동으로 낮춤) | high | medium | low
  gfxAutoLevel: 0,         // 자동 모드에서 마지막으로 찾은 단계 (main.js GFX_LEVELS)
  musicMode: 'music',      // music(합성 음악/음원) | metronome(박자 테스트 모드)
  cameraId: '',
};

export function loadSettings() {
  let s = { ...DEFAULT_SETTINGS };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) s = { ...s, ...JSON.parse(raw) };
  } catch (_) { /* 저장소 사용 불가 */ }
  return s;
}

export function saveSettings(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (_) { /* ignore */ }
}
