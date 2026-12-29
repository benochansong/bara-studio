# 27단계 한국어 내레이션 시험 보고서

## 1–4 · 구현 및 구조

[한국어 내레이션](KOREAN_NARRATION.md)에서 원문·발음·표시 문장과 연결 범위를 따로 저장합니다. 문자열 분석과 [발음 계획](PRONUNCIATION_PLAN.md)은 공용 모듈에서 실행합니다. React 편집기는 Worker의 제안을 검토하고 적용을 선택하면 프로젝트 이력에 반영합니다. 파일과 음성 엔진은 Main에서만 다룹니다. 생성과 실제 배치는 별도로 승인합니다. 마지막에 신규 및 수정 파일을 구분했습니다. Git 최초 커밋 전이어서 26단계 완료 시점의 워크스페이스 파일 목록·수정 시각을 기준으로 정리했습니다.

## 5–8 · 원문과 변환 결과

실제 15문장 발음 시험에서 발화 지시를 제외한 변환 결과입니다. 혼동하기 쉬운 ‘번’은 번호와 횟수를 따로 확인했습니다.

| 원문 | 적용 후 |
| --- | --- |
| 2027년 | 이천이십칠 년 |
| 연봉 1억 2,500만 원 | 연봉 일억 이천오백만 원 |
| 월급 750만 원 | 월급 칠백오십만 원 |
| 220V / 15kW | 이백이십 볼트 / 십오 킬로와트 |
| 하루 8시간 / 3개월 | 하루 여덟 시간 / 삼 개월 |
| 25.5% / -3.2% | 이십오 점 오 퍼센트 / 마이너스 삼 점 이 퍼센트 |
| AI와 GPU | 에이아이와 지피유 |
| 3번 장비를 이용해 3번 반복합니다 | 삼 번 장비를 이용해 세 번 반복합니다 |
| Python과 Linux | 파이썬과 리눅스 |
| BARA STUDIO와 BARA CANVAS | 바라 스튜디오와 바라 캔버스 |
| Joby Aviation과 Archer Aviation | 조비 에비에이션과 아처 에비에이션 |
| NASDAQ과 KOSPI | 나스닥과 코스피 |
| -10°C에서 25°C까지 | 영하 십 도에서 섭씨 이십오 도까지 |
| 1920x1080 / 30FPS | 천구백이십 곱하기 천팔십 / 삼십 에프피에스 |

산업안전기사·전기기사 등 한글 원문을 유지하는 용어도 검토 대상으로 분류합니다. 1억 2,500만 원은 125000000 원, -8.25%는 부호 포함 -8.25 %, 15kW는 15 kW로 별도 검사했습니다. [수치](KOREAN_NUMBER_READING.md)와 [단위](KOREAN_UNIT_READING.md)의 예외를 참고하세요.

## 9–12 · 사전과 음운

| 분류 | 고유 표제어 | 단독 기대 문자열 일치 | 그 외 후보 |
| --- | ---: | ---: | ---: |
| 수량 | 129 | 0 | 129 |
| 단위 | 120 | 0 | 120 |
| 컴퓨터·AI | 115 | 36 | 79 |
| 산업 | 120 | 7 | 113 |
| 경제·금융 | 119 | 19 | 100 |
| 기업·브랜드 | 111 | 25 | 86 |
| 합계 | 714 | 87 | 627 |

위 87건은 표제어가 시험 입력과 정확히 같고 기대 출력과 실제 출력이 일치한 경우입니다. 수량과 단위는 숫자를 붙인 별도의 문맥 시험을 사용했습니다. 반복 숫자 조합은 사전 항목 수에 포함하지 않았습니다. 전문 청취 검수를 완료한 사전 항목은 0건입니다. 원자료는 verification/korean의 Scale.json, Base_Readings.json 및 CSV입니다.

[사용자 사전](KOREAN_DICTIONARY.md)은 범위·우선순위·대소문자·문맥·부분 일치·후보, 중복과 충돌 비교, JSON/CSV/TXT를 지원합니다. 앱에서 AI를 인공지능으로 등록하고 해당 문장만 찾는 기능과 전체 분석을 비교했습니다. 변경 전후 표제어 색인을 사용해 이름 변경과 삭제를 처리합니다. [음운 참고](KOREAN_PRONUNCIATION.md)는 음절 기반 규칙의 일부만 지원합니다. 자연어 TTS에 음운 표기를 중복 입력하지 않습니다.

## 13–16 · 분할, 휴식 및 미리듣기

