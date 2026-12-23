// 그래픽 가속(GPU) 확인
// - 브라우저가 그래픽 카드로 그리는지, 소프트웨어(CPU)로 흉내 내는지 WebGL 렌더러 이름으로 판정한다.
// - 소프트웨어면 화면 그리기와 자세 인식(GPU 모드)이 모두 크게 느려진다 → 브라우저 '하드웨어 가속' 설정을 켜야 한다.
let _info = null;

export function gpuInfo() {
  if (_info) return _info;
  let renderer = '', vendor = '', webgl = 0;
  try {
    const c = document.createElement('canvas');
    let gl = c.getContext('webgl2');
    webgl = gl ? 2 : 0;
    if (!gl) { gl = c.getContext('webgl') || c.getContext('experimental-webgl'); webgl = gl ? 1 : 0; }
    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      renderer = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
      vendor = String(ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch (_) { /* WebGL 사용 불가 */ }
  const software = !webgl || /swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic|mesa offscreen/i.test(renderer);
  _info = { webgl, renderer: renderer || '(알 수 없음)', vendor, software };
  return _info;
}

/** 소프트웨어 그리기일 때 보여 줄 안내 */
export const GPU_HELP = '브라우저가 그래픽 카드(하드웨어 가속)를 쓰지 않고 있습니다. 크롬: 설정 → 시스템 → "가능한 경우 그래픽 가속 사용" 켜기 → 다시 시작. 그래도 안 되면 주소창에 chrome://flags 입력 → "Override software rendering list" 사용 → 다시 시작.';
