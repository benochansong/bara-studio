# 로컬 모델 관리

Windows 음성은 운영체제에서 관리합니다. 선택적으로 프로젝트 전용 가상환경에 사용자가 [Piper CLI](https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/CLI.md)와 모델을 준비할 수 있습니다. 설치 예시는 `py -m venv .venv` 후 `.venv\Scripts\python.exe -m pip install piper-tts`입니다. 실행 전 Python 및 패키지 호환성, [엔진의 GPL 조건](https://github.com/OHF-Voice/piper1-gpl), 해당 음성의 모델 카드와 용량을 확인하세요. 자동 설치 및 다운로드는 없습니다.

모델 관리에서 ONNX, 같은 이름의 .onnx.json 구성 파일과 함께 사용할 가상환경의 python.exe를 지정합니다. 신뢰하는 환경만 승인하세요. 파일 크기, 언어, 입력 샘플레이트와 CLI 실행을 확인합니다. 목록은 등록 상태이며 실제 합성이 성공해야 호환성을 확정할 수 있습니다. 이 경로는 문장별 CPU 실행이며 한 모델을 세션에 등록합니다. 등록 해제로 파일이 삭제되지 않습니다. 별도 모델이나 Python 환경이 없어 한국어 모델 지원, GPU, 메모리와 실제 로딩은 미검증입니다.
