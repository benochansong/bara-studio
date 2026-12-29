# 28 · 음성 인식 검증 보고서

## 결과와 실행

프로젝트 루트의 START_BARA_STUDIO.bat 또는 npm run dev로 실행합니다. 오디오 → 음성 인식, 자동 자막 생성, 내레이션 검토 또는 AI 디렉터를 엽니다. [설치와 모델 관리](WHISPER_INSTALLATION.md) · [엔진](SPEECH_RECOGNITION.md) · [영어 화면](../verification/speech/Transcript.png) · [한국어 화면](../verification/speech/Korean.png)

이 PC에서는 별도 설치가 필요 없습니다. uv 0.14.0으로 CPython 3.12.16 전용 환경을 만들었습니다. faster-whisper 1.2.1, CTranslate2 4.9.5, ONNX Runtime 1.32.0, psutil 7.2.2, PyAV 19.1.0과 의존성을 설치했습니다. 다국어 Small 가중치 483,546,902바이트의 SHA-256은 3e305921506d8872816023e4c273e75d2419fb89b24da97b4fe7bce14170d671입니다. 모델과 Python은 Git 대상에서 제외합니다. CPU의 float32, int8이 감지됐으며 실제 인식은 int8입니다. NVIDIA 장치 1개를 감지했으나 cuBLAS 12가 확인되지 않아 CUDA를 비활성화했습니다.

## 실제 모델과 영상

- [프로젝트](../test-output/BARA_SPEECH_RECOGNITION_DEMO/BARA_SPEECH_RECOGNITION_DEMO.barastudio) · [MP4](../test-output/BARA_SPEECH_RECOGNITION_DEMO/Exports/BARA_SPEECH_RECOGNITION_DEMO.mp4) · [SRT](../test-output/BARA_SPEECH_RECOGNITION_DEMO/Exports/Transcript.srt) · [WebVTT](../test-output/BARA_SPEECH_RECOGNITION_DEMO/Exports/Transcript.vtt)
- Heami로 합성한 대본 11문장을 A1에 배치하고 믹서와 FFmpeg로 추출했습니다. Small이 반환한 4구간을 문장 부호와 발화 간격으로 나누어 S1에 자막 10개를 만들었습니다. 5천만 원을 5,000만 원으로 직접 고친 자막과 원문이 저장·복원 후 분리되어 있음을 확인했습니다.
- [대본 비교](../test-output/BARA_SPEECH_RECOGNITION_DEMO/Reports/Comparison.json)에서 첫 두 문장이 한 구간으로 인식됐습니다. 인접 원문 결합 매칭을 추가한 후 금액, 날짜, CPU와 GPU를 포함한 10구간이 정규화 후 일치했습니다. 인사말 구간은 평균 단어 확률 약 0.57로 청취가 필요합니다. 문자 정확도나 실제 발음 청취 판정과 구분합니다.
- 전체 디코딩에서 1920×1080 30 fps H.264 1,189프레임, 39.633초, 48 kHz 스테레오 AAC, -21.6 LUFS, -7.6 dBTP를 확인했습니다. 모델의 자막 시작과 프레임 간 최대 차이는 800샘플(0.5프레임)입니다. [실제 미리보기 비교](../verification/speech/comparison.json)는 시작·중간·마지막·직후의 40프레임을 320×180으로 비교했습니다. RGB 평균 절대차의 최댓값은 전체 3 미만, 하단 1/3은 3.4 미만입니다.
- [3분 프로젝트](../test-output/BARA_SPEECH_SHORT/BARA_SPEECH_SHORT.barastudio)는 3분으로 잘라 추출한 기존 한국어 영상의 실제 음성으로 자동 감지 ko 0.988, 단어 214개, 자막 38개를 저장했습니다. 별도 영어 10.51초에서 en 0.995, 단어 24개를 확인했습니다. [20분 프로젝트](../test-output/BARA_SPEECH_LONG/BARA_SPEECH_LONG.barastudio)는 기존 한국어 장문 첫 1,200초로 36,000프레임, 모델 구간 185개, 정리된 문장 183개, 단어 1,738개, 자막 286개를 복원했습니다. 이 두 프로젝트는 음성과 타이밍 검증용입니다.

|실제 입력|추출 초|워커 벽시계 초|모델 로드 초|CPU 누적 초|워커 최대 메모리 MiB|벽시계 RTF|
|---|---:|---:|---:|---:|---:|---:|
|3분|1.469|23.375|0.593|113.97|715|0.130|
|20분 재개, 캐시 1/20|1.469|119.407|0.781|678.27|715|0.100|
|20분 재사용, 20/20|동일 PCM|2.140|0|0.81|76|0.0018|
|영어|1.281|5.313|0.750|16.91|714|0.505|

