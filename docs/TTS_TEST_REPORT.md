# 26단계 음성 합성 검증

## 구현 및 동작 환경 · 1, 4–13

- [엔진](TTS_ENGINE.md), [공급자](TTS_PROVIDER.md), [모델](TTS_MODEL_MANAGER.md) 및 [편집기](NARRATION_EDITOR.md)에 구조와 설정을 기록했습니다. Windows System.Speech에서 CPU로 동작한 데스크톱 음성은 2개입니다. Heami ko-KR와 Zira en-US의 출력은 각각 22,050Hz입니다. 발화와 미리듣기에 외부 API 호출료가 없습니다.
- Piper 모델 및 CUDA·DirectML 추론 환경은 확인되지 않았습니다. Python 가상환경, 모델 다운로드, 유료 요청 및 대본 전송을 실행하지 않았습니다. GPU 가속을 주장하지 않습니다. Azure는 사용자 지역과 키로 활성화하는 세션 전용 코드입니다. 상업 사용은 각 음성 라이선스 확인이 필요합니다.
- [Azure REST](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/rest-text-to-speech)와 [Piper CLI](https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/CLI.md)를 참고했습니다. 사용자 지정 서버와 다른 유료 공급자는 연결하지 않았습니다.

## 실제 신호와 산출물 · 7–8, 14–27

저장소의 `test-output/BARA_AI_NARRATION_DEMO`와 `test-output/BARA_TTS_LONGFORM_TEST`에서 각 폴더와 같은 이름의 .barastudio를 엽니다. 원본은 덮어쓰지 않았습니다. 각 프로젝트 자체의 Speech 폴더는 실제 문장별 원본 변환 WAV 및 처리 WAV입니다. Exports 폴더의 새 파일은 다음과 같습니다.

| 파일 | 내용 | 초 | 통합 LUFS | 피크 dBTP |
| --- | --- | ---: | ---: | ---: |
| Korean_Narration.wav, Speaker_01.wav | 예문 8개, 9문장 | 39.663 | -21.3 | -4.6 |
| English_Narration.wav, Speaker_02.wav | 3문장, 속도 1.05 | 10.514 | -20.0 | -3.1 |
| Bilingual.wav | 두 화자 연결 | 50.176 | -21.0 | -3.1 |
| Narration_Full.wav | 산업기술 7개 장, 후처리 전 | 154.851 | -21.3 | -3.6 |
| Narration_Processed.wav | Natural, 속도 0.84 | 182.313 | -21.1 | -4.2 |
| BARA_AI_NARRATION_DEMO.mp4 | 1920×1080 30fps H.264, AAC 48kHz 스테레오 | 182.333 | -21.0 | -7.3 |
| 장시간 Narration_Full.wav, Narration_Processed.wav | Original 10장 60문단 260문장 | 1375.339 | -21.7 | -3.9 |

- 데모 원고 31문장은 약 112.9초, 긴 반복 실습 원고 260문장은 283.2초에 처리했습니다. 긴 원고에서 125건을 캐시로 재사용했습니다. 문장 간 휴식은 출력에 이미 있는 저레벨 구간을 고려합니다. 57번 변경·이전 결과 복원, 생성 중단·재개, 없는 음성 거부 및 재시도, 영어 교체를 검사했습니다. 별도의 예문 세트의 두 화자 연결을 시험했습니다.
- Node 생성 프로세스 CPU user/system은 데모 1.468/31.937초, 장시간 3.468/80.641초입니다. 같은 프로세스의 최대 RSS는 170,396 KiB입니다. 별도 SAPI 및 FFmpeg 프로세스는 이 값에 포함되지 않습니다.
- 20단계 배경 카드 사본에 24단계 음악·효과음·환경음을 사용했습니다. 31개 내레이션 클립에 31개 자동 믹스 구간을 반영했습니다. 데모 8,751,024샘플 및 장시간 66,016,252샘플은 마지막 위치와 일치했습니다. 자막 시작 최대 반올림 오차는 738 및 797샘플입니다. 단어 단위 인식 결과는 없습니다.
- 두 프로젝트에 Exports/Narration_Subtitles.srt 및 .vtt, Reports/Narration_Segment_Timing.json, TTS_Generation_Report.json, Decoded.json이 있습니다. 테스트는 실제 Windows 음성을 사용합니다. tests/fixtures/verifySpeech.mjs로 FFprobe 스트림과 전체 디코딩, 샘플 수, RMS, 피크, 무음, EBU R128을 검사했습니다. 표시한 파일에 클리핑과 빈 PCM은 없었습니다. 사람의 발음 품질 평가는 남아 있습니다.
- [캐시](TTS_CACHE.md)와 별개로 생성 파일을 보존합니다. [비용](TTS_COST_MANAGER.md)은 로컬 API 비용 0, Azure는 사용자가 입력한 요율과 세션 한도로 계산합니다. 실제 월 청구 금액은 미연결입니다.

