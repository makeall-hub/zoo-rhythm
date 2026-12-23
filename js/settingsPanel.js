// 운영자 설정 패널 (마우스/키보드 사용 허용 영역). S 키 또는 타이틀의 [설정] 버튼으로 연다.
import { Camera } from './vision/camera.js';
import { todayRecords, loadRecords, recordsCSV, clearRecords, timeOf, DIFF_KO } from './core/records.js';

const FIELDS = [
  { k: 'musicVolume', label: '음악 음량', type: 'range', min: 0, max: 1, step: 0.05 },
  { k: 'sfxVolume', label: '효과음 음량', type: 'range', min: 0, max: 1, step: 0.05 },
  { k: 'difficulty', label: '난이도', type: 'select', options: [['easy', '쉬움 (손 들기·무릎만, 천천히)'], ['normal', '보통 (+ 팔 뻗기, 턴)'], ['hard', '어려움 (조합 노트 많이, 빠르게)']] },
  { k: 'turnNotes', label: '턴 노트 사용 (보통·어려움, 현장에서 턴 인식 확인 후)', type: 'check' },
  { k: 'sensitivity', label: '동작 인식 민감도', type: 'range', min: 0.7, max: 1.3, step: 0.05, fmt: (v) => (v < 0.95 ? '엄격 ' : v > 1.05 ? '관대 ' : '보통 ') + v.toFixed(2) },
  { k: 'latencyMs', label: '입력 지연 보정 (ms)', type: 'range', min: -100, max: 400, step: 5, fmt: (v) => `${v}ms` },
  { k: 'judgeDelayMs', label: '판정 기다림 (인식이 늦어도 동작한 순간으로 판정, MISS 확정을 늦춤)', type: 'range', min: 180, max: 1200, step: 20, fmt: (v) => `${(v / 1000).toFixed(2)}초` },
  { k: 'musicMode', label: '음악 모드', type: 'select', options: [['music', '축제 음악'], ['metronome', '박자 테스트 (메트로놈)']] },
  { k: 'model', label: '인식 모델', type: 'select', options: [['lite', 'Lite (빠름, 권장)'], ['full', 'Full (정확, 느림)']] },
  { k: 'delegate', label: '인식 연산 장치', type: 'select', options: [['auto', '자동 (GPU·CPU 중 빠른 쪽, 권장)'], ['GPU', 'GPU (그래픽 카드)'], ['CPU', 'CPU']] },
  { k: 'detectStrategy', label: '다중 인물 검출 방식', type: 'select', options: [['strips2', '2구역 (기본 · 왼쪽·오른쪽 각 1명)'], ['strips3', '3구역 (최대 검출 · 느림)'], ['multi', '전체 1장 (가장 빠름)']] },
  { k: 'cameraFlip', label: '카메라 좌우 반전 (왼팔·오른팔이 반대로 인식되면 켜기)', type: 'check' },
  { k: 'cameraRes', label: '카메라 해상도 (낮을수록 가벼움)', type: 'select', options: [['1280x720', '고화질 1280×720'], ['960x540', '중간 960×540'], ['640x360', '낮음 640×360']] },
  { k: 'cameraFps', label: '카메라 초당 프레임', type: 'select', options: [['30', '30 (기본)'], ['24', '24'], ['20', '20 (가벼움)']] },
  { k: 'lowLatency', label: '저지연 그래픽 가속 (다시 불러오면 적용)', type: 'check' },
  { k: 'stageDecor', label: '무대 장식 (눈·폭죽·무대 캐릭터·관객, 끄면 가벼움)', type: 'check' },
  { k: 'stageMotion', label: '플레이 중 무대 움직임 (무대 장식을 켰을 때만)', type: 'check' },
  { k: 'soloLayout', label: '혼자 플레이 시 전체 화면으로 인식 (인식 엔진 다시 시작)', type: 'check' },
  { k: 'graphics', label: '그래픽 품질', type: 'select', options: [['auto', '자동 (느리면 단계적으로 낮춤)'], ['high', '높음'], ['medium', '중간'], ['low', '낮음 (느린 컴퓨터)']] },
  { k: 'coopSolo', label: '협동 비율: 개인별', type: 'range', min: 0, max: 1, step: 0.05 },
  { k: 'coopUnison', label: '협동 비율: 전체 동시', type: 'range', min: 0, max: 1, step: 0.05 },
  { k: 'coopRole', label: '협동 비율: 역할 분담', type: 'range', min: 0, max: 1, step: 0.05 },
  { k: 'showCamera', label: '플레이 중 카메라 미리보기', type: 'check' },
  { k: 'skipTutorial', label: '튜토리얼 건너뛰기', type: 'check' },
  { k: 'demoIdleSec', label: '데모 시작 대기 (초)', type: 'range', min: 10, max: 120, step: 5, fmt: (v) => `${v}초` },
  { k: 'debugKeyboard', label: '개발용 키보드 입력 (축제 운영 시 끄기)', type: 'check' },
  { k: 'showDebug', label: '디버그 정보 표시 (` 키)', type: 'check' },
];

export class SettingsPanel {
  constructor(app) {
    this.app = app;
    this.el = document.getElementById('settings');
    this.open = false;
    this._build();
  }

