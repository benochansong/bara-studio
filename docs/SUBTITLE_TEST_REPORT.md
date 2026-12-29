# 16단계 자막 편집 및 출력 검증

Windows에서 로컬 Electron, FFmpeg, FFprobe와 실제 프로젝트로 확인한 결과다. [실행 화면](../verification/index.html#p16)에서 미리보기와 출력 표본을 비교할 수 있다.

## 1. 구현 범위

독립 자막 모델, 자막 작업 공간, 가상 목록과 전용 타임라인, 자동 생성과 검토, 일괄 교정, 화자·다국어, 단어 효과, 오디오 파형, 파일과 영상 출력을 연결했다. [편집기](SUBTITLE_EDITOR.md)에 작동 순서와 디자인 전체 목록을 수록했다.

## 2. 신규 파일

- src/shared/subtitles/ 아래 model.ts, timing.ts, edit.ts, segment.ts, plan.ts, styles.ts, renderer.ts, search.ts, keywords.ts, quality.ts, formats.ts, speech.ts, wave.ts
- src/renderer/src/subtitles/ 아래 Workspace.tsx, Inspector.tsx, Tracks.tsx, Timing.tsx, Timeline.tsx, Safe.tsx, Design.tsx, Auto.tsx, state.ts, jobs.ts, work.ts, subtitles.worker.ts, subtitles.module.css
- src/main/services/subtitles.ts, src/main/render/captions.ts
- tests/unit/subtitles.test.ts, tests/e2e/subtitles.spec.ts, tests/subtitlesRender.test.ts, tests/fixtures/subtitles.mjs, tests/fixtures/checkSubtitles.mjs
- docs/ 아래 SUBTITLE_ENGINE.md, SUBTITLE_EDITOR.md, KOREAN_SEGMENTATION.md, SUBTITLE_TIMING.md, WORD_HIGHLIGHT.md, KARAOKE_ENGINE.md, SUBTITLE_FORMATS.md, SUBTITLE_QUALITY_CHECK.md, SPEECH_PROVIDER.md, SUBTITLE_TEST_REPORT.md
- test-output/BARA_SUBTITLE_* 프로젝트 4개와 산출물, verification/subtitles/ 화면 및 JSON

## 3. 수정 파일

- src/shared/ 아래 project.ts, render.ts, bridge.ts, titles/model.ts, titles/paint.ts, titles/renderer.ts
- src/main/ 아래 index.ts, services/files.ts, render/engine.ts, render/graph.ts, render/motion.ts, render/plan.ts 및 src/preload/index.ts
- src/renderer/src/ 아래 preview/provider.ts, components/preview/Monitor.tsx, components/layout/Chrome.tsx, components/layout/Chrome.module.css, components/layout/Workspaces.tsx, components/engine/Common.tsx, stores/editor.ts, stores/preferences.ts, features/commands.ts, timeline/commands.ts, titles/Brand.tsx, i18n/en.json, i18n/ko.json
- tests/examplePipeline.ts, verification/index.html, README.md와 docs/ROADMAP.md, DEVELOPMENT_LOG.md, SHORTCUTS.md, USER_GUIDE_KO.md

## 4. 엔진 구조

시퀀스에 Book을 선택적으로 보관하고 편집·미리보기·출력에 동일한 활성 시간 인덱스를 사용한다. 화면에 보이는 행은 런타임 타이틀로 바꿔 기존 글자 배치와 렌더러를 사용한다. 손상된 자막은 격리하고 구형 프로젝트는 원래 시퀀스를 유지한다. [데이터 구조](SUBTITLE_ENGINE.md)를 참고한다.

## 5. 한국어 분할

실측 폭, 문자소와 문장 경계, 공백·조사 점수로 나눈다. 조합 자모, 이모지, 금액, 소수점 퍼센트, 영문 상표와 기술 직종을 시험했다. 원문을 다시 이어 일치 여부를 검증한다. 보호 표현과 경고 기준은 [분할 규칙](KOREAN_SEGMENTATION.md)에 정리했다.

## 6. 시간

시작 포함·종료 제외 규칙을 적용한다. 24, 25, 30, 50, 60과 24000/1001, 30000/1001, 60000/1001 각각 2,000개 시각을 밀리초로 변환한 뒤 원래 프레임과 비교했다. 원본 밀리초를 별도로 보관한다. 1프레임보다 짧은 구간의 저장과 분할·병합·이동·동기화를 시험했다.

## 7. 출처 구분

대본 배분과 데모 단어 시간은 추정이다. 실제 음성 인식 결과로 표시하지 않는다. 외부 자료, TTS, 인식, 강제 정렬과 수동 시각의 출처를 구분한다. 사용자가 지정한 출처의 진위나 의미 일치를 자동 판별하지 않는다.

## 8. 오디오 파형

데모 A1을 실제 FFmpeg로 읽어 20ms 단위로 표시했다. 좌우 채널, 임계값, 최소 무음 길이, 무음 가장자리 이동과 맞춤을 구현했다. 시작·끝 무음과 기준 이하 진폭을 단위 시험했다. [파형과 연결](SUBTITLE_TIMING.md)을 참고한다.

## 9. 단어별 강조

단어 수기·추정, 시간 조절, 분할·병합, 글자 범위와 부분 스타일을 지원한다. 본문 변경 시 살아 있는 범위만 매핑하고 재검토를 표시한다. 사용자 사전과 제외어, 금액·퍼센트 등의 우선순위와 검색을 시험했다. [적용 순서](WORD_HIGHLIGHT.md)를 참고한다.

## 10. 노래방

단어, 문자, 연속, 줄, 누적, 두 색상 모드에서 시간별 픽셀 변화와 역방향 재탐색 재현을 확인했다. 시각이 없는 문장은 단어 탭에서 시간을 먼저 넣는다. [채우기 계산](KARAOKE_ENGINE.md)을 참고한다.

## 11. 디자인

기본·유튜브·다큐와 뉴스·동적·쇼츠 50종 모두 실제 픽셀과 동일 시각 재평가를 시험했다. 41~50번은 세로 데모에 사용했다. 직접 수정 가능한 서식이며 브랜드 연동과 예외 스타일을 지원한다.

## 12. 모션

지정된 목록 20항목은 없음 1개와 효과 19개다. 각 항목에서 여러 시각에 픽셀을 비교하고 다시 처음으로 이동해 같은 그림인지 확인했다.

## 13. 이중 언어

45~50초 구간에 한국어와 영어를 함께 표시했다. 별도 언어 트랙 연결 이동, 화면 숨김과 출력 독립 선택을 시험했다. 5,000행 스트레스 프로젝트는 언어별 2,500행을 동시 표시한다.

## 14. 파일 호환성

SRT와 VTT를 네 프로젝트의 각 트랙에서 다시 읽어 문구의 양 끝 공백을 제외한 텍스트와 프레임을 비교했다. BOM, CRLF, 여러 줄, VTT 음성과 위치, 손상 블록, TXT·CSV·JSON·기본 ASS/SSA를 별도 시험했다. [지원 속성](SUBTITLE_FORMATS.md)을 참고한다.

## 15. 자동 생성

생성, 미리보기, 직렬화, 재생성, 취소, 충돌, 오래된 계획, 시간 부족, 잠긴 행 보호를 검사했다. 500·1,000·5,000행 대본을 생성해 계획을 적용하고 스키마까지 재검증하는 데 한 측정에서 각각 66·125·581ms, 인덱스 작성과 임의 조회 10,000회에 6·1·3ms가 걸렸다. 이 수치는 편집 화면을 그리는 시간과 별도다.

## 16. 20분 시험

300개 문장을 실측 폭으로 나누고 4초씩 배정해 36,000프레임을 출력했다. 같은 길이의 단위 시험에서 트랙 디자인과 사전 변경, 300건 치환, 5프레임 이동, 두 번째 트랙 추가, 프로젝트 및 SRT·VTT 복원과 5단계 전체 실행 취소·다시 실행을 확인했다.

## 17. 5,000행 시험

실제 프로젝트 크기는 5,533,076바이트다. 2개 언어 트랙과 단어 시각을 포함하며 화면은 보이는 행과 인접 행만 그린다. Electron에서 정규식 검색과 5,000건 치환에 각각 107ms와 547ms가 걸렸다. 실행 취소·다시 실행 후 마지막 행으로 이동했다. 렌더러 메모리는 173.0MiB에서 241.2MiB로 변했다. 메모리는 Electron 렌더러 작업 집합의 두 시점 값이며 장기 누수 판정값은 아니다. [측정 파일](../verification/subtitles/performance.json)에 프로세스별 값을 남겼다.

## 18. Whisper 준비

[연동 계약](SPEECH_PROVIDER.md)과 실제 시각 자료를 읽는 경로를 구현했다. 로컬 인식 모델, 화자 식별기와 번역기는 연결하지 않았다. 앱에 미연결 상태를 표시한다.

## 19. MP4 검증

| 프로젝트 | 해상도·30fps | 길이 | 프레임 | 첫 출력 소요 |
|---|---|---:|---:|---:|
| BARA_SUBTITLE_DEMO | 1920×1080 | 60초 | 1,800 | 20.86초 |
| BARA_SUBTITLE_SHORTS | 1080×1920 | 60초 | 1,800 | 11.68초 |
| BARA_SUBTITLE_LONGFORM | 1920×1080 | 1,200초 | 36,000 | 241.08초 |
| BARA_SUBTITLE_STRESS_TEST | 1280×720 | 2,000초 | 60,000 | 209.10초 |

기존 내보내기 경로로 H.264와 AAC를 출력했다. [FFprobe 결과](../verification/subtitles/streams.json)와 전체 99,600프레임 디코드에서 검은 프레임은 0개였다. 데모 12개 구간의 0·1·35·75·148·149번째 프레임을 추출해 인접 경계 전후와 중간을 프로그램 모니터와 비교했다. 320×180 RGB 기준 [72개 표본](../verification/subtitles/comparison.json)의 평균 절대 오차는 255 중 2.302, 최대 프레임 평균은 2.928이었다. [오디오 비교](../verification/subtitles/sync.json)는 합성 시험 신호 11곳에서 오프셋 0샘플이었다. 별도로 자막 없는 4초, 2개 mov_text 스트림 내장 6초, SRT와 VTT 각각 두 언어가 딸린 영상을 확인했다. 30000/1001 출력의 180프레임은 6.006초이며 원본 오디오는 6초다.

## 20. 빌드 및 회귀

npm run typecheck, npm run lint, npm run build 통과. npm run test는 1,010개 통과, Intel QSV 관련 1개 건너뜀. npm run test:e2e는 46개가 통과했다. 이후 파일 시험을 추가해 자막 E2E 4개를 다시 통과했다. EUC-KR 정상 행과 손상 행 분리, UTF-8 BOM과 CRLF 저장, 덮어쓰기 거부, VTT 재입력 충돌 차단까지 확인했다. 개발 실행은 npm run dev에서 실제 창을 확인했다. 동시에 켜진 개발 프로필의 디스크 캐시 경고가 있었고 테스트 창은 닫았다. 자동화 시험은 별도 프로필에서 실행했다.

## 21. 수정한 오류

자막 가이드의 불투명 배경을 제거해 모니터를 가리지 않게 했다. 정규식 원문을 먼저 검증하고 단어 경계 조건을 붙인다. 밀리초 단위의 아주 짧은 원본을 다시 내보낼 때 끝이 바뀌던 부분을 수정했다. 문구 변경과 분할 후 과거 줄바꿈 정보를 해제했다. 추가 언어의 기본 위치, 보간 명칭 순서와 단어 채우기 방향을 수정했다. FFprobe 언어 태그 구분자와 설정 화면 선택기도 실제 출력에 맞췄다.

## 22. 남은 제약

수동 확인이 필요한 항목은 새 고유명사, 화면을 넘는 복잡한 문구, 다중 언어의 배치, 프레임마다 변하는 그래픽과의 충돌이다. ASS의 고급 효과와 VTT CSS는 재현하지 않는다. 기기별 글꼴 대체에 따라 글자 폭이 달라진다. 프로젝트 파일 한도는 16MiB다. 인식과 자동 번역은 이번 단계의 인터페이스 범위다.

## 23. 환경상 미검증

물리 Windows 한글 IME와 모든 배율·GPU·글꼴 조합은 검증하지 못했다. 한글 입력은 Electron에서 조합 이벤트를 생성해 확인했다. 데모 자료는 실제 화자의 발화 정확도 시험이 아니다. 모든 영상 프레임을 사람이 개별 판독하지는 않았다.

## 24. 실행 방법

루트의 START_BARA_STUDIO.bat 또는 npm run dev로 시작한다. Ctrl+, 설정에서 한국어를 선택할 수 있다. 시험 재현에는 npm run typecheck, npm run lint, npm run test, npm run build, npm run test:e2e를 사용한다. 샘플 제작은 node tests/fixtures/subtitles.mjs, npx vitest run tests/subtitlesRender.test.ts, node tests/fixtures/checkSubtitles.mjs 순이다. 기존 결과가 있으면 내보내기를 건너뛰고 검증한다.

## 25. 직접 확인

Ctrl+O에서 test-output/BARA_SUBTITLE_DEMO/BARA_SUBTITLE_DEMO.barastudio를 열고 자막으로 이동한다. 20초에서 노래방, 30초에서 금액, 35초에서 퍼센트, 45초에서 두 언어를 본다. 파형을 누르고 첫 블록 오른쪽을 끌어 시간을 줄인 뒤 Ctrl+Z로 복원한다. 자동 탭에서 새 트랙으로 대본을 적용해 보고 파일 탭에서 VTT를 새 이름으로 저장한다.

## 26. 다음 단계

색상 처리 시 기본적으로 카메라·전환을 적용하는 영상 레이어와 그 뒤의 타이틀·자막 합성 순서를 구분한다. 자막 텍스트, 원본 시간과 표시 색상의 회귀 표본으로 위 프로젝트와 [품질 검사](SUBTITLE_QUALITY_CHECK.md)를 사용한다.
