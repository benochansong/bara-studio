# Ollama 통합

Main의 AIService가 네이티브 REST 어댑터를 등록한다. Renderer는 고정 작업과 모델 이름만 요청한다. Windows 11에서 Ollama 0.40.26의 [버전](https://docs.ollama.com/api-reference/get-version), [목록](https://docs.ollama.com/api/tags), [상세](https://docs.ollama.com/api-reference/show-model-details), [실행 상태](https://docs.ollama.com/api/ps), [대화](https://docs.ollama.com/api/chat), [생성](https://docs.ollama.com/api/generate)을 호출했다. 선택 기능은 [임베딩](https://docs.ollama.com/api/embed), [다운로드](https://docs.ollama.com/api/pull), [삭제](https://docs.ollama.com/api/delete) 문서를 기준으로 구현했다. 실제 사용 및 미시험 구분은 [검증표](OLLAMA_TEST_REPORT.md)를 참고한다.

기본 127.0.0.1 포트 11434만 사용하며 포트는 변경할 수 있다. 프리셋과 대화는 사용자별 AI 설정에 저장한다. 프로젝트 ai.v 1은 유지한다. 기존 options에 선택 항목 local을, 결과 형식에 outline, terms, analysis, thumbnail, metadata를 추가한다. 기존 프로젝트 로드와 함께 모델을 실행하지 않는다.