  _build() {
    const app = this.app;
    const body = this.el.querySelector('.body');
    body.innerHTML = '';
    for (const f of FIELDS) {
      const row = document.createElement('label');
      row.className = 'row';
      const name = document.createElement('span'); name.textContent = f.label; row.appendChild(name);
      let input;
      const val = document.createElement('em');
      if (f.type === 'range') {
        input = document.createElement('input'); input.type = 'range';
        Object.assign(input, { min: f.min, max: f.max, step: f.step });
        input.value = app.settings[f.k];
        const show = () => { val.textContent = f.fmt ? f.fmt(+input.value) : (+input.value).toFixed(2); };
        show();
        input.addEventListener('input', () => { app.setSetting(f.k, +input.value); show(); });
      } else if (f.type === 'select') {
        input = document.createElement('select');
        for (const [v, l] of f.options) { const o = document.createElement('option'); o.value = v; o.textContent = l; input.appendChild(o); }
        input.value = app.settings[f.k];
        input.addEventListener('change', () => app.setSetting(f.k, input.value));
      } else {
        input = document.createElement('input'); input.type = 'checkbox'; input.checked = !!app.settings[f.k];
        input.addEventListener('change', () => app.setSetting(f.k, input.checked));
      }
      input.dataset.k = f.k;
      row.appendChild(input); row.appendChild(val);
      body.appendChild(row);
    }
    // 카메라 선택
    const camRow = document.createElement('label'); camRow.className = 'row';
    camRow.innerHTML = '<span>카메라 장치</span>';
    this.camSel = document.createElement('select');
    camRow.appendChild(this.camSel); camRow.appendChild(document.createElement('em'));
    this.camSel.addEventListener('change', () => { app.setSetting('cameraId', this.camSel.value); app.restartCamera(); });
    body.appendChild(camRow);

    const btns = document.createElement('div'); btns.className = 'btns';
    const mk = (label, fn) => { const b = document.createElement('button'); b.textContent = label; b.addEventListener('click', fn); btns.appendChild(b); };
    mk('속도 진단', () => { this.toggle(false); app.diagnose(); });
    mk('카메라 재연결', () => app.restartCamera());
    mk('지연 보정 측정', () => { this.toggle(false); app.go('calibrate'); });
    mk('전체 화면', () => app.fullscreen(!document.fullscreenElement));
    mk('처음 화면으로', () => { this.toggle(false); app.hub.unlock(); app.go('title'); });
    mk('동작 인식 검증 도구', () => window.open(globalThis.__ZR_EMBED__ ? location.href.split('#')[0].split('?')[0] + '#verify' : 'tools/verify.html', '_blank'));
    mk('기본값 복원', () => { app.resetSettings(); this._build(); });
    mk('닫기 (S)', () => this.toggle(false));
    body.appendChild(btns);

    // 공연 기록 (상품 확인용)
    const rec = document.createElement('div'); rec.className = 'records';
    rec.innerHTML = '<h3>오늘의 공연 기록 (상품 확인용)</h3><div class="rec-sum"></div><table class="rec-table"></table>';
    const rb = document.createElement('div'); rb.className = 'btns';
    const mk2 = (label, fn) => { const b = document.createElement('button'); b.textContent = label; b.addEventListener('click', fn); rb.appendChild(b); };
    mk2('전체 기록 CSV 내려받기', () => {
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([recordsCSV()], { type: 'text/csv' }));
      a.download = `zoo-festival-records-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    });
    mk2('기록 모두 지우기', () => { if (window.confirm('저장된 공연 기록을 모두 지울까요? (되돌릴 수 없음)')) { clearRecords(); this._renderRecords(); } });
    rec.appendChild(rb);
    body.appendChild(rec);
    this.recEl = rec;
    this._renderRecords();
  }

  _renderRecords() {
    if (!this.recEl) return;
    const today = todayRecords();
    const all = loadRecords().length;
    const clears = today.filter((r) => r.clear).length;
    this.recEl.querySelector('.rec-sum').textContent = `오늘 ${today.length}팀 · CLEAR ${clears}팀 · 저장된 전체 ${all}건 (점수 높은 순 상위 20)`;
    const top = today.slice().sort((a, b) => b.score - a.score).slice(0, 20);
    this.recEl.querySelector('.rec-table').innerHTML = '<tr><th>번호</th><th>시각</th><th>난이도</th><th>인원</th><th>최종 점수</th><th>결과</th></tr>' +
      top.map((r) => `<tr><td>#${r.no}</td><td>${timeOf(r.at)}</td><td>${DIFF_KO[r.difficulty] || r.difficulty}</td><td>${r.players}인</td><td>${r.score.toLocaleString()}</td><td>${r.clear ? 'CLEAR' : 'FAILED'}</td></tr>`).join('');
  }

  async _refreshCams() {
    const devs = await Camera.listDevices();
    this.camSel.innerHTML = '<option value="">기본 카메라</option>' + devs.map((d, i) => `<option value="${d.deviceId}">${d.label || '카메라 ' + (i + 1)}</option>`).join('');
    this.camSel.value = this.app.settings.cameraId || '';
  }

  toggle(force) {
    this.open = force ?? !this.open;
    this.el.classList.toggle('hidden', !this.open);
    if (this.open) {
      this._refreshCams();
      this._renderRecords();
      for (const inp of this.el.querySelectorAll('[data-k]')) {
        const v = this.app.settings[inp.dataset.k];
        if (inp.type === 'checkbox') inp.checked = !!v; else inp.value = v;
        inp.dispatchEvent(new Event('input'));
      }
    }
  }
}
