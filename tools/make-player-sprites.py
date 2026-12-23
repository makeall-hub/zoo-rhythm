# 플레이어 캐릭터(레인 아래) 그림 만들기
# 사용: python3 tools/make-player-sprites.py
#  - assets/players/*.png (흰 배경 그림도 됨) → 바깥 흰 배경을 투명하게, 여백 자르고 높이 256px → js/render/playerSprites.js
#  - 그림은 '화면 오른쪽 앞발을 든 모습'이 기준 (왼쪽 동작이면 좌우로 뒤집어 그린다)
#  - 캐릭터를 바꾸거나 더하려면 assets/players/ 에 PNG 를 넣고 아래 ORDER 에 이름을 적은 뒤 다시 실행
#  - 필요: pip install pillow numpy scipy
import io, base64, os
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ORDER = [('otter', '수달'), ('chick', '병아리'), ('bear', '곰'), ('penguin', '펭귄')]
H = 256

def cutout(path):
    im = Image.open(path).convert('RGBA')
    a = np.asarray(im).astype(np.float32)
    rgb, alpha = a[..., :3], a[..., 3]
    if alpha.min() < 250:  # 이미 투명 배경
        out = a
    else:
        light = rgb.min(axis=2)
        bgish = light >= 232                       # 흰 배경 후보
        lab, _ = ndimage.label(bgish)
        border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
        bg = np.isin(lab, list(border))            # 가장자리와 이어진 흰 영역 = 배경 (그림 안쪽 흰색은 그대로)
        edge = ndimage.binary_dilation(bg, iterations=2) & ~bg   # 배경과 맞닿은 테두리: 흰색과 섞인 정도만큼 투명하게
        A = np.ones(light.shape, np.float32)
        A[bg] = 0
        ea = np.clip((255 - light[edge]) / 255 * 1.15, 0, 1)
        A[edge] = ea
        col = rgb.copy()
        k = edge & (A > 0.02)
        col[k] = np.clip((rgb[k] - (1 - A[k, None]) * 255) / A[k, None], 0, 255)  # 흰색 섞임 걷어내기
        out = np.dstack([col, A * 255])
    im = Image.fromarray(out.astype(np.uint8), 'RGBA')
    bbox = im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
    im = im.crop(bbox)
    return im.resize((round(im.width * H / im.height), H), Image.LANCZOS)

lines = ["// 플레이어 캐릭터(레인 아래) 그림 — 원본: assets/players/*.png. 게임마다 플레이어별로 무작위로 고른다",
         "// tools/make-player-sprites.py 로 만든 파일 (흰 배경 제거 · 높이 256px · data URL 로 넣어 단일 HTML 에서도 동작)",
         "export const PLAYER_SPRITES = ["]
for key, ko in ORDER:
    im = cutout(os.path.join(ROOT, 'assets', 'players', key + '.png'))
    buf = io.BytesIO(); im.save(buf, 'PNG')
    lines.append(f"  {{ key: '{key}', name: '{ko}', w: {im.width}, h: {im.height}, png: 'data:image/png;base64,{base64.b64encode(buf.getvalue()).decode()}' }},")
    im.save(f'/tmp/sprite_{key}.png')
    print(key, im.size)
lines.append("];")
open(os.path.join(ROOT, 'js', 'render', 'playerSprites.js'), 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