- 요청 예문 15개는 15문장, 7장 데모는 33문장, 8장 장문은 208문장입니다. 괄호와 중첩 인용, 조합형 한글과 문자 위치를 검사했습니다.
- 금액·퍼센트 앞에 400ms를 넣었습니다. BARA STUDIO 첫 등장 직전에 160ms를 추가한 뒤 그 문장만 합성했습니다. [30종 스타일](KOREAN_PROSODY.md)은 속도와 간격·처리 프로필의 조합입니다. 단어 강조는 앞 250ms, 뒤 150ms의 [휴식](KOREAN_PAUSE.md)으로 만듭니다.
- Windows Microsoft Heami Desktop의 원문과 교정문을 A/B로 생성했습니다. 일부 발화를 실제로 들어 보았습니다. 장비 번호가 ‘세 번’에서 ‘삼 번’으로 바뀌며 횟수는 ‘세 번’으로 유지됩니다. 연봉 예시는 두 음성 모두 동일 금액으로 들리며 교정본에서 금액 앞에 간격이 있습니다. 비율 문장의 음수와 소수부도 표본으로 확인했습니다. [약 11초 음성 비교](../verification/korean/Example_AB.wav)는 원문 재생 후 교정문이 나옵니다.
- Text Normalization Verified, Audio Generated, Audio Signal Verified에 해당하는 범위는 아래와 같습니다. 전체 발음, 전문용어의 선호 발음과 자연스러움은 **Listening Review Required**입니다. 사람의 전체 검수나 인식 정확도 측정은 수행하지 않았습니다.

## 17–23 · 생성 파일과 동기화

세 프로젝트 모두 저장소 test-output 아래에 실제로 생성했습니다. 각 폴더 안의 같은 이름 .barastudio를 엽니다. 각 프로젝트를 옮길 때 Speech와 Media 하위 폴더도 함께 옮깁니다. 새 프로필은 폴더별 읽기 승인 창이 열릴 수 있습니다. 자산 참조와 연결된 WAV의 이름, 형식, 크기, 수정 시각과 경로를 확인한 뒤 승인된 파일만 엽니다.

| 폴더와 프로젝트 | Exports 안의 결과 | 길이(초) | LUFS | dBTP |
| --- | --- | ---: | ---: | ---: |
| [BARA_KOREAN_PRONUNCIATION_TEST](../test-output/BARA_KOREAN_PRONUNCIATION_TEST/BARA_KOREAN_PRONUNCIATION_TEST.barastudio) | Korean_Narration_Original.wav | 76.723 | −21.0 | −3.7 |
| 동일 | Korean_Narration_Corrected.wav, Korean_Pronunciation_Test.wav | 77.948 | −21.2 | −3.7 |
| [BARA_KOREAN_NARRATION_DEMO](../test-output/BARA_KOREAN_NARRATION_DEMO/BARA_KOREAN_NARRATION_DEMO.barastudio) | Korean_Narration_Full.wav | 183.943 | −21.0 | −4.4 |
| 동일 | [BARA_KOREAN_NARRATION_DEMO.mp4](../test-output/BARA_KOREAN_NARRATION_DEMO/Exports/BARA_KOREAN_NARRATION_DEMO.mp4) | 183.967 | −21.0 | −7.3 |
| [BARA_KOREAN_LONGFORM_TEST](../test-output/BARA_KOREAN_LONGFORM_TEST/BARA_KOREAN_LONGFORM_TEST.barastudio) | Korean_Narration_Full.wav | 1362.783 | −21.0 | −3.7 |

- 각 Exports에 Korean_Subtitles.srt, Korean_Subtitles.vtt, Pronunciation_Dictionary.json, Pronunciation_Dictionary.csv가 있습니다. 사전 파일은 데모에 등록한 프로젝트 규칙입니다. 기본 714항목은 별도 검증 폴더에 있습니다.
- 각 Reports에 Pronunciation_Report.json, Pronunciation_Review.txt, PronunciationPlan.json, Pronunciation_Validation.json, Decoded.json을 저장했습니다. [15문장 대조표](../test-output/BARA_KOREAN_PRONUNCIATION_TEST/Reports/Pronunciation_Validation.json)에는 원문·발음·표시문·규칙·대안·수치·경고·음성 경로·시간이 있습니다. 원문 비교용 음성은 별도 WAV로 보존하고 프로젝트에는 연결된 테이크만 넣었습니다.
- WAV는 48kHz 24비트 모노입니다. 영상은 ‘미래를 준비하는 5가지 산업 기술 분야’ 7장, 1920×1080, 30fps, H.264 5,519프레임, AAC 48kHz 스테레오입니다. 가상 실습 수치임을 명시했습니다. 배경음·환경음·효과음·33개 발화 구간의 자동 믹스와 원문 자막을 포함하며 기존 RenderPlan을 통해 출력했습니다.
- 15·33·208문장의 최종 합성 결과는 각각 3,741,505 / 8,829,261 / 65,413,606샘플입니다. 단어 재생성은 해당 문장만 교체했습니다. 프로젝트별 한 문장의 활성 테이크만 변경되고 나머지 ID는 유지됐습니다. 재분석 시 추가 변경은 0건입니다.
- 전체 256문장에서 저장된 원문과 자막, 토큰 대응, 수치 누락 경고, 활성 테이크와 출력 PCM의 바이트 일치, 지정 공백의 무음, 경계의 샘플 불연속을 확인했습니다. 모든 경계의 신호 차이는 0이고 신호 경고와 클리핑은 없었습니다. 자막 시작 오차 최대치는 778 / 782 / 799샘플로 30fps의 반 프레임 이내입니다. 단어별 위치는 Estimated입니다.
- tests/fixtures/readings.json의 고유 입력 601개를 기대 결과와 대조했습니다. 숫자와 순위 조합도 포함합니다. 한국어 전용 613건과 TTS 14건 모두 통과했습니다. tests/koVerify.test.ts의 저장본 검증 3건을 별도로 통과했습니다.