## 검사와 제한 · 28–35

- 전용 Vitest 14건, SAPI 예문 및 두 원고 생성, 기존 RenderPlan의 MP4, Electron UI 한영 전환, WAV 저장, 적용·Undo·Redo 및 저장 파일 디코딩을 통과했습니다. 스크린샷은 verification/tts입니다. 타입 검사, 변경분 ESLint와 별도 출력 디렉터리 빌드를 통과했습니다. 전체 회귀는 개발 로그를 참조하세요.
- 첫 시도에서 설치 음성의 rate=0과 사용자 속도가 충돌해 원본 샘플레이트를 별도 필드로 분리했습니다. 이전 버전 복원은 해당 설정의 화자만 연결합니다.
- 제약은 [배치](NARRATION_PLAN.md)에 정리했습니다. 문장·화자 트랙, 이미지 시간 맞춤을 구현했습니다. 자동 영상 리타이밍, 단어별 시각 및 강조, 광범위한 SSML, 모델 감정 및 신경망 합성은 미검증 또는 미지원입니다. 전역 프로필, 월별 청구, 여러 로컬 모델의 영구 관리, 최근 음성 정렬과 대규모 세션 자동 복구는 제한됩니다. 중단 시 저장된 프로젝트의 미생성 및 변경을 이용합니다. 실제 확인한 단독 오디오 포맷은 48kHz 24비트 WAV입니다.
- 실행은 저장소의 START_BARA_STUDIO.bat 또는 의존성 설치 후 npm run dev입니다. [Windows 설정](LOCAL_TTS.md)과 [한국어 안내](NARRATION_EDITOR.md)를 참고하세요. 이 PC의 로컬 경로는 별도 가입이나 추가 설치가 필요 없습니다. 발음용 문자열·원문·버전과 캐시 식별자가 27단계 연결점입니다.

## 신규 파일

- `src/main/tts/audio.ts`
- `src/main/tts/engine.ts`
- `src/main/tts/provider.ts`
- `src/main/tts/providers.ts`
- `src/main/tts/service.ts`
- `src/shared/tts/ipc.ts`
- `src/shared/tts/model.ts`
- `src/shared/tts/plan.ts`
- `src/shared/tts/script.ts`
- `src/renderer/src/tts/jobs.ts`
- `src/renderer/src/tts/Library.tsx`
- `src/renderer/src/tts/Output.tsx`
- `src/renderer/src/tts/Player.tsx`
- `src/renderer/src/tts/voice.css`
- `src/renderer/src/tts/Workspace.tsx`
- `tests/ttsGenerate.test.ts`
- `tests/ttsRender.test.ts`
- `tests/ttsRun.ts`
- `tests/ttsSample.test.ts`
- `tests/e2e/tts.spec.ts`
- `tests/fixtures/narration.ts`
- `tests/fixtures/verifySpeech.mjs`
- `tests/unit/tts.test.ts`
- `docs/CLOUD_TTS.md`
- `docs/LOCAL_TTS.md`
- `docs/NARRATION_EDITOR.md`
- `docs/NARRATION_PLAN.md`
- `docs/SCRIPT_SEGMENTATION.md`
- `docs/SPEECH_TIMING.md`
- `docs/TTS_CACHE.md`
- `docs/TTS_COST_MANAGER.md`
- `docs/TTS_ENGINE.md`
- `docs/TTS_MODEL_MANAGER.md`
- `docs/TTS_PROVIDER.md`
- `docs/TTS_TEST_REPORT.md`
- `docs/VOICE_LIBRARY.md`

## 수정 파일

- `README.md`
- `src/main/index.ts`
- `src/preload/index.ts`
- `src/shared/bridge.ts`
- `src/shared/project.ts`
- `src/shared/duck/model.ts`
- `src/renderer/src/audio/Sources.tsx`
- `src/renderer/src/components/layout/Workspaces.tsx`
- `docs/DEVELOPMENT_LOG.md`
- `docs/ROADMAP.md`
- `docs/SHORTCUTS.md`
- `docs/USER_GUIDE_KO.md`
