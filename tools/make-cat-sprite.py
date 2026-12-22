# 플레이어 캐릭터 그림 교체 도구
# 사용: python3 tools/make-cat-sprite.py assets/player-cat.png
#  - 배경이 투명한 PNG 를 받아 여백을 자르고 높이 256px 로 줄여 js/render/catSprite.js 로 저장한다.
#  - 그림은 '오른쪽 앞발을 든 모습'이 기준이다 (왼쪽 동작일 때 좌우로 뒤집어 그린다).
#  - 필요: pip install pillow
import sys, io, base64, os
from PIL import Image

src = sys.argv[1] if len(sys.argv) > 1 else 'assets/player-cat.png'
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
im = Image.open(src).convert('RGBA')
bbox = im.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()
im = im.crop(bbox)
H = 256
im = im.resize((round(im.width * H / im.height), H), Image.LANCZOS)
buf = io.BytesIO(); im.save(buf, 'PNG')
js = ("// 플레이어 캐릭터(레인 아래) 고양이 그림 — 원본: assets/player-cat.png (배경 투명 PNG)\n"
      "// 높이 256px 로 줄여 data URL 로 넣음 (단일 HTML 에서도 외부 파일 없이 동작). 그림을 바꾸려면 tools/make-cat-sprite.py 참고\n"
      f"export const CAT_W = {im.width}, CAT_H = {im.height};\n"
      f"export const CAT_PNG = 'data:image/png;base64,{base64.b64encode(buf.getvalue()).decode()}';\n")
out = os.path.join(root, 'js', 'render', 'catSprite.js')
open(out, 'w', encoding='utf-8').write(js)
print('저장:', out, im.size)
