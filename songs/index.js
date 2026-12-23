// 플레이할 수 있는 곡 목록 (곡 선택 화면 순서)
// 새 곡 추가: 음원을 songs/audio/ 에 넣고 tools/make-song.py 에 곡 구조를 적어 songs/<id>.js 를 만든 뒤 여기에 추가
import TRY_EVERYTHING from './try-everything.js';
import ZOO from './zoo.js';

export const SONG_LIST = [TRY_EVERYTHING, ZOO];
export default SONG_LIST;
