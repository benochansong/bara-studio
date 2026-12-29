# 네이티브 의존성

Electron 45.8.2의 Windows x64 런타임을 사용한다. @napi-rs/canvas 1.2.1의 win32-x64-msvc .node 하나를 ASAR 밖으로 푼다. 검증 시 PE 머신 코드와 실제 PNG·자막·모션 합성 실행을 확인한다. 다른 CPU·OS용 바이너리를 포함하지 않는다.

Electron DLL과 SwiftShader 등 런타임 파일은 유지한다. 임의 드라이버나 시스템 런타임을 설치하지 않는다. 깨끗한 Windows 이미지에서 VC 런타임 전제 조건을 추가 확인한다. Python, Whisper 모델, Ollama, ComfyUI와 TTS 모델은 선택 구성이다.
