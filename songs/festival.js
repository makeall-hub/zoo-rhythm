// ─────────────────────────────────────────────────────────────
//  곡 + 채보 정의: "ZOO RHYTHM FESTIVAL" (이 프로젝트용 오리지널 곡, Web Audio 로 실시간 합성)
//  음악과 노트 데이터는 분리되어 있다.
//   - 음악: audio === null 이면 js/audio/synth.js 의 편곡(arrangement)을 합성 재생
//           audio: { url: 'songs/내곡.mp3', offsetSec: 0.12 } 로 바꾸면 음원 파일 재생 (tempo 는 그 곡에 맞게 수정)
//   - 노트: rhythm(어느 박에 노트가 나오는지) + sections(구간별 동작 어휘/협동 비율) + specials(특별 미션)
//           실제 동작 배정은 참가 인원·난이도에 맞춰 js/game/chart.js 가 결정적으로(같은 결과) 생성한다.
// ─────────────────────────────────────────────────────────────

const SONG = {
  id: 'zoo-festival',
  title: 'ZOO RHYTHM FESTIVAL',
  artist: 'ZOO RHYTHM Band (Original)',
  audio: null,
  beatsPerBar: 4,
  // 구간이 진행될수록 템포가 올라간다 (OPENING 100 → GROOVE 112 → CHALLENGE 120 → FINALE 128 BPM)
  tempo: [
    { bar: 0, bpm: 100 },
    { bar: 18, bpm: 112 },
    { bar: 38, bpm: 120 },
    { bar: 58, bpm: 128 },
  ],
  endBar: 78, // 곡 끝 (마지막 화음 포함)

  sections: [
    {
      id: 'opening', name: 'OPENING', ko: '눈 내리는 축제 거리 · 퍼레이드 출발', startBar: 0, endBar: 18,
      modeWeights: { solo: 0.7, unison: 0.2, role: 0.1 },
      maxCombo: 1,
      vocab: {
        solo: [['single', 1]],
        unison: [['single', 1]],
        role: [['R_ARMS_UP', 1], ['R_SPREAD', 1]],
      },
    },
    {
      id: 'groove', name: 'GROOVE', ko: '얼어붙은 습지의 겨울 야시장', startBar: 18, endBar: 38,
      modeWeights: { solo: 0.45, unison: 0.2, role: 0.35 },
      maxCombo: 2,
      vocab: {
        solo: [['single', 0.5], ['arms2', 0.5]],
        unison: [['arms2', 0.6], ['single', 0.4]],
        role: [['R_FOUR', 1], ['R_ARMS_UP', 0.5], ['R_SPREAD', 0.5]],
      },
    },
    {
      id: 'challenge', name: 'CHALLENGE', ko: '눈의 구역 · 겨울 갈라 공연', startBar: 38, endBar: 58,
      modeWeights: { solo: 0.3, unison: 0.35, role: 0.35 },
      maxCombo: 2,
      vocab: {
        solo: [['armLeg', 0.45], ['arms2', 0.35], ['single', 0.2]],
        unison: [['armLeg', 0.6], ['arms2', 0.4]],
        role: [['R_FOUR', 1], ['R_MIX', 1], ['R_CROSS', 0.7]],
      },
    },
    {
      id: 'finale', name: 'GRAND FINALE', ko: '오로라 아래, 모두의 피날레', startBar: 58, endBar: 78,
      modeWeights: { solo: 0.25, unison: 0.45, role: 0.3 },
      maxCombo: 3,
      vocab: {
        solo: [['armLeg', 0.45], ['arms2', 0.35], ['single', 0.2]],
        unison: [['triple', 0.4], ['armLeg', 0.4], ['arms2', 0.2]],
        role: [['R_FOUR', 1], ['R_MIX', 1], ['R_CROSS', 1]],
      },
    },
  ],

  // 노트가 등장하는 박: 마디 하나 = 4글자 ('x' 노트, '.' 쉼). from~to 마디에 패턴을 순환 적용
  rhythm: [
    { from: 8, to: 17, patterns: ['x.x.', 'x.x.', 'x.x.', 'x...'] },
    { from: 18, to: 37, patterns: ['x.x.', 'x.xx', 'x.x.', 'x...', 'x.x.', 'xx.x', 'x.x.', 'x...'] },
    { from: 38, to: 57, patterns: ['x.x.', 'xxx.', 'x.x.', 'x.xx', 'x.x.', 'xx.x', 'x.x.', 'x...'] },
    { from: 58, to: 73, patterns: ['x.x.', 'x.xx', 'x.x.', 'x...'] },
  ],

  // OPENING 도입부: 모두 함께 6가지 동작을 하나씩 배운다 (각 2회)
  intro: [
    // 같은 동작을 연달아 하지 않도록 왼쪽·오른쪽을 번갈아 (손을 든 채 기다리면 다음 노트를 못 맞히므로)
    { bar: 2, beat: 1, actions: ['L-UP'] }, { bar: 2, beat: 3, actions: ['R-UP'] },
    { bar: 3, beat: 1, actions: ['L-UP'] }, { bar: 3, beat: 3, actions: ['R-UP'] },
    { bar: 4, beat: 1, actions: ['L-OUT'] }, { bar: 4, beat: 3, actions: ['R-OUT'] },
    { bar: 5, beat: 1, actions: ['L-OUT'] }, { bar: 5, beat: 3, actions: ['R-OUT'] },
    { bar: 6, beat: 1, actions: ['L-KNEE'] }, { bar: 6, beat: 3, actions: ['R-KNEE'] },
    { bar: 7, beat: 1, actions: ['L-KNEE'] }, { bar: 7, beat: 3, actions: ['R-KNEE'] },
  ],

  // 특별 미션 (rhythm 위에 덮어쓰기)
  specials: [
    { bar: 37, beat: 1, mode: 'unison', actions: ['L-UP', 'R-UP'], label: 'GROOVE MISSION' },
    { bar: 57, beat: 1, mode: 'role', template: 'R_FOUR', label: 'TEAM SHOW' },
    { bar: 66, beat: 1, mode: 'unison', actions: ['L-UP', 'R-UP', 'L-KNEE'], label: 'FINALE MISSION' },
    { bar: 70, beat: 1, mode: 'role', template: 'R_FOUR', label: 'TEAM SHOW' },
    { bar: 74, beat: 1, mode: 'unison', actions: ['L-UP', 'R-UP'], label: 'GRAND FINALE!' },
    { bar: 75, beat: 1, mode: 'unison', actions: ['L-UP', 'R-UP', 'R-KNEE'], label: 'GRAND FINALE!' }, // 마지막 포즈: 만세 + 무릎 (바로 앞 만세에 무릎을 더함)
  ],
};

export default SONG;
