// 시작하기 이후 화면(플레이어 준비·곡 선택·튜토리얼) 공용 배경 그림 (한 번만 디코딩)
import { LOBBY_BG } from './lobbyBg.js';
import { SELECT_BG } from './selectBg.js';
import { RESULT_BG } from './resultBg.js';
export const lobbyBgImg = typeof Image !== 'undefined' ? Object.assign(new Image(), { src: LOBBY_BG }) : null;
// 곡 선택 화면 배경 (얼음 광장 무도회)
export const selectBgImg = typeof Image !== 'undefined' ? Object.assign(new Image(), { src: SELECT_BG }) : null;
// 결과 화면 배경 (게임이 끝난 뒤)
export const resultBgImg = typeof Image !== 'undefined' ? Object.assign(new Image(), { src: RESULT_BG }) : null;
