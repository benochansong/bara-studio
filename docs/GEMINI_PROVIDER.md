# Google Gemini

Cloud → Google Gemini → Enabled → Save connection. [Gemini API 키](https://ai.google.dev/gemini-api/docs/api-key)를 등록하고 [모델 조회](https://ai.google.dev/api/models)를 승인한다. [요금표](https://ai.google.dev/gemini-api/docs/pricing)에서 입력 길이와 미디어 과금 조건을 확인한다. Vertex AI 계정 인증은 지원하지 않는다.

Main에서 x-goog-api-key와 v1beta [generateContent 또는 streamGenerateContent](https://ai.google.dev/api/generate-content)를 이용한다. systemInstruction, contents, generationConfig 및 선택한 PNG를 전송한다. [JSON](https://ai.google.dev/gemini-api/docs/structured-output) 지원을 확인하고 사용한다. 안전 필터나 중단이 발생하면 완성 응답으로 적용하지 않는다.