첫 60초 청크 완료 후 프로세스를 중단하고 재시작했습니다. 재개 측정에는 중단 전 실행 시간이 포함되지 않습니다. 제시한 벽시계는 PCM 추출 후 Python 프로세스 실행 기준입니다. 워커 메모리는 Windows peak working set입니다. 전체 시스템 및 GPU 최고 점유율은 측정하지 않았습니다.

## 검증과 제한

- 타입, 린트, 프로덕션 빌드, 개발 실행, 전체 단위 검사 34파일 2,040개 통과 및 QSV 환경 1개 제외. 고정 입력 17개, Python 4개와 실제 생성 및 렌더·복원 4개를 구분했습니다. Electron에서 실제 재인식, 문장 수정 및 Undo/Redo, 자막 승인, 한국어 전환, MP4 프레임 비교를 확인했습니다. 초기 언어 선택기 중복은 설정 창 범위로 좁혔습니다.
- 자동 화자 분리 모델은 설치하지 않았습니다. 수동 화자와 색상, 집계, 필터 및 병합을 사용합니다. 캐시를 사용하는 재시작 시에도 소스를 다시 추출합니다. 겹침 경계와 무음, 남녀·다화자, 잡음 및 고유명사에 대한 인식 정확도를 보장하지 않습니다. 수동 교정 문장은 강조를 끕니다. 단어별 자동 분할은 일부 복합어나 붙여 쓰기에서 검토가 필요합니다. 다른 모델 다운로드, 실패 중 전송 복구, CUDA·VRAM 고갈, 외부 PC 이전, 1시간 전체 인식은 실기 검증에서 제외했습니다.
- 다음 단계에서는 ID와 초 단위 발화 시각, 테이크 연결과 자막 원본 ID를 활용합니다. 원본 인식 시각 및 편집 시각을 따로 유지합니다.

추가 통합 검사에서 MP4, MOV, MKV, AVI, WebM, MP3, WAV, AAC, FLAC, M4A, OGG의 실제 변환과 16 kHz/16비트/모노 헤더를 확인했습니다. 무음 입력, 오디오 스트림 없음, 취소 후 프로세스 종료, 동일 입력 캐시 적중과 시간 매핑 변경 시 무효화도 통과했습니다.

## 신규 파일

- `src/main/speech/extract.ts`
- `src/main/speech/models.ts`
- `src/main/speech/runtime.ts`
- `src/main/speech/service.ts`
- `src/shared/speech/captions.ts`
- `src/shared/speech/compare.ts`
- `src/shared/speech/ipc.ts`
- `src/shared/speech/model.ts`
- `src/shared/speech/provider.ts`
- `src/shared/speech/transcript.ts`
- `src/renderer/src/speech/Editor.tsx`
- `src/renderer/src/speech/jobs.ts`
- `src/renderer/src/speech/Output.tsx`
- `src/renderer/src/speech/Settings.tsx`
- `src/renderer/src/speech/speech.css`
- `src/renderer/src/speech/Workspace.tsx`
- `tests/asrFiles.test.ts`
- `tests/asrGenerate.test.ts`
- `tests/asrRender.test.ts`
- `tests/e2e/speech.spec.ts`
- `tests/fixtures/industry.ts`
- `tests/unit/speech.test.ts`
- `docs/AUTOMATIC_SUBTITLES.md`
- `docs/NARRATION_VERIFICATION.md`
- `docs/SPEECH_RECOGNITION.md`
- `docs/SPEECH_TEST_REPORT.md`
- `docs/WHISPER_INSTALLATION.md`
- `python/speech/benchmark.py`
- `python/speech/models.py`
- `python/speech/requirements.txt`
- `python/speech/test_worker.py`
- `python/speech/transcribe.py`
- `python/speech/worker.py`

## 수정 파일

- `.gitignore`
- `THIRD_PARTY_NOTICES.md`
- `README.md`
- `src/main/index.ts`
- `src/preload/index.ts`
- `src/shared/bridge.ts`
- `src/shared/project.ts`
- `src/main/services/files.ts`
- `src/shared/audio/ipc.ts`
- `src/shared/subtitles/segment.ts`
- `src/renderer/src/features/commands.ts`
- `src/renderer/src/i18n/en.json`
- `src/renderer/src/i18n/ko.json`
- `src/renderer/src/subtitles/Auto.tsx`
- `src/renderer/src/tts/Workspace.tsx`
- `src/renderer/src/components/layout/Chrome.module.css`
- `src/renderer/src/components/layout/Workspaces.tsx`
- `tests/fixtures/verifySpeech.mjs`
- `docs/DEVELOPMENT_LOG.md`
- `docs/PROJECT_FORMAT.md`
- `docs/ROADMAP.md`
- `docs/SHORTCUTS.md`
- `docs/SPEECH_PROVIDER.md`
- `docs/USER_GUIDE_KO.md`
