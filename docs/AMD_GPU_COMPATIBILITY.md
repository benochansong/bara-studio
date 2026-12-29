# AMD GPU 확인 절차

[시스템 요구사항](https://docs.comfy.org/installation/system_requirements)과 [공식 설치 문서](https://docs.comfy.org/installation/manual_install)에서 운영체제와 GPU 세대, PyTorch 빌드가 일치하는지 먼저 확인한다. AMD용 설치와 NVIDIA 포터블을 구분한다. 문서에 RX 9070 계열의 예가 있어도 해당 PC에서의 성공을 보장하지 않는다.

1. 작업 관리자 → 성능에서 GPU 모델을 확인한다. 내장과 외장이 함께 있으면 두 장치를 구분한다.
2. 사용자가 설치한 서버를 실행하고 AI Director → 이미지 생성 → 모델에서 새로 고친다. 장치명과 백엔드, 총 VRAM과 여유 VRAM, ComfyUI 시작 로그를 함께 확인한다. Windows에 보이는 GPU와 서버가 선택한 GPU가 다를 수 있다.
3. 동시 작업 1, 저메모리 프리셋으로 한 장만 요청한다. 진행 이벤트, 결과와 파일 디코딩을 확인한다. 메모리가 부족하면 해상도를 줄이고 다른 렌더링이 끝난 뒤 재시도한다.

이 PC에는 Radeon 880M도 있으나 실제 서버는 RTX 5060 Laptop GPU의 CUDA 장치를 선택했다. RX 9070 XT 및 880M의 추론, ROCm·DirectML·CPU 폴백은 NOT TESTED다. 백엔드를 강제로 바꾸거나 드라이버를 설치하지 않았다.

## 제작 통합 확인

이 PC의 인코더 탐지에서 AMF가 지원으로 표시됐다. 이미지 생성은 RTX 5060 Laptop, 음성 인식은 CPU int8을 사용했다. Radeon에서 전체 제작 또는 AI 추론을 시험한 기록은 없다. 이 작업에서 GPU 드라이버를 변경하지 않았다.