## 24 · 실행 시간 및 메모리

| 측정 | 문장 | 분석 ms | 경과 초 | CPU 사용자/시스템 초 | 최대 RSS KiB |
| --- | ---: | ---: | ---: | ---: | ---: |
| 예문 원문·교정 | 15 | 4.33 | 67.22 | 0.67 / 18.77 | 167476 |
| 데모 | 33 | 12.60 | 130.66 | 1.03 / 36.53 | 167476 |
| 장문 1차 음성 출력 | 208 | 8.67 | 135.91 | 3.31 / 38.47 | 204064 |
| 장문 재검사 | 208 | 36.63 | 27.13 | 5.05 / 5.91 | 198272 |
| 합성 없이 사용자 규칙 1만 개 | 1000 | 179.80 | 0.290 | 0.344 / 0.063 | 218680 |

CPU와 메모리는 Node 시험 프로세스 기준으로 자식 합성기와 FFmpeg는 제외합니다. 경과 시간에는 분할·파일 작업과 캐시 조회가 포함되며 영상 렌더는 별도입니다. 장문은 반복이 있는 기술 교육 연습 대본으로 첫 실행 148문장, 재검사 203문장이 캐시에 적중했습니다. 1,000문장 시험은 합성하지 않은 인공 부하이고 적용 후 직렬화 크기는 4,800,853바이트입니다. 60분 음성 생성은 미측정입니다.

## 25–26 · 검증과 수정

- 최초 장문 시험은 음성 생성 후 배치 검증에서 실패했습니다. 같은 문장을 재사용할 때 발생한 토큰 참조 공유를 수정해 개별 휴식 변경을 격리하고 재시험했습니다. 원본 WAV는 재검사에서 모든 활성 테이크와 샘플 단위로 일치했습니다.
- 괄호 안 종결 부호로 문장이 잘리는 문제, 문장 사전 변경 후 기존 읽기가 고정되는 문제, 원문 수치가 사용자 지정 발음에서 사라지는 사례를 검사했습니다. 긴 사전과 검토 목록의 행 제한을 가상 스크롤로 교체하고 변경 전후 사전 색인을 추가했습니다.
- 초기 장문 앱 열기에서는 별도 Speech 폴더의 음성이 오프라인 처리됐습니다. Main의 명시적 접근 승인을 추가했습니다. 새 프로필에서 연결된 418개 WAV를 승인하고 208문장 및 기존 발음 복원과 파일 불변성을 확인했습니다. [한국어 UI](../verification/korean/Korean.png), [장문 복원](../verification/korean/Longform.png), [렌더 예시](../verification/korean/Frame.png)를 참조하세요.

## 27–31 · 한계와 재현 방법

- 발음과 수치 검사는 규칙 기반입니다. 모든 비표준 표기, 수학적 등가성, 문맥별 예외, 완전한 형태소 분석과 음소 입력은 지원하지 않습니다. 억양 곡선·감정 합성, 실제 단어별 시각, 자동 영상 길이 변경도 미지원입니다. 전역 사전 편집은 프로젝트 Undo에서 제외됩니다.
- 이 PC는 Windows Heami의 실제 합성을 확인했습니다. 음성 원본은 22,050Hz입니다. 별도 로컬 신경망 추론·GPU, Azure 유료 요청과 Piper 모델은 실행하지 않았습니다. 시스템 한글 IME의 모든 후보 선택 및 조합 입력 경로도 검증하지 않았습니다.
- **오디오 → AI Voice → Heami 선택 → 대본 분할 → 한국어 발음 교정 → 전체 분석 → A/B → 발음 적용** 순으로 확인합니다. 단어별 후보 또는 휴식을 정한 후 미생성·변경 문장을 생성하고 자막과 함께 타임라인에 배치합니다. [상세 안내](KOREAN_NARRATION.md)
- Windows 데스크톱 한국어 SAPI 음성과 FFmpeg가 있으면 로컬 경로를 사용합니다. 이 PC에서는 추가 설치가 필요 없었습니다. 기타 공급자의 요건은 [26단계](TTS_TEST_REPORT.md)에 있습니다.
- 28단계에서는 [계획과 타이밍 정보](PRONUNCIATION_PLAN.md)에 보존한 테이크 ID와 토큰 범위를 Whisper 인식 구간에 연결할 수 있습니다. 현 단계에서 Whisper를 실행하거나 인식 결과로 발음을 검증하지 않았습니다.
## 최종 회귀 확인

