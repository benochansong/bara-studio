# 호환 API와 사용자 서버

Cloud → OpenAI compatible 또는 Custom을 선택한다. 신뢰하는 HTTPS 서버의 API 기본 경로(필요하면 /v1 포함)를 입력한다. Bearer 또는 인증 없음 중 해당 방식을 선택해 저장한다. 연결을 승인하면 GET /models로 ID를 조회한다. POST /chat/completions 및 JSON 또는 SSE 채팅 응답 규약을 요구한다. 임의의 JavaScript나 사용자 지정 인증 스크립트를 실행할 수 없다.

테스트용 HTTP는 127.0.0.1의 명시적 포트만 허용하며 외부 전송 승인과 예산 정책을 동일하게 적용한다. 내장 Ollama와 별도이다. URL에 키, 질의 문자열, 내부망 주소를 사용하지 않는다. 리디렉션이나 IPv6 전용 서버, 서로 다른 응답 형식은 지원하지 않는다.
