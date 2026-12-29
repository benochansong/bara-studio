# BARA STUDIO

Windows용 영상 편집 데스크톱 앱입니다. 로컬 시험판은 [설치 안내](docs/INSTALLATION_GUIDE_KO.md)와 [직접 빌드](docs/WINDOWS_BUILD.md)를 참고하세요. 외부 공개 전 검증 중입니다.

## Windows에서 첫 영상 만들기

현재 버전은 0.10.0-alpha.0입니다. 내부 시험용이며 서명이 없습니다. `release/BARA-STUDIO-0.10.0-alpha.0/Installer`의 설치 파일을 확인하고 [설치 안내](docs/INSTALLATION_GUIDE_KO.md)를 따르세요. ZIP은 모든 파일을 풀어서 실행하며 Windows 프로필을 사용합니다.

홈에서 **BARA STUDIO 시작하기**를 선택하고 작업 사본을 저장합니다. 포함된 미디어 열기를 허용하고 Space로 재생합니다. Ctrl+S로 편집을 저장하고 Ctrl+M으로 MP4를 내보냅니다. 프로젝트를 옮길 때는 원본과 생성한 미디어를 함께 복사하세요.

- [빠른 시작](docs/QUICK_START_KO.md) · [사용 설명서](docs/BARA_STUDIO_User_Manual_KO.md) · [User Manual](docs/BARA_STUDIO_User_Manual_EN.md)
- [검증 범위](docs/FEATURE_STATUS.md) · [출시 판정](docs/RELEASE_READINESS.md) · [빌드와 재현](docs/FINAL_BUILD_REPORT.md) · [제약](docs/KNOWN_ISSUES.md)

## 소스에서 실행하기

