# 턴 인식 검증 실험실 (개발용)

3D 사람 모델을 제자리에서 돌린 영상을 게임과 같은 MediaPipe PoseLandmarker(VIDEO 모드)에 넣어,
턴 감지기(`js/vision/turn.js`)와 다인원 추적(`js/vision/inputHub.js`)이 어떻게 반응하는지 측정합니다.

- 모델: three.js 저장소 예제 모델 `Soldier.glb`, `Michelle.glb`, `Xbot.glb` (저작권 때문에 이 폴더에는 넣지 않음)
  → `https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/<이름>.glb` 를 `turnlab/assets/` 에 받기
- 폴더 배치: `~/zoo-rhythm`(게임)과 `~/turnlab`(이 파일들 + `npm i three` + assets) 을 나란히 두고, 그 상위 폴더에서 `python3 -m http.server 8124`
- 실행: `python3 exp2.py` (한 명, 속도·프레임레이트별) → `node an2.mjs data/exp2.json`
        `python3 exp3.py` (4명, strips3) → `node an4.mjs`

한계: CG 인물이라 실제 사람(겨울 외투·긴 머리·빠른 회전의 모션 블러)과 다릅니다. 현장 확인은 README 9-1을 따르세요.
