# 음원 분석 → 곡 정의(songs/<id>.js) 생성기
# 사용: python3 tools/make-song.py <곡 id> [음원 경로]
#   예) python3 tools/make-song.py try-everything songs/audio/try-everything.mp3
# 필요: pip install librosa numpy
#
# 하는 일
#  1) 템포·첫 박: 소리 강세(onset) 곡선을 후보 BPM 으로 접어 가장 또렷하게 겹치는 BPM·위상을 찾는다 (곡 전체 일정 템포 가정)
#  2) 강박(마디 첫 박): 4박 중 킥(저음) 강세가 가장 큰 박
#  3) 마디마다 8분음표 8칸의 강세를 재서, 구간별 노트 수만큼 '음이 실제로 강한 칸'에 노트를 둔다
#     (마디 첫 박 고정, 정박 가산점, 엇박은 아주 강할 때만, 노트끼리 최소 1.5박 간격, 4마디 끝은 한 박 쉼)
#  4) 4단계(OPENING·GROOVE·CHALLENGE·GRAND FINALE) 구간 경계·특별 미션은 아래 SONGS 에서 곡 구조(분석 표)를 보고 정한 값
import sys, os, json, numpy as np, librosa

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# 구간 경계는 마디 번호 (분석 표: 마디별 에너지로 인트로/절/후렴/브릿지/아웃트로를 구분해 정함)
SONGS = {
    'try-everything': {
        'title': 'Try Everything', 'artist': 'Shakira (Zootopia OST)', 'file': 'songs/audio/try-everything.mp3',
        'bpm': (112, 122),
        # 0~23 인트로·1절·프리코러스 / 24~47 첫 후렴 / 48~71 2절·두 번째 후렴 / 72~91 마지막 후렴·아웃트로
        'bounds': [0, 24, 48, 72, 92],
        'notes': {'opening': 2, 'groove': 2, 'challenge': [2, 3], 'finale': [3, 2]},
        'specials': [
            (47, 'unison', ['L-UP', 'R-UP'], 'GROOVE MISSION'),
            (71, 'role', 'R_FOUR', 'TEAM SHOW'),
            (79, 'unison', ['L-UP', 'R-UP', 'L-KNEE'], 'FINALE MISSION'),
            (84, 'role', 'R_FOUR', 'TEAM SHOW'),
            (88, 'unison', ['L-UP', 'R-UP'], 'GRAND FINALE!'),
            (89, 'unison', ['L-UP', 'R-UP', 'R-KNEE'], 'GRAND FINALE!'),
        ],
        'ko': ['인트로 · 퍼레이드 출발', '첫 후렴 · 다 같이 신나게', '2절 · 두 번째 후렴', '마지막 후렴 · 모두의 피날레'],
    },
    'zoo': {
        'title': 'Zoo', 'artist': 'Shakira (Zootopia 2 OST)', 'file': 'songs/audio/zoo.mp3',
        'bpm': (124, 134),
        # 0~23 인트로·1절·프리코러스 / 24~51 첫 후렴·브레이크·2절 / 52~75 두 번째 후렴·브릿지 / 76~100 마지막 후렴·아웃트로
        'bounds': [0, 24, 52, 76, 101],
        'notes': {'opening': 2, 'groove': 2, 'challenge': [2, 3], 'finale': [3, 2]},
        'specials': [
            (51, 'unison', ['L-UP', 'R-UP'], 'GROOVE MISSION'),
            (75, 'role', 'R_FOUR', 'TEAM SHOW'),
            (83, 'unison', ['L-UP', 'R-UP', 'L-KNEE'], 'FINALE MISSION'),
            (91, 'role', 'R_FOUR', 'TEAM SHOW'),
            (98, 'unison', ['L-UP', 'R-UP'], 'GRAND FINALE!'),
            (99, 'unison', ['L-UP', 'R-UP', 'R-KNEE'], 'GRAND FINALE!'),
        ],
        'ko': ['인트로 · 퍼레이드 출발', '첫 후렴 · 2절', '두 번째 후렴 · 브릿지', '마지막 후렴 · 모두의 피날레'],
    },
}

