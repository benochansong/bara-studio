# 음성 제공자 연동 계약

28단계부터 [로컬 인식](SPEECH_RECOGNITION.md)과 기존 자막 파일 가져오기를 함께 지원합니다. Whisper 선택은 오프라인 인식 편집기를 엽니다.

`src/shared/subtitles/speech.ts`의 SpeechProvider는 getCapabilities, checkAvailability, transcribe, transcribeWithWordTimestamps, detectLanguage, cancel, getProgress를 정의한다. 입력은 자산 ID와 revision, 언어, 모델, 구간 및 단어 시각 요청이다. 결과는 제공자 이름·버전·모델, 문장과 단어의 초 단위 시각, 선택적 화자·신뢰도와 출처를 담는다. 번역과 화자 식별은 별도 인터페이스다.

로컬 제공자는 Main에서 등록된 자산 ID를 검증하고 작업 취소 및 진행률을 전달한다. 모델이 상대 시각을 돌려주면 요청 구간 시작을 정확히 한 번 더한다. 텍스트와 단어 범위를 검증하고 오류 행은 사용자 검토 대상으로 돌린다. 생성 계획을 미리 본 뒤 적용하고 중간에 프로젝트가 변경되면 다시 검증한다.

기존 TTS나 전사 파일은 자동의 JSON을 고르고 실제 자료의 출처를 선택한다. 다음은 구조 설명용 예시다. 시험용 수치를 실제 인식 결과로 취급하지 않는다.

```json
{"segments":[{"start":1,"end":2.4,"text":"산업 기술","speaker":"A","words":[{"word":"산업","start":1,"end":1.55},{"word":"기술","start":1.68,"end":2.4}]}]}
```

문장 텍스트에서 단어가 순서대로 일치해야 한다. 짧은 단어 목록만 있는 경우 루트 words를 한 구간으로 읽을 수 있다. 긴 전사는 segments로 나누고 타이밍 오류와 누락을 먼저 검토한다. 대본만 있다면 추정 시간을 사용한다.
