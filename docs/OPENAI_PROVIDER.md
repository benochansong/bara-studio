# OpenAI

Cloud → OpenAI → Enabled → Save connection. 본인의 API 키를 등록하고 연결을 승인한다. Main에서 Bearer 인증으로 [모델 목록](https://developers.openai.com/api/reference/resources/models/methods/list)을 조회한다. 선택한 ID가 필요한 출력 방식과 옵션을 지원하는지 확인한다. [요금표](https://developers.openai.com/api/docs/pricing)를 기준으로 직접 단가를 입력한다.

[Responses](https://developers.openai.com/api/docs/quickstart)의 /v1/responses에 instructions, input, max_output_tokens, store=false를 보낸다. [스트리밍](https://developers.openai.com/api/docs/guides/streaming-responses)과 [구조화 결과](https://developers.openai.com/api/docs/guides/structured-outputs)를 선택할 수 있다. 내부 스키마로 재검사한다. store=false가 서비스의 모든 보관을 차단한다고 가정하지 않는다. [임베딩](https://developers.openai.com/api/reference/resources/embeddings/methods/create)은 전용 프로필로, 스트리밍을 끄고 첨부나 대화 없이 단일 입력으로 실행한다.