타입, 린트, 빌드 및 실행을 확인했습니다. 전체 단위 검사 2,023개 통과, 하드웨어 QSV 1개 제외. 256문장 배치 검사 3개와 실제 발음 편집·장문 복원·음성 생성 UI 3개 통과. 완성된 장문 길이를 실측값으로 표시하고 정상 PCM 헤더를 직접 검사해 반복 프로브 비용을 줄였습니다. 알 수 없는 형식은 기존 경로로 처리합니다.

기존 UI 일괄 재검사에서 30개 중 28개가 통과했습니다. 나머지 두 영상 비교는 프로세스 기동 누적으로 240초를 초과했습니다. 미리보기 이미지를 인프로세스로 읽도록 바꾸고 실제 출력은 FFmpeg로 읽어 자막 72·타이틀 96프레임 및 오디오 편집 화면을 다시 검증했습니다. 세 건 모두 통과했습니다. 저속 Windows 실행 대기 설정은 시험용입니다. 모든 E2E를 단일 실행으로 통과한 결과가 아닙니다.

## 신규 파일

- `src/main/korean/files.ts`
- `src/shared/korean/analyze.ts`
- `src/shared/korean/bank.ts`
- `src/shared/korean/dictionary.ts`
- `src/shared/korean/model.ts`
- `src/shared/korean/numbers.ts`
- `src/shared/korean/phonetic.ts`
- `src/shared/korean/plan.ts`
- `src/shared/korean/prosody.ts`
- `src/shared/korean/quality.ts`
- `src/shared/korean/segment.ts`
- `src/renderer/src/korean/analysis.worker.ts`
- `src/renderer/src/korean/Dictionary.tsx`
- `src/renderer/src/korean/ko.css`
- `src/renderer/src/korean/Panel.tsx`
- `src/renderer/src/korean/Results.tsx`
- `tests/koCheck.test.ts`
- `tests/koreanRender.test.ts`
- `tests/koreanSpeech.test.ts`
- `tests/koVerify.test.ts`
- `tests/renderNarration.ts`
- `tests/e2e/korean.spec.ts`
- `tests/e2e/rgb.ts`
- `tests/fixtures/ko.ts`
- `tests/fixtures/koCards.ts`
- `tests/fixtures/readings.json`
- `tests/unit/korean.test.ts`
- `tests/unit/pcmWave.test.ts`
- `docs/KOREAN_DICTIONARY.md`
- `docs/KOREAN_NARRATION.md`
- `docs/KOREAN_NORMALIZATION.md`
- `docs/KOREAN_NUMBER_READING.md`
- `docs/KOREAN_PAUSE.md`
- `docs/KOREAN_PRONUNCIATION.md`
- `docs/KOREAN_PROSODY.md`
- `docs/KOREAN_TTS_TEST_REPORT.md`
- `docs/KOREAN_UNIT_READING.md`
- `docs/PRONUNCIATION_PLAN.md`

## 수정 파일

- `README.md`
- `src/main/audio/service.ts`
- `src/main/audio/wav.ts`
- `src/main/media/session.ts`
- `src/main/services/files.ts`
- `src/main/services/projects.ts`
- `src/main/tts/service.ts`
- `src/shared/tts/ipc.ts`
- `src/shared/tts/model.ts`
- `src/shared/tts/plan.ts`
- `src/shared/tts/script.ts`
- `src/renderer/src/tts/jobs.ts`
- `src/renderer/src/tts/Player.tsx`
- `src/renderer/src/tts/Workspace.tsx`
- `tests/ttsRender.test.ts`
- `tests/e2e/animation.spec.ts`
- `tests/e2e/editing.spec.ts`
- `tests/e2e/helpers.ts`
- `tests/e2e/subtitles.spec.ts`
- `tests/e2e/titles.spec.ts`
- `tests/e2e/transform.spec.ts`
- `tests/e2e/transitions.spec.ts`
- `docs/DEVELOPMENT_LOG.md`
- `docs/ROADMAP.md`
- `docs/SHORTCUTS.md`
- `docs/USER_GUIDE_KO.md`

- `playwright.config.ts`
- `verification/index.html` (로컬 갤러리)
