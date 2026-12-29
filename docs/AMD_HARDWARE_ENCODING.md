# AMD AMF

실기 테스트를 마친 후 AMD AMF 프로필 또는 기본 인코더 AMF를 선택한다. FFmpeg h264_amf, hevc_amf, av1_amf의 성공 여부를 독립적으로 사용한다. 속도 프리셋은 speed, balanced, quality로 변환하고 비트레이트 모드 이외에는 CQP의 I/P 값을 지정한다. 기본 자동 품질 H.264 입력값은 22다. 제조사별 양자화는 직접 비교할 수 없다.

Radeon 880M에서 H.264와 HEVC가 통과했고 H.264 MP4로 실제 편집본도 출력했다. av1_amf 1920×1080 요청이 1920×1082로 돌아와 차단했다. [검사 결과](../reports/gpu-compatibility.json)의 프레임 수와 해상도를 확인한다. 9800X3D 및 RX 9070 XT는 별도 검증 대상이다. 해당 PC에서 PowerShell로 scripts/benchmark-windows.ps1을 실행하고 드라이버와 4K 크기, 오디오, 색상, 프레임 수를 다시 확인한다. 임의 드라이버 설치는 수행하지 않는다.
