# 게임용 한글 글꼴(BM JUA, OFL) 만들기: fontsource 의 분할 woff2 파일들을 합쳐
# 'KS X 1001 한글 2,350자 + 게임 코드에 쓰인 글자 + 영문/숫자'만 담은 한 파일로 만든다.
# 사용: python3 tools/make-font.py <fontsource-jua/files 폴더>   (pip install fonttools brotli)
import glob, os, sys
from fontTools.ttLib import TTFont
from fontTools.merge import Merger
from fontTools import subset
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = sys.argv[1]
txt = ''
for f in glob.glob(f'{ROOT}/js/**/*.js', recursive=True) + glob.glob(f'{ROOT}/songs/*.js') + [f'{ROOT}/index.html']:
    txt += open(f, encoding='utf8').read()
chars = set(c for c in txt if 0xAC00 <= ord(c) <= 0xD7A3)
for hi in range(0xB0, 0xC9):
    for lo in range(0xA1, 0xFF):
        try: chars.add(bytes([hi, lo]).decode('euc-kr'))
        except Exception: pass
text = ''.join(sorted(chars)) + ''.join(chr(c) for c in range(0x20, 0x7F)) + '·…←→↑✔✖★♪♥'
outs = []
os.makedirs('/tmp/jua-sub', exist_ok=True)
for f in sorted(glob.glob(f'{src}/jua-*-400-normal.woff2')):
    font = TTFont(f)
    keep = [c for c in text if ord(c) in font.getBestCmap()]
    if not keep: continue
    s = subset.Subsetter(subset.Options()); s.populate(text=''.join(keep)); s.subset(font)
    p = f'/tmp/jua-sub/{os.path.basename(f)}.ttf'; font.flavor = None; font.save(p); outs.append(p)
m = Merger(); out = m.merge(outs); out.flavor = 'woff2'
os.makedirs(f'{ROOT}/fonts', exist_ok=True)
out.save(f'{ROOT}/fonts/jua-game.woff2')
print('jua-game.woff2', os.path.getsize(f'{ROOT}/fonts/jua-game.woff2'), 'bytes,', len(chars), 'hangul')
