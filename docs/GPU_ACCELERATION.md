# GPU 가속 · 51

설정 > 성능 및 하드웨어에서 감지, 실기 검사, 프리셋, 미리보기, 내보내기를 각각 제어한다. 미리보기 색상은 WebGL 2, OS 동영상 재생은 Chromium, 내보내기는 FFmpeg의 디코더와 인코더를 쓴다. 별개 기능이므로 하나의 통과를 전체 지원으로 해석하지 않는다. [실측](../reports/gpu-compatibility.json)과 [장치](../reports/hardware-session.json)를 함께 확인한다.

앱은 기본적으로 소프트웨어 코덱을 쓴다. 자동은 H.264, HEVC, AV1 중 해당 검사를 통과한 8비트 4:2:0 장치를 짧은 실행 시간순으로 비교한다. 2패스, 무손실, 지원하지 않는 픽셀 포맷에는 적용하지 않는다. 자동 선택은 네이티브 프로세스 시작 비용에 영향을 받는다. 장편 전체 속도를 예측하지 않는다.

- [감지](HARDWARE_DETECTION.md) · [AMD](AMD_HARDWARE_ENCODING.md) · [NVIDIA](NVIDIA_HARDWARE_ENCODING.md) · [Intel](INTEL_HARDWARE_ENCODING.md)
- [디코딩](HARDWARE_DECODING.md) · [합성](GPU_COMPOSITING.md) · [효과](GPU_EFFECTS.md) · [복구](GPU_FALLBACK.md)
