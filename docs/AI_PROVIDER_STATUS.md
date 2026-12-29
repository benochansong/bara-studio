# 공급자별 확인 범위

|서비스|실행 근거|제한|
|---|---|---|
|공통 AI|[작업·검증](AI_TEST_REPORT.md), Electron 로컬 인벤토리|각 공급자 능력에 따라 작업 종류가 다름|
|Ollama|[32](OLLAMA_TEST_REPORT.md), [34](SCRIPT_TEST_REPORT.md), qwen3:4b 응답과 한국어 초안 보존|수치와 고유명사 재검토 필요|
|ComfyUI|[38](IMAGE_GENERATION_TEST_REPORT.md), SD 1.5 실제 대표 이미지 11장|150건은 모의 서버, 대량 실모델·AMD 미검증|
|Windows 음성|한국어 Heami Desktop으로 합성, 원문 자막과 A1 배치|설치된 SAPI 언어 필요. Piper·Azure 실합성 별도|
|Whisper|실제 Small CPU int8 인식, 단어 시각과 결과 저장|CUDA 인식과 음성 정확도 전수 평가 미실시|
|온라인 대본·이미지|[통신 시험](CLOUD_AI_TEST_REPORT.md), 전송 주입과 격리 HTTP|계정과 유료 실행 승인 없음|
|조사|[문서 및 공식 페이지](RESEARCH_TEST_REPORT.md)|웹 검색 API 실계정 미검증|
|스톡|[39](STOCK_MEDIA_TEST_REPORT.md), 로컬 검색·동영상 확인, 모의 요청과 실패 복구|Pexels·Pixabay·Unsplash 실제 키 없음. Unsplash 참조 전용|

검증된 과거 실행과 이번 제작 예제의 입력을 구분한다. 로컬 모델이 실행됐다는 사실은 전체 예제가 해당 모델로 자동 생성됐다는 뜻이 아니다.
