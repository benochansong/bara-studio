# Anthropic Claude

Cloud → Anthropic → Enabled → Save connection. 키를 등록하고 [Models](https://platform.claude.com/docs/en/api/models/list) 조회를 승인한 뒤 ID를 고르고 [요금](https://platform.claude.com/docs/en/about-claude/pricing)을 확인한다. Main에서 x-api-key와 [anthropic-version](https://platform.claude.com/docs/en/api/versioning) 2023-06-01을 사용한다.

[Messages](https://platform.claude.com/docs/en/api/messages/create)의 /v1/messages에 system과 대화 내역을 분리해 전송한다. [SSE](https://platform.claude.com/docs/en/build-with-claude/streaming) 조각에서 텍스트·중지·사용량을 처리한다. [구조화 결과](https://platform.claude.com/docs/en/build-with-claude/structured-outputs) 지원 모델만 해당 설정을 켠다. 요청 거절 시 모델별 샘플링 및 스키마 제약을 먼저 확인한다.
