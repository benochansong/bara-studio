# 음성 합성 엔진

대본에서 실제 소리까지 순서는 Script → shared/tts/script → renderer/tts/jobs → studio:tts → Main의 TTSEngine → 공급자 → FFmpeg → MediaSession입니다. 일반 Windows 음성은 System.Speech를 메모리에 유지하고 한 번에 한 문장만 실행합니다. 삽입은 별도 작업입니다. 구간의 원본/처리본을 미디어로 등록하고 기존 믹서와 RenderPlan을 사용합니다. [조작 순서](NARRATION_EDITOR.md)와 [실측](TTS_TEST_REPORT.md)을 참고하세요.

시퀀스에 선택 필드 `narration` v1을 추가했습니다. 루트 스키마 1은 유지합니다. 없는 필드는 편집을 시작할 때에만 초기화합니다. 기존 앱에서 새 필드를 알지 못하면 다시 저장하면서 사라질 수 있으므로 사본을 사용하세요. take에는 모델 ID, 언어, 설정, 원문, 발음, 생성 시각, 두 미디어 ID, 파형 요약과 샘플 수를 기록합니다. 공급자가 없어도 기존 파일은 일반 WAV로 재생됩니다. 27단계는 입력의 spoken 및 cacheSalt를 사용합니다.
