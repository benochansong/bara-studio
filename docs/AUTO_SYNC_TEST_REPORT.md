# 29단계 · 음성과 화면 자동 동기화 검증

## 구현 범위

기존 시퀀스, 소스 구간, 자막·카메라·속도·전환·타이틀·오디오 엔진을 사용했습니다. 29단계에 새로 설치한 라이브러리는 없습니다. 앞 단계에서 설치한 [로컬 음성 인식 환경](SPEECH_TEST_REPORT.md), Windows Heami, 프로젝트에 등록된 로컬 음원과 FFmpeg를 사용했습니다. 새 모델 다운로드나 미디어 업로드는 없습니다.

[실행 방법](USER_GUIDE_KO.md#auto-sync) · [설계](AUTO_SYNC_ENGINE.md) · [검사 명령](SYNC_VALIDATION.md) · [미리보기 화면](../verification/index.html#p29)

## 3분 제작 사례

**BARA STUDIO — Auto Sync Production Demo**에서 ‘미래를 바꾸는 5가지 산업 기술’을 다뤘습니다. [음성과 인식문만 있는 프로젝트](../test-output/BARA_AUTO_SYNC_PRODUCTION_DEMO/Before.barastudio), [편집 결과](../test-output/BARA_AUTO_SYNC_PRODUCTION_DEMO/BARA_AUTO_SYNC_PRODUCTION_DEMO.barastudio), [MP4](../test-output/BARA_AUTO_SYNC_PRODUCTION_DEMO/Exports/BARA_AUTO_SYNC_PRODUCTION_DEMO.mp4), [계획](../test-output/BARA_AUTO_SYNC_PRODUCTION_DEMO/Reports/AutoSync.json)을 비교할 수 있습니다.

|장면|목표 초|구간 시작–끝 프레임|실제 초|
|---|---:|---:|---:|
|소개|15|0–516|17.20|
|인공지능|30|516–1431|30.50|
|로봇 자동화|30|1431–2307|29.20|
|차세대 반도체|30|2307–3181|29.13|
|양자컴퓨팅|30|3181–4095|30.47|
|항공 모빌리티|30|4095–4991|29.87|
|정리|15|4991–5414|14.10|

- 48,000 Hz 음성은 8,660,960샘플, 약 180.437초입니다. 목표 5,400프레임보다 14프레임 긴 5,414프레임을 승인했습니다. 마지막 음성을 잘라내지 않아 남은 1,440샘플은 0.9프레임입니다.
- 7문단, 32문장에 맞춰 이미지 7개와 무음 도형 영상 5개를 배치했습니다. 이미지 7개에 기존 카메라 모션을 적용했습니다. 영상 4개는 긴 쪽을 잘랐고 420프레임짜리 로봇 영상은 438프레임에 맞춰 0.958904배로 재생합니다. 빈 화면은 0프레임입니다.
- 전환 5개는 각각 12프레임입니다. 2,307프레임의 전환은 원본 여유가 부족해 컷으로 남기고 경고했습니다. 원본 대본을 기준으로 자막 32개를 만들고 실제 인식 단어 246개 중 표시 문구와 맞는 231개의 시각을 자막 31개에 연결했습니다. 문구와 위치가 맞지 않는 단어에는 강조 시각을 만들지 않았습니다.
- 키워드의 반복 출현을 구분해 V4에 제목 10개를 만들고 A3에 Digital Pop 10개를 배치했습니다. 사용 허용한 Calm Documentary 반복으로 A2에 8개 구간을 만들고 32개 음성 구간을 기준으로 자동 덕킹을 적용했습니다. 자동 계획에는 85건이 들어갑니다. 그래프와 숫자 카운터는 별도 고정 데이터에서 검증했습니다.
- [발화 시각 검증](../test-output/BARA_AUTO_SYNC_PRODUCTION_DEMO/Reports/OutputSync.json)은 각 장면 첫 테이크의 강한 0.5초와 디코딩한 AAC 혼합 신호의 상관을 비교합니다. 자막 오차는 음성의 앞뒤 무음과 설정한 80/120ms를 반영한 뒤 계산합니다. 음성 인식 정확도와 시간 변환 정확도는 다른 지표입니다.

## 20분 장문

[원본](../test-output/BARA_AUTO_SYNC_LONGFORM/BARA_AUTO_SYNC_LONGFORM.barastudio) · [3초 연장본](../test-output/BARA_AUTO_SYNC_LONGFORM/BARA_AUTO_SYNC_LONGFORM-Ripple-90f.barastudio) · [검증 기록](../test-output/BARA_AUTO_SYNC_LONGFORM/Reports/Sync.json)

27단계 한국어 기술 용어 연습 음성에서 완결된 183개 테이크를 복사해 1920×1080, 30fps, 48kHz 스테레오 프로젝트를 만들었습니다. 마지막 문장 앞에 110,847샘플의 쉼을 더해 57,600,000샘플, 36,000프레임을 맞췄습니다. 기술 분야 카드 7개는 위치 검사용으로 반복 배치했습니다. 장문 시험의 목적은 길이와 이동 검증입니다.

시작·5분·10분·15분·마지막 1초의 5개 구간을 실제 렌더 엔진으로 각각 출력했습니다. V1 구간이 빈틈없이 이어지고 전환 182개의 참조가 유효했습니다. 모든 A1 클립의 시작은 배치 시각과 0샘플 차이였습니다. 자막 시작의 최대 양자화 오차는 0.491875프레임입니다.

92번째 테이크를 별도 WAV로 144,000샘플 더 길게 만들었습니다. 그 뒤의 A1을 같은 양만큼 이동한 상태에서 이후 장면 밀기를 실행했습니다. 뒤쪽 91개 영상·자막의 시작이 각각 90프레임 이동했습니다. 앞선 자막은 그대로이며 총 36,090프레임이 됐습니다. 원본은 보존했습니다. 경계의 고정 마커 및 V1 잠금은 각각 충돌을 반환해 적용을 거부했습니다. 연장 테이크는 24비트 PCM으로 다시 분석하고 저장한 프로젝트의 참조 파일 크기와 수정 시각을 대조했습니다.

## 성능과 한계

- 장문 최초 계획 생성 139.8ms, 당시 RSS 증가 20,692,992바이트입니다. 첫 부분 재계산 78.9ms, 24비트 테이크를 다시 분석한 시험에서 100.9ms를 기록했습니다. 시간은 해당 Node 프로세스의 엔진 계산이며 파일 탐색·Whisper·렌더링을 포함하지 않습니다.
- 고정 데이터로 만든 별도 20분 부하 시험에서 영상 클립 200개, 이미지 300개, 제목 500개, 오디오 클립 200개, 자막 1,000개와 단어 10,000개를 확인했습니다. 최초 측정 전체 233.4ms, 선택 1장면 229.4ms, 두 계획과 검증 중 RSS 증가 약 96.9MiB, 저장 크기 5,462,211바이트였습니다. 부분 편집도 전체 안전성 검사와 직렬화 비용을 지불합니다. 해당 수치는 영상 디코딩 속도나 연속 재생 FPS가 아닙니다.
- 유리수 FPS 등 8가지 설정의 20분 고정 데이터에서 프레임 누적 오차를 검사했습니다. 실제 장시간 출력 시험의 FPS는 30입니다. 모든 출력 코덱과 GPU 조합의 동등성을 보장하지 않습니다.
- 이름·태그·설명·폴더 매칭과 규칙 기반 분할을 사용합니다. 장면 의미나 영상 속 인물을 자동 인식하지 않습니다. 음성 인식이 틀린 단어와 그래프 수치는 사람이 검토합니다. 자동 화자 분리, 영상 속 글자 안전 영역 판독, 완전한 음악 구조 인식과 무제한 다성 효과음은 제공하지 않습니다.
- 고정 길이를 만족시키기 위해 음성을 임의로 압축하지 않습니다. 고정 위치나 전환 상대편 때문에 밀 수 없으면 사용자가 범위를 바꿔야 합니다. 이미 시간 변형을 적용한 수동 영상과 복잡한 키프레임은 보호합니다. 클리핑의 최종 판정은 출력물 측정으로 합니다.

## 인코딩 후 확인

|검사|3분 제작본|20분 장문|
|---|---:|---:|
|30fps 1080p H.264|5,414프레임|36,000프레임|
|영상 및 음성 길이|180.466667초|1,200초|
|48kHz 스테레오 AAC 디코드|8,662,400샘플|57,600,000샘플|
|통합 음량 / True peak|−21 LUFS / −7.2 dBTP|−21 LUFS / −6.7 dBTP|
|자막 최대 시작 오차|0.491875프레임|0.491875프레임|
|자막 최대 끝 오차|0.491875프레임|0.49875프레임|
|음성 상관 측정 지점 / 최대 절대 시차|7곳 / 0샘플|5곳 / 0샘플|

3분 제작본은 마지막 제목 카드의 이전 예제 기호를 고친 뒤 실제 렌더링을 다시 진행했습니다. 실행 시간은 첫 실행 166.56초, 수정 후 167.56초였습니다. 최종 생성 계획은 133.86ms였습니다. 같은 설정으로 다시 열어 계산했을 때 변경 0건이며 자막과 클립은 동일했습니다. [시간 및 항목](../test-output/BARA_AUTO_SYNC_PRODUCTION_DEMO/Reports/Timing.json) · [전체 디코딩](../test-output/BARA_AUTO_SYNC_PRODUCTION_DEMO/Reports/Decoded.json)

[20분 전체 MP4](../test-output/BARA_AUTO_SYNC_LONGFORM/Exports/BARA_AUTO_SYNC_LONGFORM.mp4)를 16개 렌더 구간으로 처리하고 전체 디코딩을 별도로 검사했습니다. 전체 렌더링이 포함된 통합 시험은 927.2초가 걸렸습니다. [출력 비교](../test-output/BARA_AUTO_SYNC_LONGFORM/Reports/OutputSync.json)에서 15, 9,015, 18,015, 27,015, 35,999프레임을 따로 렌더링한 5개 창의 동일 위치와 비교했습니다. 320×180 RGB 채널당 평균 절대차의 최댓값은 255 기준 0.279 미만입니다. [오디오 측정](../test-output/BARA_AUTO_SYNC_LONGFORM/Reports/Decoded.json) · [스트림 정보](../test-output/BARA_AUTO_SYNC_LONGFORM/Reports/FFprobe_Result.json)

실제 Electron에서 두 경로를 확인했습니다. 음성만 있는 시퀀스에 7개 장면의 영상과 제목, 음악, 효과음을 직접 연결했습니다. 적용 전 [14프레임](../verification/sync/initial.json) 비교의 평균 절대차 최댓값은 3.549 미만이었습니다. 전체 적용 후 한 번의 실행 취소와 다시 실행을 확인했습니다. 편집을 끝낸 파일을 다시 열어 [54프레임](../verification/sync/comparison.json) 비교도 수행했습니다. 전체 4.565 미만, 자막 영역인 하단 1/3은 5.140 미만이었습니다. 이는 표본 비교이며 모든 프레임의 픽셀 일치나 실제 발화의 발음 정확도를 의미하지 않습니다. 로컬 음악 분석, 나란히 보기, 취소, 특정 장면만 수정, 한국어 전환과 원본 파일 불변도 확인했습니다.

## 수정 사항과 재검증

- 같은 프로젝트에서 자동 계획을 다시 만들 때 기존 자동 트랙과 겹치거나, 생성된 자막을 다음 분석의 대본으로 재사용하던 문제를 수정했습니다. 원본이 바뀐 경우 이전 계획을 폐기하고 적용 전에 다시 검증합니다. 단어 시각을 덕킹에 넘길 때 초와 샘플을 구분했습니다.
- 배포용 자막 Worker에서 인식 설정과 자막 계획의 순환 참조를 확인했습니다. 자막 설정 스키마를 분리한 후 20분 프로젝트의 자막 300개 검색, 변경, 실행 취소, 다시 실행과 파일 불변을 재검증했습니다.
- 음원 배치 미리보기가 실제 배치처럼 감지되던 검사에 완료 상태 확인을 추가했습니다. 느린 UI 환경에서는 코덱 확인, 프록시 생성, FFmpeg 변환과 내보내기 준비의 대기 시간을 구분했습니다.
- 미리보기 재생을 시작하기 전에 측정을 예약해 짧은 구간과 요소 교체를 처리했습니다. 1.2초 A1 예제의 원본 영상 시차 중앙값은 일반 재생 0.1ms, Web Audio 믹스 41.665ms였습니다. 속도 변경 프록시는 54개 표본의 95백분위가 49.9ms였습니다. 이는 재생 중 두 시계의 위치 차이입니다. 모니터와 스피커를 통한 물리적 지연은 측정하지 않았습니다.
- 원본 변경 보호와 미디어 분석 중 길이 변경 사례를 포함한 최종 단위 검사에서 35개 파일의 2,088건이 통과했습니다. 전체 실행은 252.52초였습니다. 이 PC의 FFmpeg 런타임 확인에서 Intel QSV가 실패해 해당 하드웨어 조건부 검사 1건을 건너뛰었습니다. TypeScript와 ESLint, 배포 빌드, 별도 프로필의 Electron 개발 실행을 확인했습니다. 자동 동기화 단위 검사 47건과 실제 음성·장면·영상 출력 통합 시험 결과는 위의 표와 측정 파일에서 확인할 수 있습니다.

## 다음 통합 시험

30단계에서는 [적용 전 파일](../test-output/BARA_AUTO_SYNC_PRODUCTION_DEMO/Before.barastudio)에서 시작해 언어와 프로젝트 설정 확인, 음성 인식, 영상 연결, 잠금 충돌, 승인 전 취소, 적용, 실행 취소, 저장과 재실행, MP4 내보내기 순으로 검증할 수 있습니다. 20분 원본과 3초 연장본은 고정 위치 충돌과 부분 변경 비교에 사용합니다. 이번 작업에 30단계 구현은 포함하지 않았습니다.

## 전체 UI 회귀 검사와 수정 후 확인

처음에 수집한 Electron 검사 86건 중 78건이 한 번에 통과했습니다. 아래 8건은 문제를 확인하고 해당 검사를 다시 실행해 모두 통과했습니다. 전체를 한 번에 다시 돌린 집계와 구분합니다.

|검사|확인한 내용|
|---|---|
|미디어 변환|실제 FFmpeg 변환과 가져오기, 프록시 취소, 기존 파일 보존 및 새 창에서 복원|
|음원 보관함|배치 완료와 미리보기 종료를 모두 기다린 후 실행 취소와 다시 실행|
|장문 자막|공통 설정 분리 후 배포된 Worker로 300개 검색과 일괄 변경|
|미리보기|영상 시작 프레임을 반영한 A1 일반 재생과 믹서 재생 비교|
|내보내기|출력 전 검사 준비, 실제 창 크기별 내보내기 화면, 실행 중 작업 취소|
|속도 조절|미디어 엔진 초기화와 프록시 생성 후 속도 곡선, 미리보기, 역재생|
|속도 변경 프록시|구간 전환이 진행되는 동안 두 재생 요소의 시계 비교|
|캔버스|연속 키 입력의 이력 합치기를 검사할 때만 시각 고정. 썸네일 분석으로 드래그가 중단되는 문제는 선택한 원본과 시퀀스를 확인하도록 앱에서 수정. 스마트 가이드, 그룹 편집과 저장·재실행으로 재검증|

추가한 87번째 시나리오는 나레이션만 배치된 프로젝트에서 미디어를 연결하는 과정입니다. 첫 실행에 통과한 뒤 최종 검증 중 한 번은 미리보기 도중 분석 결과가 바뀌어 계획이 거부됐습니다. 설정이 같아도 프로젝트 객체가 바뀌면 캐시를 재사용하지 않게 수정했습니다. 거부된 상태에서는 자동 적용하지 않습니다. 사용자가 재계산하고 다시 검토해 적용합니다. 원본 길이가 실제로 달라진 경우를 단위 검사로 재현했습니다. 수정한 빌드에서 적용 전·후 두 프로젝트의 UI 검사도 통과했습니다. 적용 전 프로젝트를 별도 프로필로 두 번 더 반복해 각각 22.8초, 23.0초 만에 통과했습니다.

마지막 파일 확인에서 인식 데모 31개, 동기화 전후 각 78개, 장문 원본과 연장본 각 375개의 미디어 경로가 모두 존재했습니다. 5개 프로젝트의 클립이 참조하는 자산 ID 중 누락은 없었습니다. FFprobe로 세 MP4의 영상 및 오디오 길이, 영상 프레임 수, 스테레오 형식을 다시 대조했습니다.

## 변경 파일의 기준

최초 Git 커밋 전 상태여서 28단계 직후의 파일 목록과 수정 시각을 비교했습니다. 아래 목록 외에 [실행 화면 모음](../verification/index.html#p29)을 갱신했습니다. 테스트 프로젝트와 렌더링 결과, 측정 JSON과 화면 캡처는 각 항목의 링크로 제공합니다. 임시 실행 환경과 로그는 제외합니다.

## 신규 파일

- `src/shared/subtitles/options.ts`
- `src/shared/sync/audio.ts`
- `src/shared/sync/draft.ts`
- `src/shared/sync/engine.ts`
- `src/shared/sync/events.ts`
- `src/shared/sync/model.ts`
- `src/shared/sync/subtitles.ts`
- `src/shared/sync/timing.ts`
- `src/shared/sync/visual.ts`
- `src/renderer/src/sync/Bindings.tsx`
- `src/renderer/src/sync/Compare.tsx`
- `src/renderer/src/sync/Inspector.tsx`
- `src/renderer/src/sync/Labels.ts`
- `src/renderer/src/sync/Markers.tsx`
- `src/renderer/src/sync/MusicAnalysis.tsx`
- `src/renderer/src/sync/plan.worker.ts`
- `src/renderer/src/sync/Settings.tsx`
- `src/renderer/src/sync/state.ts`
- `src/renderer/src/sync/sync.css`
- `src/renderer/src/sync/Workspace.tsx`
- `src/renderer/src/transform/dragSource.ts`
- `tests/syncLong.test.ts`
- `tests/syncRender.test.ts`
- `tests/syncVoice.test.ts`
- `tests/e2e/compareOutput.ts`
- `tests/e2e/sync.spec.ts`
- `tests/e2e/syncStart.spec.ts`
- `tests/fixtures/syncMedia.ts`
- `tests/fixtures/verifySync.mjs`
- `tests/unit/sync.test.ts`
- `docs/AUTO_EDITING_PRESETS.md`
- `docs/AUTO_SYNC_ENGINE.md`
- `docs/AUTO_SYNC_TEST_REPORT.md`
- `docs/PARTIAL_RESYNC.md`
- `docs/SCENE_SYNCHRONIZATION.md`
- `docs/SYNC_VALIDATION.md`
- `docs/TIMING_ARCHITECTURE.md`

## 수정 파일

- `README.md`
- `src/shared/project.ts`
- `src/main/services/files.ts`
- `src/shared/duck/plan.ts`
- `src/shared/speech/model.ts`
- `src/shared/subtitles/plan.ts`
- `src/shared/titles/graphics.ts`
- `src/shared/titles/model.ts`
- `src/shared/titles/renderer.ts`
- `src/renderer/src/features/commands.ts`
- `src/renderer/src/i18n/en.json`
- `src/renderer/src/i18n/ko.json`
- `src/renderer/src/speech/Workspace.tsx`
- `src/renderer/src/transform/state.ts`
- `src/renderer/src/components/dialogs/Dialogs.tsx`
- `src/renderer/src/components/preview/Monitor.tsx`
- `tests/e2e/engine.spec.ts`
- `tests/e2e/library.spec.ts`
- `tests/e2e/preview.spec.ts`
- `tests/e2e/render.spec.ts`
- `tests/e2e/speech.spec.ts`
- `tests/e2e/time.spec.ts`
- `tests/e2e/transform.spec.ts`
- `tests/fixtures/industry.ts`
- `tests/fixtures/verifySpeech.mjs`
- `tests/unit/transform.test.ts`
- `docs/DEVELOPMENT_LOG.md`
- `docs/PROJECT_FORMAT.md`
- `docs/ROADMAP.md`
- `docs/SHORTCUTS.md`
- `docs/USER_GUIDE_KO.md`