1. 이 폴더의 **START_BARA_STUDIO.bat** 파일을 더블클릭하세요. 이 컴퓨터에서는 프로젝트 전용 Node.js를 자동으로 사용합니다.
2. 다른 컴퓨터에서 처음 실행할 때는 [Node.js 24 LTS](https://nodejs.org/)를 npm과 함께 설치하세요. 첫 실행 시 패키지와 Electron을 받으므로 인터넷이 필요합니다.
3. 편집 화면에서 시간 눈금을 클릭하고 스페이스바로 재생과 정지를 전환하세요. 환경설정은 Ctrl + , 로 엽니다. General에서 Language를 한국어로 바꾸면 바로 적용됩니다.

Ctrl + N으로 새 프로젝트를 만드세요. 기본 위치는 Windows 문서 폴더의 BARA STUDIO입니다. Ctrl + S로 저장하고 Ctrl + O로 열 수 있습니다. Ctrl + Shift + S로 사본을 만듭니다. [프로젝트 관리 안내](docs/PROJECT_MANAGEMENT.md)와 [백업 복원 안내](docs/BACKUP_AND_RECOVERY.md)를 참고하세요. Home에서 데모를 열면 샘플 타이틀을 선택해 속성을 시험할 수 있습니다.

## 이 PC에서 예제 열기

Ctrl+O를 누르고 이 폴더 안의 verification → examples를 엽니다. **BARA Advanced Editing Test**는 정밀 편집, **BARA Drag and Drop Documentary Test**는 여러 트랙의 영상과 소리 배치를 확인하는 예제입니다. 원하는 폴더에서 이름이 같은 .barastudio 파일을 선택하세요. 예제 미디어 읽기 확인 창에서는 **허용하고 기억하기** 또는 **Allow and Remember**를 선택하면 됩니다.

예제를 옮길 때는 바로 옆의 Media 폴더를 함께 옮기세요. 5초 지점에서 Space로 재생해 보세요. 첫 번째 예제는 7초부터 3초간 영상이 정지하고 소리가 멈춥니다. 확인용 예제와 실제 실행 화면 모음인 verification/index.html은 이 작업 폴더에만 포함됩니다.

## 첫 영상과 소리 가져오기

1. 미디어 작업 공간에서 Ctrl + I로 파일을 고르세요. Ctrl + Shift + I를 누르면 폴더 단위로 선택합니다.
2. 가져오기 옵션에서 원본 파일 참조를 선택하고 가져오기를 누르세요. 따로 사본이 필요할 때만 프로젝트 폴더에 복사를 선택하세요.
3. 등록된 자료를 두 번 클릭하면 원본 모니터가 열립니다. 스페이스바로 동영상과 소리를 확인하세요. 소리와 미리보기는 PC의 코덱 지원에 따라 달라집니다.
4. Ctrl + S로 저장하세요. 다시 실행했을 때 홈의 최근 프로젝트에서 열 수 있습니다. 원본을 옮겼다면 미디어 다시 연결을 선택하세요.

[라이브러리 사용법](docs/MEDIA_LIBRARY.md) · [가져오기](docs/MEDIA_IMPORT.md) · [파일 형식](docs/SUPPORTED_FORMATS.md) · [캐시](docs/MEDIA_CACHE.md)

Ctrl+M으로 시퀀스를 MP4나 WAV 등으로 내보낼 수 있습니다. AI 서비스 연결은 후속 단계입니다. 외부 API 키 없이 실행할 수 있습니다.

## 개발

Node.js 24를 PATH에 추가한 터미널에서 실행합니다. PowerShell 실행 정책에 따라 npm 대신 npm.cmd를 사용할 수 있습니다.

```sh
npm install
npm run dev
npm run typecheck
npm run lint
npm run test
npm run build
npm run preview
npm run test:e2e
```

[단축키](docs/SHORTCUTS.md) · [구조](docs/ARCHITECTURE.md) · [형식](docs/PROJECT_FORMAT.md) · [계획](docs/ROADMAP.md)

## 04 미리보기

미디어를 두 번 클릭한 뒤 Space로 재생한다. Edit의 배치 아이콘에서 두 모니터를 나란히 열 수 있다. I와 O로 구간을 정하고 Ctrl+L로 반복한다. 스냅샷 저장은 Ctrl+Alt+S다. [사용법](docs/PREVIEW_ENGINE.md)과 [재생 시험 결과](docs/PREVIEW_PERFORMANCE.md)를 참조한다.

## 05 시퀀스와 멀티트랙

Ctrl+Shift+N으로 편집본을 만든다. V1, A1 등 대상 번호를 선택하고 미디어를 우클릭해 타임라인에 추가한다. [타임라인 첫 사용](docs/TIMELINE_ENGINE.md)과 [대규모 시험 결과](docs/TIMELINE_PERFORMANCE.md)를 참조한다.

## 드래그로 클립 배치하기

편집 화면에서 미디어를 아래 타임라인의 V 또는 A 트랙으로 끌어 놓으세요. 클립 몸통을 잡고 옮기고 Alt를 누르면 복제합니다. 초기 일반 모드에서는 겹침을 막습니다. [처음부터 따라 하기](docs/DRAG_AND_DROP.md)와 [배치 방식](docs/TIMELINE_PLACEMENT.md)을 참고하세요.

## 처음으로 영상 자르기

1. 영상 하나를 V1에 놓고 타임라인 위 눈금을 클릭해 자를 위치를 정하세요. 타임라인을 클릭한 상태에서 Ctrl+K를 누르면 연결된 소리도 같이 잘립니다.
2. V를 눌러 선택 도구로 돌아가세요. 클립의 왼쪽이나 오른쪽 끝을 끌면 필요한 부분만 남길 수 있습니다. 잘못 끌었다면 마우스를 놓기 전에 Esc를 누르세요.
3. 중간 클립을 클릭해 Delete로 지우세요. 비어 있는 곳을 우클릭하고 빈 공간 제거를 고르면 뒤 장면이 당겨집니다. 처음부터 Shift+Delete로 한 번에 처리할 수도 있습니다.
4. 속도는 클립을 선택한 뒤 Ctrl+R로 조절하세요. 장면을 멈추려면 재생 헤드를 원하는 위치에 놓고 프로그램 모니터의 눈송이 버튼을 누르세요.
5. Space로 결과를 재생하고 Ctrl+S로 저장하세요. 원본은 그대로 유지됩니다. 앱을 닫은 뒤에도 편집 전 버전을 남기려면 Ctrl+Shift+S로 프로젝트 사본을 만들어 두세요.

[정밀 편집 사용법](docs/CLIP_EDITING.md) · [속도와 길이](docs/SPEED_DURATION.md) · [정지 프레임](docs/FREEZE_FRAME.md) · [01~07 개발 및 검증 보고서](docs/DEVELOPMENT_REPORT_04_07.md)

## 편집을 되돌리려면

1. 클립을 자른 다음 Ctrl+Z를 눌러 원래 상태로 돌아가세요. 다시 자른 상태로 가려면 Ctrl+Shift+Z 또는 Ctrl+Y를 누르세요. 드래그 중에는 첫 Ctrl+Z가 그 드래그만 취소합니다.
2. Ctrl+Alt+H로 오른쪽 편집 기록을 열고 원하는 줄을 클릭하세요. 파란색은 지금 보고 있는 시점이고 녹색 디스크는 마지막으로 저장한 시점입니다.
3. 여러 가지로 시험하기 전에는 책갈피의 + 버튼을 눌러 편집 상태를 보관하세요. 보관 상태 탭에서 복원하고, 그 복원도 Ctrl+Z로 취소할 수 있습니다.
4. 프로젝트를 닫으면 기록과 보관 상태가 사라집니다. 계속 사용할 결과는 Ctrl+S로 저장하세요. Ctrl+, 환경설정의 편집 기록에서 횟수와 메모리 한도를 바꿀 수 있습니다.

[편집 기록 사용법](docs/HISTORY_PANEL.md) · [08 개발 및 시험 보고서](docs/HISTORY_SYSTEM.md)

## 09 · FFmpeg와 FFprobe

1. Windows에서 START_BARA_STUDIO.bat을 두 번 클릭한다. 처음에는 Node.js와 npm이 필요하다. 이 작업 폴더에는 로컬 도구가 준비되어 있다. 새로 받은 소스라면 [엔진 설치 방법](docs/FFMPEG_INSTALLATION.md)을 확인한다.
2. 새 프로젝트를 만들고 Ctrl+I로 원본을 가져온다. 한국어는 Ctrl+, → Language에서 고른다. 도구 → 미디어 엔진을 열고 두 도구가 준비 상태인지 확인한다.
3. 미디어를 우클릭해 영상 변환, 음원 추출 또는 프레임 추출을 선택한다. 출력 폴더와 새 이름을 고르고 변환 시작을 누른다.
4. 보기 → 작업 대기열에서 결과를 확인하고 미디어 라이브러리에 추가한다. 디스크의 원본은 그대로 유지된다. [검증 결과와 제한](docs/FFMPEG_ENGINE.md)

## 10 · 시퀀스 출력

Ctrl+M → YouTube Full HD → 내보내기로 완성 영상을 저장합니다. 오디오만 → 개별 트랙으로 같은 길이의 WAV를 분리합니다. [한국어 시작 안내](docs/USER_GUIDE_KO.md) · [출력 설정](docs/EXPORT_SYSTEM.md) · [검증 보고서](docs/PHASE_1_TEST_REPORT.md). 이 PC의 예제는 test-output/BARA_STUDIO_FIRST_RENDER에 있습니다. 미디어와 결과 파일은 원격 저장소에서 제외합니다.

## 11 · 화면 직접 편집

[변형 편집](docs/TRANSFORM_SYSTEM.md)과 [실측 보고서](docs/TRANSFORM_TEST_REPORT.md)를 참고하세요. [60초 예제](test-output/BARA_STUDIO_TRANSFORM_TEST/BARA_STUDIO_TRANSFORM_TEST.barastudio)를 열면 직접 편집할 수 있습니다.

## 12 · 키프레임 애니메이션

[키프레임 사용법](docs/USER_GUIDE_KO.md) · [엔진](docs/ANIMATION_ENGINE.md) · [실제 검증 결과](docs/ANIMATION_TEST_REPORT.md) · [60초 예제 프로젝트](test-output/BARA_STUDIO_ANIMATION_TEST/BARA_STUDIO_ANIMATION_TEST.barastudio)

## 13 · 가상 카메라와 자동 모션

[사용법](docs/CAMERA_MOTION.md) · [자동 모션](docs/AUTO_MOTION.md) · [패럴랙스](docs/PARALLAX_SYSTEM.md) · [시험 결과](docs/CAMERA_TEST_REPORT.md) · [60초 데모](test-output/BARA_CAMERA_MOTION_DEMO/BARA_CAMERA_MOTION_DEMO.barastudio) · [100장 예제](test-output/BARA_AUTO_MOTION_100/BARA_AUTO_MOTION_100.barastudio)

## 14 · 장면 전환

[전환 편집](docs/TRANSITION_ENGINE.md) · [60종 목록](docs/TRANSITION_PRESETS.md) · [자동 배치](docs/AUTO_TRANSITION.md) · [출력 시험](docs/TRANSITION_TEST_REPORT.md) · [60초 예제](test-output/BARA_TRANSITION_DEMO/BARA_TRANSITION_DEMO.barastudio) · [전체 효과](test-output/BARA_TRANSITION_SHOWCASE/BARA_TRANSITION_SHOWCASE.barastudio) · [100장 예제](test-output/BARA_AUTO_TRANSITION_100/BARA_AUTO_TRANSITION_100.barastudio)

## 15 · 텍스트와 타이틀

타이틀 라이브러리, 모니터 직접 입력, 부분 서식, 카운터, 순위 및 브랜드 일괄 생성을 지원합니다. 편집에서 Ctrl+T로 시작합니다. [사용법](docs/TITLE_DESIGNER.md) · [검증 결과](docs/TITLE_TEST_REPORT.md) · [화면 모음](verification/index.html#p15)

## 16 · Captions / 자막

상단 Captions에서 대본이나 자막 파일을 가져와 시간축에서 편집하고 내보낼 수 있다. 대본에서 계산한 시간은 추정값이다. 외부 음성 인식 없이 로컬에서 동작한다.

[사용 방법](docs/SUBTITLE_EDITOR.md) · [엔진 구조](docs/SUBTITLE_ENGINE.md) · [파일 호환성](docs/SUBTITLE_FORMATS.md) · [실행 및 검증](docs/SUBTITLE_TEST_REPORT.md)

실제 실행 예제는 test-output/BARA_SUBTITLE_DEMO, BARA_SUBTITLE_LONGFORM, BARA_SUBTITLE_SHORTS, BARA_SUBTITLE_STRESS_TEST에 있다. 각 프로젝트의 Exports 폴더에 출력 영상을 둔다.

## 17 · Color grading & LUT

Open **Color** with Shift+C. Choose a timeline clip, compare corrections and use the stack, curves, wheels, scopes, project LUTs, or one of 80 original looks. Auto offers 15 local styles and reference matching with a cancellable plan. SDR grading runs in the preview and the existing exporter. WebGL2 is optional for suitable previews. See [작업 안내](docs/COLOR_GRADING.md), [색상 관리](docs/COLOR_MANAGEMENT.md), [검증 기록](docs/COLOR_TEST_REPORT.md) and the [local gallery](verification/index.html#p17).

## 19 · 시간 리매핑

클립 선택 후 Shift+R로 배속, 역방향, 정지, 속도 및 시간 곡선, 보간, 내레이션 맞춤을 연다. [엔진](docs/TIME_REMAP_ENGINE.md) · [검증과 제한](docs/TIME_REMAP_TEST_REPORT.md)

## 20 · 영상 편집 통합

Windows에서 START_BARA_STUDIO.bat로 실행하고 Ctrl+O로 test-output/BARA_STUDIO_PRODUCTION_DEMO/BARA_STUDIO_PRODUCTION_DEMO.barastudio를 연다. Exports에 3분짜리 완성 영상이 있다. test-output과 verification은 로컬 검증 자료다. [실습](docs/USER_GUIDE_KO.md) · [평가](docs/PHASE_2_COMPLETION_REPORT.md) · [재현](docs/PHASE_2_TEST_REPORT.md) · [검증 화면](verification/index.html#p20)

## 21 · 오디오 편집과 파형

Windows에서 START_BARA_STUDIO.bat으로 실행한다. Ctrl+O로 test-output/BARA_AUDIO_ENGINE_DEMO/BARA_AUDIO_ENGINE_DEMO.barastudio를 연다. Ctrl+Shift+A로 오디오 편집기를 열고 A2를 선택한다. 스페이스바로 재생하고 파형을 드래그한 뒤 PCM으로 확대한다. Ctrl+M의 오디오만에서 역할별 스템과 전체 믹스를 출력할 수 있다. 로컬 예제 결과는 각 프로젝트의 Exports, 측정 자료는 verification/audio에 있다. 이 경로들은 개발용 로컬 산출물이다.

[작업공간](docs/AUDIO_WORKSPACE.md) · [음량과 페이드](docs/AUDIO_EDITING.md) · [무음 탐지](docs/SILENCE_DETECTION.md) · [출력](docs/AUDIO_EXPORT.md) · [검증과 제한](docs/AUDIO_TEST_REPORT.md)

## 22 · 멀티트랙 오디오 믹서

START_BARA_STUDIO.bat로 앱을 열고 Ctrl+O에서 test-output/BARA_AUDIO_MIXER_DEMO/BARA_AUDIO_MIXER_DEMO.barastudio를 선택합니다. Alt+M으로 믹서를 열고 채널을 선택합니다. 경로 탭에서 합산 구조를 확인하고, 출력 탭에서 마스터의 실제 음량을 분석합니다. Ctrl+M에서 버스와 개별 트랙의 WAV 파일을 내보낼 수 있습니다. 예제 프로젝트의 Exports에 완성 파일이 있습니다.

[사용법](docs/AUDIO_MIXER.md) · [자동화](docs/MIXER_AUTOMATION.md) · [검증 결과](docs/AUDIO_MIXER_TEST_REPORT.md) · [실행 화면](verification/index.html#p22)

## 23 · 음향 효과와 음성 보정

Alt+M으로 믹서를 열고 Audio FX에서 클립, 트랙, 리턴, 버스 또는 마스터를 선택합니다. [음성 보정 안내](docs/VOICE_ENHANCEMENT.md) · [체인 60종](docs/AUDIO_EFFECT_PRESETS.md) · [처리 순서와 제한](docs/AUDIO_EFFECTS_ENGINE.md) · [출력 및 테스트 결과](docs/AUDIO_EFFECT_TEST_REPORT.md). 테스트 프로젝트는 로컬 test-output 아래 BARA_AUDIO_EFFECTS_DEMO, BARA_VOICE_ENHANCEMENT_TEST, BARA_AUDIO_EFFECTS_LONGFORM입니다.

## 24 · 음원 라이브러리와 자동 배치

Ctrl+Shift+A로 오디오 작업 공간을 열고 Alt+L을 누릅니다. Generate에서 WAV를 생성하거나 Import에서 개인 파일과 폴더를 가져옵니다. Place에서 검색 결과를 이용해 배치하고 Play mix로 들어 봅니다. Apply 후 Ctrl+Z 한 번으로 전체 배치를 취소할 수 있습니다.

[음원 라이브러리](docs/AUDIO_LIBRARY.md) · [검색과 모음](docs/AUDIO_SEARCH.md) · [박자 편집](docs/BEAT_SYNC.md) · [자동 음악](docs/AUTO_MUSIC.md) · [출처](docs/AUDIO_LICENSE.md) · [검증 결과](docs/AUDIO_LIBRARY_TEST_REPORT.md) · [실행 화면](verification/index.html#p24)

로컬 예제는 test-output 아래의 BARA_AUDIO_LIBRARY_DEMO와 BARA_AUTO_SOUND_DESIGN_TEST입니다. 각 폴더의 .barastudio는 편집 프로젝트, Exports는 완성 영상과 출처 문서입니다. 3분 예제에는 내레이션과 역할별 스템, 마스터 WAV도 있습니다. 전체 90개 합성 음원은 BARA_SOUND_BANK에 있습니다. 검증용 파일은 개인 보관함에 자동 등록되지 않습니다.

## 25 · 발화에 맞춘 자동 믹스

Ctrl+Shift+A → Auto Mix에서 트랙 역할을 확인하고 **Analyze & mix**를 누릅니다. 노란 감소 곡선과 처리 전후를 비교한 뒤 적용하세요. [사용법](docs/AUTO_MIXING.md)과 [실측 결과](docs/AUTO_MIX_TEST_REPORT.md)를 확인할 수 있습니다.

이 PC에서 Ctrl+O로 `test-output/BARA_AUTO_DUCKING_DEMO/BARA_AUTO_DUCKING_DEMO.barastudio`를 열어 3분 편집본을, `test-output/BARA_AUTO_MIX_LONGFORM/BARA_AUTO_MIX_LONGFORM.barastudio`를 열어 20분 반복 시험을 확인합니다. 출력은 각 프로젝트의 Exports 폴더에 있습니다.

## 26 · AI Voice
Script → Voice → Split script → Generate all → Preview placement → Add to timeline. Windows SAPI works locally. [한국어 시작 안내](docs/NARRATION_EDITOR.md) · [TTS 검사](docs/TTS_TEST_REPORT.md)

## 27 · 한국어 내레이션 / Korean narration

오디오의 AI Voice에서 한국어 화자를 선택하고 대본을 분할한 뒤 **한국어 발음 교정**을 엽니다. 발음과 자막을 따로 정하고 선택한 문장만 다시 합성할 수 있습니다. [사용 안내](docs/KOREAN_NARRATION.md) · [발음 사전](docs/KOREAN_DICTIONARY.md) · [실제 합성 및 검증](docs/KOREAN_TTS_TEST_REPORT.md)

Choose a Korean voice in AI Voice, split the script, then open Korean pronunciation. Compare the original and corrected readings, review numbers and terms, then apply and generate changed sentences. The phonetic preview is advisory. No synthesis is triggered when a project opens.

[25–27단계 실행 화면과 데모 / Screenshots and local demos](verification/index.html#p25)

## Speech recognition · 로컬 음성 인식

Audio → Speech recognition opens the offline transcript workspace. Install the [Python runtime and a multilingual model](docs/WHISPER_INSTALLATION.md) to analyze new audio. Existing transcripts remain editable without Python. [자동 자막 사용법](docs/AUTOMATIC_SUBTITLES.md) · [데모와 실측](docs/SPEECH_TEST_REPORT.md)

## Auto Sync · 음성과 화면 맞추기

Choose **Auto Sync → Analyze timeline** or press **Ctrl+Shift+Y**. Review the narration, assign footage, preview the changes, then apply once. **Ctrl+Z** undoes the entire edit. Open the [production demo](test-output/BARA_AUTO_SYNC_PRODUCTION_DEMO/BARA_AUTO_SYNC_PRODUCTION_DEMO.barastudio) to inspect a saved timeline.

[한국어 사용법](docs/USER_GUIDE_KO.md#auto-sync) · [구조](docs/AUTO_SYNC_ENGINE.md) · [실제 출력과 검증](docs/AUTO_SYNC_TEST_REPORT.md) · [실제 실행 화면](verification/index.html#p29)

## 30 · 오디오 통합과 마스터링

Windows에서 `START_BARA_STUDIO.bat`로 시작합니다. Ctrl+Shift+A로 오디오 작업 화면을 열고 **Master Audio**를 선택합니다. 비교 후 승인한 자동 게인만 프로젝트에 저장됩니다. **Validate & Export**에서 믹스의 피크와 출력 조건을 검사합니다. Ctrl+M으로도 출력 설정을 열 수 있습니다.

- [한국어 실습](docs/USER_GUIDE_KO.md) · [통합 구조](docs/PHASE_3_INTEGRATION.md) · [마스터링](docs/AUDIO_MASTERING.md) · [WAV 분리](docs/AUDIO_STEM_EXPORT.md)
- [실행 결과와 제한](docs/PHASE_3_TEST_REPORT.md) · [성능 측정](docs/PERFORMANCE_REPORT.md) · [알려진 문제](docs/KNOWN_ISSUES.md)
- 로컬에서 만든 [3분 편집본](test-output/Production_Demo_03M/Production_Demo_03M.barastudio)과 [20분 편집본](test-output/Production_Demo_20M/Production_Demo_20M.barastudio)은 미디어 폴더와 함께 보관합니다. 테스트 출력과 모델은 소스 배포에 포함되지 않습니다.

## AI Workspace

Open AI Director → AI Workspace for provider checks, prompt templates, review, local cache and usage. Start with [the Korean guide](docs/USER_GUIDE_KO.md) and [AI architecture](docs/AI_ARCHITECTURE.md).

## Ollama

See [Windows setup](docs/OLLAMA_INSTALLATION_KO.md), [integration](docs/OLLAMA_INTEGRATION.md) and [local validation](docs/OLLAMA_TEST_REPORT.md).

### 33 · External AI / 외부 AI

Start in Local Only (Ctrl+Alt+A). External connections, model profiles, prices, spending limits and per-request approval are opt-in. No keys are bundled. [연결 안내](docs/CLOUD_AI_INTEGRATION.md) · [검증 범위](docs/CLOUD_AI_TEST_REPORT.md)

### 34 · YouTube Script / 유튜브 대본

Open a project and press Ctrl+Alt+A → YouTube Script. Set a topic and duration, choose a JSON-capable model and generate an outline or a complete draft. Check claims, save a version and approve before sending narration. The editor does not publish, acquire footage or verify sources.

프로젝트를 연 뒤 Ctrl+Alt+A → 유튜브 대본에서 시작합니다. 로컬 모델의 초안과 수정본은 버전에서 비교할 수 있습니다. 예상 시간과 실제 합성 시간을 구분해 확인하세요.

[한국어 사용법](docs/USER_GUIDE_KO.md#writer34) · [설계와 프로젝트 호환성](docs/AI_SCRIPT_GENERATOR.md) · [실제 대본과 음성 검증](docs/SCRIPT_TEST_REPORT.md)

### 35 · Research / 자료 조사

Ctrl+Alt+A → Research. Compare source excerpts and script claims, review figures, export a report or insert an on-screen citation. Local-only mode blocks web searches. Back up source files separately.

[한국어 안내](docs/USER_GUIDE_KO.md#research35) · [자료 보관 및 이동](docs/LOCAL_KNOWLEDGE_BASE.md) · [공개 검색과 로컬 시험](docs/RESEARCH_TEST_REPORT.md)

## 36 · Storyboard

Open AI Director → Storyboard (Ctrl+Alt+B). Choose a Writer draft or enter text, generate scenes, inspect shot requirements and apply a reviewed plan. Local Ollama is optional. See [the workspace](docs/STORYBOARD_WORKSPACE.md), [Korean guide](docs/USER_GUIDE_KO.md) and [validation report](docs/STORYBOARD_TEST_REPORT.md).

## 37 · Visual Prompts

AI Director → Storyboard → Visual Prompts creates bilingual production prompts, linked profiles, variations and versioned plans. Use a local template without a model or choose a configured text provider. Review drafts and exclusions before approving. See [workspace](docs/VISUAL_PROMPT_WORKSPACE.md), [한국어 안내](docs/USER_GUIDE_KO.md) and [test results](docs/VISUAL_PROMPT_TEST_REPORT.md).

### 38 · Image Generation / 이미지 생성

Save a project, open AI Director → Image Generation (Ctrl+Alt+I) and connect to local ComfyUI. Review the request before generating. Approve a candidate to link its shot and preview the timeline plan. Cloud requests require separate confirmation. FFmpeg Resize works independently.

프로젝트를 저장하고 AI Director → 이미지 생성에서 로컬 서버에 연결합니다. 생성 계획과 후보를 검토한 뒤 타임라인에 적용합니다. [설치와 실행](docs/COMFYUI_INSTALLATION_KO.md) · [한국어 안내](docs/USER_GUIDE_KO.md) · [검증 보고서](docs/IMAGE_GENERATION_TEST_REPORT.md)

[39단계 스톡 미디어](docs/STOCK_MEDIA_ENGINE.md) · Ctrl+Alt+O로 로컬 검색, 장면 연결, 출처와 승인 후 배치를 연다. [검증](docs/STOCK_MEDIA_TEST_REPORT.md)

## AI Production · Phase 4

Windows에서 START_BARA_STUDIO.bat를 실행하고 Ctrl+Alt+U로 제작 마법사를 연다. 영어 기본 화면에서 Ctrl+, → Language로 한국어를 선택할 수 있다. [25단계 사용자 가이드](docs/USER_GUIDE_KO.md#production40) · [로컬 모델](docs/LOCAL_AI_SETUP_KO.md) · [검증 보고서](docs/PHASE_4_TEST_REPORT.md) · [구현 범위](docs/PHASE_4_INTEGRATION.md)

이 PC의 test-output/Phase4_Ready에는 각 Media 폴더를 포함한 예제 프로젝트 5편과 별도 로컬 AI 대본 초안이 있다. 처음 열 때 포함 미디어 읽기를 허용한다. 시험 출력과 모델은 Git에 포함되지 않는다. 공개 전에는 원문·자료 권리·설명용 이미지와 발음을 확인한다.

## AI Director · Phase 5

Open **AI → AI Director** or **Ctrl+Alt+D** to inspect scenes, preview approved edits and apply them as a single undoable change. Rules run locally. Optional AI analysis uses the selected script excerpt and the configured provider.

**AI → AI 감독**에서 장면과 출처를 검토하고 원본과 비교한 후 적용합니다. [한국어 사용 순서](docs/USER_GUIDE_KO.md#director41) · [연출 엔진](docs/AI_DIRECTOR_ENGINE.md) · [출력·검증 결과](docs/DIRECTOR_TEST_REPORT.md)

## 42 · 시네마틱 카메라 감독

타임라인에 이미지 또는 영상을 배치한 후 **Ctrl+Alt+D → Camera Director / 카메라 감독**을 연다. 모션의 카메라 패널과 제작 17단계에서도 연다. 원본에 직접 지정한 영역 또는 대비를 이용해 프리셋 50종과 장면별 경로를 검토한다. 해상도 변경은 새 시퀀스에 적용한다. 자동 인물 분류와 AI 깊이 추정은 연결되지 않았다.

[시작하기](docs/USER_GUIDE_KO.md#camera42) · [기술 문서](docs/CINEMATIC_CAMERA_DIRECTOR.md) · [실제 MP4와 검사 결과](docs/CAMERA_TEST_REPORT_42.md)

## 43 · 방송 모션그래픽

**Ctrl+Alt+Shift+G** 또는 **AI 감독 → Graphic Composer / 그래픽 편집기**에서 방송 그래픽을 만든다. 템플릿 132종과 브랜드 12종을 편집하고, 카메라 피사체에 설명선을 붙이거나 대본·자막에서 로컬 규칙으로 제안을 만든다. 검토한 후 타임라인에 적용한다. MP4 합성 및 별도 투명 그래픽 출력이 가능하다.

[사용 순서](docs/USER_GUIDE_KO.md#graphics43) · [그래픽 엔진](docs/MOTION_GRAPHICS_ENGINE.md) · [템플릿 목록](docs/GRAPHIC_TEMPLATE_LIBRARY.md) · [시험 영상과 제한 사항](docs/GRAPHICS_TEST_REPORT.md)

## 44 · 데이터 시각화

Ctrl+Alt+Shift+D를 누르거나 AI 감독, 카메라, 제작 17단계에서 **Data visualization / 데이터 시각화**를 연다. 표를 불러와 장면에 연결하고, 검토한 차트를 타임라인에서 다시 편집한다. 자료는 PC에서 처리한다.

[사용법](docs/USER_GUIDE_KO.md#data44) · [구조](docs/DATA_VISUALIZATION_ENGINE.md) · [80개 템플릿](docs/DATA_TEMPLATES.md) · [검증 및 한계](docs/DATA_TEST_REPORT.md)

## 순위 영상 · Ranking Studio

**Ctrl+Alt+Shift+R**로 자료와 평가 기준을 입력하고 제작 계획을 만든다. 실자료와 가상 예제를 구분한다. 기존 타임라인을 유지하고 승인 결과를 새 시퀀스로 연다.

[시작하기](docs/USER_GUIDE_KO.md#ranking45) · [엔진과 저장 구조](docs/RANKING_VIDEO_ENGINE.md) · [실제 시험 결과](docs/RANKING_TEST_REPORT.md)

## 46 · Editing Director

Ctrl+Alt+Shift+E opens the local [Editing Director](docs/AI_EDITING_DIRECTOR.md). Review proposals on a working copy before applying a single history entry. See [test results](docs/EDITING_TEST_REPORT.md).

## 47 · AI Video Creator / AI 영상 자동 제작

Open **AI Video Creator** on Home or press **Ctrl+Alt+Shift+V**. Choose Script, add a topic and narration text, and click **Generate Video**. Check the timeline and choose **Approve & export**. Keep the project and its media together for later edits.

홈의 **AI 영상 자동 제작**에서 대본, 문서, 자료 표, 순위나 기존 시퀀스를 로컬로 제작한다. 반자동에서는 **영상 제작 → 검토 → 승인 후 출력**을 사용한다. 출력은 새 폴더의 01_Project와 02_Video에 저장한다.

[제작 안내](docs/ONE_CLICK_PRODUCTION.md) · [사용법](docs/USER_GUIDE_KO.md) · [실제 출력과 제한](docs/PRODUCTION_TEST_REPORT.md)

## 48 · Shorts Studio / 쇼츠 제작 스튜디오

Open **Shorts Studio** on Home or press **Ctrl+Alt+Shift+S**. Choose a project or local video, analyze it, review proposed edits, then add editable sequences or export separate MP4 projects. Offline analysis works without a model. Speech recognition uses an installed Whisper model when enabled.

[한국어 사용법](docs/USER_GUIDE_KO.md#shorts48) · [구조와 기능 범위](docs/SHORTS_PRODUCTION_ENGINE.md) · [검증 보고서](docs/SHORTS_TEST_REPORT.md)

## 49 · Thumbnail Studio

Open **Home → Thumbnail Studio** or press **Ctrl+Alt+Shift+T**. Import local stills and video, choose a scored frame, edit layers and masks, create variants, then export verified images. The offline path uses local CPU rendering. Subject placement uses a heuristic and editable masks. Save an editable JSON alongside the video and review rights before embedding images.

**홈 → 썸네일 제작 스튜디오**에서 시작합니다. 원클릭 제작 완료 영상 및 쇼츠 커버를 지원합니다. [사용 방법](docs/USER_GUIDE_KO.md) · [구성](docs/THUMBNAIL_STUDIO.md) · [실행 검증](docs/THUMBNAIL_TEST_REPORT.md)

## 50 · Local production QA / 로컬 제작 검증

[한국어 통합 보고서](docs/PHASE_5_INTEGRATION_REPORT.md) · [Feature matrix](docs/FEATURE_IMPLEMENTATION_MATRIX.md) · [Known limitations](docs/KNOWN_LIMITATIONS.md)

Settings → Diagnostics runs local media, FFmpeg and render checks. 환경 검사와 짧은 출력 시험을 설정 → 진단에서 실행할 수 있습니다. 실제 프로젝트 제작 결과와 자가 진단은 별도로 표시합니다. 명령별 입력 조건은 [검증 절차](docs/FULL_SYSTEM_QA.md)에 있습니다. 로컬 QA 파일은 배포 저장소에 포함되지 않습니다.

### Phase 6 · 하드웨어와 렌더링

[성능 설정](docs/GPU_ACCELERATION.md) · [측정 방법](docs/PERFORMANCE_BENCHMARK.md) · [실측과 제한 사항](docs/PERFORMANCE_OPTIMIZATION_REPORT.md). 기존 프로젝트의 내보내기와 미리보기 가속 설정은 분리된다.

## 52. Proxy media & smart cache
[프록시 설정과 사용법](docs/USER_GUIDE_KO.md) · [구현 범위와 검증](docs/PROXY_CACHE_TEST_REPORT.md). npm run test:cache는 임시 폴더를 쓰고 Windows junction 생성을 검사한다. test:proxy와 benchmark:proxy는 51번 4K 출력이 필요하다. benchmark:cache는 고해상도 합성 이미지 사본을 만든다.

## 53. Large projects & timeline

타임라인의 **프로젝트 성능 / Project performance**에서 검색, 중첩과 복합 클립, 챕터, 트랙 그룹, 일괄 편집, 스마트 폴더, 보관, 카메라를 연다. [한국어 사용법](docs/USER_GUIDE_KO.md) · [데이터 호환성](docs/LARGE_PROJECT_ARCHITECTURE.md) · [성능 측정](docs/LARGE_PROJECT_PERFORMANCE.md) · [검증과 한계](docs/LARGE_PROJECT_TEST_REPORT.md)

- 구조와 시간축 검사는 `npm run test:timeline`로 실행한다. `npm run benchmark:large-project`가 100~10,000개 프로젝트를 만든 후 `npm run benchmark:timeline`이 격리된 Electron에서 측정한다.
- `npm run test:sequences`는 로컬 FFmpeg와 FFprobe로 시험 미디어와 MP4를 만든다. `npm run test:large-project`에는 이 시험 출력과 52번의 이미지 100장이 필요하다. 장편 출력은 별도 옵션이다. 로컬 reports 및 test-output은 시험용 경로다.

## 54 · 자동 저장 및 복구 / Auto Save & Recovery

편집 내용이 바뀌면 기본 1분 간격으로 별도 복구본을 만든다. 파일 메뉴의 **작업 복구 센터**에서 시점을 검증한 뒤 복사본으로 열고 새 파일에 저장한다. 원본 미디어는 별도로 보관해야 한다.

Recovery copies are separate from manual saves. Open **File → Recovery Center** to verify a version and restore a new project. Save the recovered copy to a new file. Keep the source media available.

[사용자 가이드](docs/USER_GUIDE_KO.md) · [설정](docs/AUTO_SAVE.md) · [장애 대응](docs/CRASH_RECOVERY.md) · [복구 시험과 한계](docs/RECOVERY_TEST_REPORT.md)

- `npm run test:recovery54` 기본 엔진, 격리 종료와 제작 프로젝트 검사
- `npm run benchmark:recovery` 3시간 구조 저장·재적용 측정
- `npm run test:recovery-render` 실제 FFmpeg 출력 시험

제작·성능 시험은 이 작업 공간의 50~53번 생성 자료가 필요하다. 경로와 실행 조건은 시험 보고서를 참고한다.

## 55 · Language & Region

Use Ctrl+, or EN / KO on the status bar. Display language and project content are independent. [한국어](docs/USER_GUIDE_KO.md) · [English](docs/USER_GUIDE_EN.md) · [I18N verification](docs/I18N_TEST_REPORT.md).

## 56 · BARA CANVAS

프로젝트를 저장한 후 **파일 → BARA CANVAS에서 가져오기** 또는 **Ctrl+Shift+J**를 사용한다. [예제](docs/examples/BaraAsset/manifest.json), [사용 안내](docs/BARA_CANVAS_INTEGRATION.md), [호환성](docs/CANVAS_COMPATIBILITY.md), [검증 기록](docs/CANVAS_INTEGRATION_TEST_REPORT.md)을 제공한다. 파일 기반 기능은 CANVAS 설치 없이 사용할 수 있다.

Save the project and choose **File → Import from BARA CANVAS**. Open Linked Assets with **Ctrl+Shift+J**. See the [English guide](docs/USER_GUIDE_EN.md).

## 57 · BARA ENGINE / 3D Studio

Save a project, press Ctrl+Alt+3 and choose a supported ENGINE JSON, local glTF/GLB or the [sample](docs/examples/BaraScene/manifest.json). Add the scene before rendering. [Integration](docs/BARA_ENGINE_INTEGRATION.md) · [검증 결과](docs/ENGINE_INTEGRATION_TEST_REPORT.md)