# 구간별 동작 어휘·협동 비율 (기존 곡과 같은 4단계 난이도 흐름)
SECTION_TPL = [
    ('opening', 'OPENING', {'solo': 0.7, 'unison': 0.2, 'role': 0.1}, 1,
     {'solo': [['single', 1]], 'unison': [['single', 1]], 'role': [['R_ARMS_UP', 1], ['R_SPREAD', 1]]}),
    ('groove', 'GROOVE', {'solo': 0.45, 'unison': 0.2, 'role': 0.35}, 2,
     {'solo': [['single', 0.5], ['arms2', 0.5]], 'unison': [['arms2', 0.6], ['single', 0.4]], 'role': [['R_FOUR', 1], ['R_ARMS_UP', 0.5], ['R_SPREAD', 0.5]]}),
    ('challenge', 'CHALLENGE', {'solo': 0.3, 'unison': 0.35, 'role': 0.35}, 2,
     {'solo': [['armLeg', 0.45], ['arms2', 0.35], ['single', 0.2]], 'unison': [['armLeg', 0.6], ['arms2', 0.4]], 'role': [['R_FOUR', 1], ['R_MIX', 1], ['R_CROSS', 0.7]]}),
    ('finale', 'GRAND FINALE', {'solo': 0.25, 'unison': 0.45, 'role': 0.3}, 3,
     {'solo': [['armLeg', 0.45], ['arms2', 0.35], ['single', 0.2]], 'unison': [['triple', 0.4], ['armLeg', 0.4], ['arms2', 0.2]], 'role': [['R_FOUR', 1], ['R_MIX', 1], ['R_CROSS', 1]]}),
]

INTRO = [  # OPENING 도입부: 6가지 동작을 하나씩 배운다 (각 2회, 마디 2~7의 1·3박)
    (2, 1, 'L-UP'), (2, 3, 'R-UP'), (3, 1, 'L-UP'), (3, 3, 'R-UP'),
    (4, 1, 'L-OUT'), (4, 3, 'R-OUT'), (5, 1, 'L-OUT'), (5, 3, 'R-OUT'),
    (6, 1, 'L-KNEE'), (6, 3, 'R-KNEE'), (7, 1, 'L-KNEE'), (7, 3, 'R-KNEE'),
]


