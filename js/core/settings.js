// 운영자 설정 (localStorage 에 저장; 저장이 막힌 환경에서도 동작하도록 try/catch)
const KEY = 'zoo-rhythm-settings-v1';

export const DEFAULT_SETTINGS = {
  musicVolume: 0.8,
  sfxVolume: 0.7,
  sensitivity: 1.0,        // 0.7(엄격) ~ 1.3(관대)
  difficulty: 'normal',    // easy | normal | hard
  turnNotes: true,         // 보통·어려움의 '한 바퀴 돌기' 노트 (현장 인식이 불안하면 끄기)
  latencyMs: 0,            // 카메라/동작 지연 보정 (+ 이면 입력을 그만큼 이르게 본다)
  model: 'lite',           // lite | full
  detectStrategy: 'strips2', // multi | strips2 | strips3 (poseEngine.js 참고)
  showCamera: true,        // 플레이 중 카메라 미리보기(PiP)
  skipTutorial: false,
  demoIdleSec: 25,         // 사람이 없을 때 데모 시작까지 대기 시간
  debugKeyboard: false,    // 개발용 키보드 입력 (축제 운영 시 OFF)
  coopSolo: 0.4,
  coopUnison: 0.3,
  coopRole: 0.3,
  showDebug: false,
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