def analyze(path, bpm_range):
    y, sr = librosa.load(path, sr=22050, mono=True)
    dur = len(y) / sr
    hop = 128
    env = librosa.onset.onset_strength(y=y, sr=sr, hop_length=hop)
    t = librosa.times_like(env, sr=sr, hop_length=hop)
    e = np.maximum(env - np.median(env), 0)
    best = None
    for bpm in np.arange(bpm_range[0], bpm_range[1], 0.005):
        p = 60 / bpm
        h, _ = np.histogram((t % p) / p, bins=120, weights=e)
        h = np.convolve(np.r_[h[-2:], h, h[:2]], np.ones(5) / 5, 'valid')
        k = h.argmax(); sharp = h[k] / h.mean()
        if best is None or sharp > best[0]: best = (sharp, bpm, (k + 0.5) / 120 * p)
    _, bpm, phase = best
    p = 60 / bpm
    S = np.abs(librosa.stft(y, n_fft=2048, hop_length=hop)); f = librosa.fft_frequencies(sr=sr, n_fft=2048)
    ft = librosa.frames_to_time(np.arange(S.shape[1]), sr=sr, hop_length=hop)
    def band(lo, hi):
        v = np.log1p(S[(f >= lo) & (f < hi)].sum(0)); return np.maximum(np.diff(v, prepend=v[0]), 0)
    kick, snare = band(30, 150), band(1500, 6000)
    def at(v, tt, w=0.04):
        m = (ft >= tt - w) & (ft < tt + w); return float(v[m].max()) if m.any() else 0.0
    beats = np.arange(phase, dur, p)
    sc = [np.mean([at(kick, b) for b in beats[k::4]]) - 0.5 * np.mean([at(snare, b) for b in beats[k::4]]) for k in range(4)]
    off = float(beats[int(np.argmax(sc))])
    while off - 4 * p >= 0: off -= 4 * p
    on = env / (np.percentile(env, 98) + 1e-9)
    rms = librosa.feature.rms(y=y, hop_length=512)[0]; rt = librosa.times_like(rms, sr=sr, hop_length=512)
    bars = []
    nb = int((dur - off) // (4 * p))
    for b in range(nb):
        t0 = off + b * 4 * p
        m = (rt >= t0) & (rt < t0 + 4 * p)
        bars.append({'rms': float(rms[m].mean()), 'e8': [at(on, t0 + i * p / 2, 0.035) if True else 0 for i in range(8)]})
    return {'bpm': round(float(bpm), 3), 'offset': round(off, 4), 'dur': dur, 'bars': bars}


def onset_at(on, ft, tt, w):
    m = (ft >= tt - w) & (ft < tt + w); return float(on[m].max()) if m.any() else 0.0


MIN_SP = 3   # 노트 사이 최소 간격 (8분음표 칸 수 = 1.5박): 빠른 곡에서도 조합 동작을 만들 여유 (어려움은 같은 동작 0.7초 안 반복 금지)


def pick(e8, k, prev_last=None):
    """8분 8칸 강세 → k 개 노트 칸 (첫 박 고정, 나머지는 강세 순, 엇박 감점, 최소 1.5박 간격 — 앞 마디 마지막 노트·다음 마디 첫 박 포함)
    prev_last: 앞 마디 마지막 노트 칸 (0~7), 없으면 None"""
    bonus = [5.0, -0.3, 0.05, -0.3, 0.15, -0.3, 0.05, -0.3]
    order = sorted(range(8), key=lambda i: -(e8[i] + bonus[i]))
    chosen = []
    for i in order:
        if len(chosen) >= k: break
        if prev_last is not None and (i + 8) - prev_last < MIN_SP: continue   # 앞 마디 끝과 너무 붙음
        if 8 - i < MIN_SP and i != 0: continue                                # 다음 마디 첫 박과 너무 붙음
        if all(abs(i - j) >= MIN_SP for j in chosen) and e8[i] + bonus[i] > 0.25: chosen.append(i)
    return ''.join('x' if i in chosen else '.' for i in range(8))


def build(song_id, audio=None):
    cfg = SONGS[song_id]
    path = audio or os.path.join(ROOT, cfg['file'])
    A = analyze(path, cfg['bpm'])
    bounds = cfg['bounds']
    end_bar = bounds[-1]
    special_bars = {s[0] for s in cfg['specials']}
    med = float(np.median([b['rms'] for b in A['bars']]))
    sections, rhythm = [], []
    for si, (sid, name, mw, maxc, vocab) in enumerate(SECTION_TPL):
        a, b = bounds[si], bounds[si + 1]
        sections.append({'id': sid, 'name': name, 'ko': cfg['ko'][si], 'startBar': a, 'endBar': b, 'modeWeights': mw, 'maxCombo': maxc, 'vocab': vocab})
        start = 8 if sid == 'opening' else a       # OPENING 마디 0~7: 인트로 + 동작 배우기
        last = b - 1
        if si == 3: last = max(s[0] for s in cfg['specials']) - 1  # 마지막 포즈 이후엔 노트 없음
        dens = cfg['notes'][sid]
        pats = []
        prev_last = None
        for bar in range(start, last + 1):
            if bar >= len(A['bars']): break
            info = A['bars'][bar]
            k = dens[(bar - a) % len(dens)] if isinstance(dens, list) else dens
            if (bar - a) % 4 == 3: k = max(1, k - 1)      # 4마디 끝은 한 박 쉼 (숨 고르기)
            if info['rms'] < med * 0.35: k = min(k, 1)    # 아주 조용한 마디는 1개만
            if bar in special_bars or bar + 1 in special_bars: k = 1  # 특별 미션 앞뒤로 여유
            pt = pick(info['e8'], k, prev_last)
            pats.append(pt)
            prev_last = max(i for i, c in enumerate(pt) if c == 'x') if 'x' in pt else None
        if pats: rhythm.append({'from': start, 'to': start + len(pats) - 1, 'patterns': pats})
    specials = []
    for bar, mode, what, label in cfg['specials']:
        sp = {'bar': bar, 'beat': 1, 'mode': mode, 'label': label}
        if mode == 'role': sp['template'] = what
        else: sp['actions'] = what
        specials.append(sp)
    rel = os.path.relpath(path, ROOT).replace(os.sep, '/') if os.path.abspath(path).startswith(ROOT) else cfg['file']
    song = {
        'id': song_id, 'title': cfg['title'], 'artist': cfg['artist'],
        'audio': {'url': rel, 'offsetSec': A['offset']},
        'beatsPerBar': 4, 'tempo': [{'bar': 0, 'bpm': A['bpm']}], 'endBar': end_bar,
        'sections': sections, 'rhythm': rhythm,
        'intro': [{'bar': b, 'beat': bt, 'actions': [a]} for b, bt, a in INTRO],
        'specials': specials,
    }
    bar_s = 4 * 60 / A['bpm']
    head = (f"// ─────────────────────────────────────────────────────────────\n"
            f"//  곡 + 채보: \"{cfg['title']}\" — {cfg['artist']}\n"
            f"//  tools/make-song.py 가 음원을 분석해 만든 파일 (직접 고쳐도 됨, 다시 만들면 덮어씀)\n"
            f"//   템포 {A['bpm']} BPM (곡 전체 일정) · 첫 마디 시작 {A['offset']}초 · 1마디 {bar_s:.3f}초 · 끝 마디 {end_bar} ({A['offset'] + end_bar * bar_s:.1f}초)\n"
            f"//   rhythm: 마디 하나 = 8글자 (8분음표 칸, 'x' 노트) — 그 마디에서 음이 실제로 강한 칸에 노트를 둠\n"
            f"// ─────────────────────────────────────────────────────────────\n\n")
    js = head + 'const SONG = ' + json.dumps(song, ensure_ascii=False, indent=2) + ';\n\nexport default SONG;\n'
    out = os.path.join(ROOT, 'songs', f'{song_id}.js')
    open(out, 'w', encoding='utf-8').write(js)
    n = sum(p.count('x') for r in rhythm for p in r['patterns'])
    print(f'저장: {out}  BPM {A["bpm"]}  첫 마디 {A["offset"]}s  노트 칸 {n} + 배우기 {len(INTRO)} + 미션 {len(specials)}')


if __name__ == '__main__':
    build(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None)
