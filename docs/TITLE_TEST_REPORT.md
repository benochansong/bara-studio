# 15단계 타이틀 디자이너 검증

Windows 로컬 작업 폴더의 샘플 프로젝트와 출력물을 기준으로 작성했다. [검증 화면 모음](../verification/index.html#p15)에서 각 화면을 크게 볼 수 있다.

## 1. 구현한 기능

타이틀 추가와 화면 편집, 부분 서식, 글꼴, 반응형 배치, 그라데이션과 이미지 채움, 최대 여섯 겹의 외곽선과 그림자, 글로우, 하이라이트, 입체 표현, 모션, 카운터, 순위, 하단 자막, 설명선, 카드, 브랜드와 일괄 생성을 연결했다. 타이틀은 독립 클립으로 이동·분할·트림·복제·표시·잠금·그룹화할 수 있다. 다중 선택의 정렬과 간격 배분, 프로젝트 이력 및 저장을 지원한다.

## 2. 신규 파일

- src/shared/titles 아래 model.ts, rich.ts, layout.ts, paint.ts, graphics.ts, renderer.ts, motion.ts, numbers.ts, templates.ts, plan.ts
- src/main/services/titles.ts
- src/renderer/src/titles 아래 state.ts, titles.module.css, Library.tsx, Panel.tsx, Overlay.tsx, Editor.tsx, Style.tsx, Fields.tsx, Graphics.tsx, Motion.tsx, Brand.tsx, Batch.tsx
- tests/unit/titles.test.ts, tests/e2e/titles.spec.ts, tests/titleRender.test.ts, tests/titleComparison.test.ts, tests/fixtures/titles.mjs
- docs 아래 TEXT_ENGINE.md, FONT_MANAGER.md, TITLE_DESIGNER.md, TEXT_ANIMATION.md, NUMBER_COUNTER.md, RANKING_GRAPHICS.md, BRAND_KIT.md, AUTO_TITLE.md, TITLE_TEST_REPORT.md
- verification/titles 아래 화면·측정 자료 및 test-output 아래 15절의 프로젝트별 Media, Exports, Reports와 프로젝트 파일

## 3. 변경 파일

- src/shared 아래 project.ts, render.ts, bridge.ts, transitions/timing.ts
- src/main 아래 index.ts, services/files.ts, render/engine.ts, render/motion.ts, render/plan.ts 및 src/preload/index.ts
- src/renderer/src 아래 preview/engine.ts, preview/provider.ts, preview/render.ts, timeline/ranges.ts, timeline/commands.ts, timeline/editing.ts, timeline/trim.ts, features/commands.ts, i18n/en.json, i18n/ko.json
- 같은 폴더의 components 아래 timeline/Tracks.tsx, timeline/Timeline.tsx, preview/Monitor.tsx, inspector/Inspector.tsx, media/Library.tsx, engine/Common.tsx
- tests/fixtures/continuity.mjs, tests/e2e/transitions.spec.ts, README.md, docs/ROADMAP.md, docs/DEVELOPMENT_LOG.md, docs/SHORTCUTS.md, docs/USER_GUIDE_KO.md, verification/index.html

## 4. 렌더링 구조

[텍스트 엔진](TEXT_ENGINE.md)은 문자 묶음의 실제 폭, 줄과 안전 영역을 계산하고 같은 프레임에서 모션과 키프레임을 평가한다. Canvas 2D와 네이티브 Canvas가 같은 좌표와 그리기 규칙을 사용한다. 인코딩에는 기존 RenderPlan, Queue와 FFmpeg를 사용했다. DOM의 선택 테두리와 가이드는 포함되지 않는다.

## 5. 한글 입력

Electron에서 조합 시작, ㄱ과 기, 기술과 기술직으로 이어지는 갱신, 조합 중 Enter와 조합 완료 이벤트를 주입했다. 두 줄 입력, 대한민국 선택과 밑줄, 혼합 문자, 한글 자모, 붙여넣기, 입력 취소와 복원 및 저장 결과를 검사했다. 가족 이모지와 분해형 한글을 문자 묶음 하나로 처리했다. 물리 키보드로 Windows IME 후보창을 조작하는 시험은 하지 않았다.

## 6. 시스템 글꼴

네이티브 엔진이 84개 패밀리를 열거했다. Electron에서도 Malgun Gothic을 확인했다. 잘못된 글꼴명과 누락된 부분 이미지가 각각 missingFont와 titleImage로 차단됐다. Windows의 malgun.ttf를 BARA malgun으로 읽어 브라우저와 네이티브에 반영했다. 새 프로필로 저장본을 열자 [글꼴 누락 안내](../verification/titles/missing.png)가 표시됐다. [글꼴 관리](FONT_MANAGER.md)

## 7. 모션 40종

40개 모두 개별 시간 표본의 픽셀 변화와 되감기 재현성을 검사했다. 등장, 강조, 퇴장의 구간과 단어, 문단, 줄, 글자, 선택 범위의 차이도 확인했다. [전체 목록](TEXT_ANIMATION.md)

## 8. 템플릿 80종

각 항목의 스키마, 실제 그림, 반복 프레임 일치와 세로 배치를 검사했다. 80개 가로와 80개 세로의 출력용 배치에서 넘침 판정이 없었다. 디자인별로 30프레임씩 두 시퀀스의 MP4를 제작했다. [가로](../verification/titles/templates.png) · [세로](../verification/titles/portrait.png) · [제작법](TITLE_DESIGNER.md)

## 9. 숫자 카운터

1억 원, 100%, 10위에서 1위까지 감소, 10만 달러, 1억 2,500만 원의 다섯 보간 사례를 검사했다. 25.75%, +12.5%, -8.25%, 750만 원, 2027년, 12자리 소수와 큰 정수, 음수 내림, 윤년 2월 29일도 통과했다. 데모의 원화와 25.5%는 별도의 실제 출력 장면이다. [카운터](NUMBER_COUNTER.md)

## 10. 순위 그래픽

가상 직업 10개에 대해 10위부터 1위까지 3초씩 배치했다. 직업명, 금액, 순위와 설명은 시연용 가상 데이터로 표시했다. [실제 출력 화면](../verification/titles/ranks.png)

## 11. 브랜드

8개 기본 키트의 적용 및 연결, 이미지 참조를 검사했다. UI 시험에서 Premium Gold를 기본으로 지정했다. 순위 프로젝트는 Economic Blue와 연결했다. [키트 사용법](BRAND_KIT.md)

## 12. 자동 타이틀

CSV에서 두 개의 순위 카드를 미리 보고 두 카드 적용을 한 번에 취소·복원한 뒤 저장한 파일에 타이틀 15개가 남은 것을 확인했다. 잘못된 값, 시퀀스 변경에 따른 리비전 불일치, 잠금, 겹침, 취소된 계획은 거부했다. [자동 생성](AUTO_TITLE.md)

## 13. 카메라 및 전환

메인 데모의 카메라 12개와 전환 11개 아래에서 V4 타이틀은 화면 좌표를 유지한다. 순위 데모에서는 10개 모두 카메라를 따라가며 V1 전환 9개가 함께 출력됐다. 기존 Transform 키프레임과 분할된 타이틀의 시간 오프셋도 확인했다. 타자기, 흔들림, 글리치 및 네온의 시드와 커서 시간까지 분할 전후에 같은 프레임을 그리도록 수정하고 픽셀을 대조했다.

## 14. 500개 성능

100개와 500개에 대해 생성, 적용, 검증, 인코딩 및 재개방과 320×180에서 클립당 한 프레임 그리기를 측정했다. 500개를 150프레임씩 두면 30fps에서 41분 40초다. [반복 시험 기록](../verification/titles/batch.json)은 매 시험마다 다시 작성한다.

별도의 500초 프로젝트를 Electron 3840×2160 뷰포트에서 열어 처음과 마지막을 포함한 12개 위치를 역순과 정순으로 이동했다. 첫 단독 측정은 UI 입력부터 화면 갱신까지 64~136ms였다. 렌더러 작업 집합은 143,996 KiB에서 164,704 KiB로 증가했다. 브라우저 캐시와 화면 자원도 포함되므로 짧은 관찰로 메모리 누수 여부를 단정할 수 없다. [최근 탐색 기록](../verification/titles/editor-stress.json)

## 15. 실제 영상

각 행의 파일은 test-output/프로젝트명/Exports/프로젝트명.mp4에 있다. FFprobe에서 H.264와 AAC를 확인했다. 시간은 이 PC에서 출력 큐가 기록한 값이다.

| 프로젝트 | 크기 | 초 | 프레임 | 바이트 | 소요 초 |
|---|---|---:|---:|---:|---:|
| BARA_TITLE_DESIGN_DEMO | 1920×1080 | 60 | 1800 | 16927574 | 208.187 |
| BARA_TITLE_SHOWCASE | 1280×720 | 80 | 2400 | 2398729 | 63.028 |
| BARA_TITLE_SHOWCASE_VERTICAL | 720×1280 | 80 | 2400 | 2393308 | 62.145 |
| BARA_RANKING_DEMO | 1920×1080 | 30 | 900 | 6991010 | 16.799 |
| BARA_TEXT_STRESS_TEST | 1280×720 | 500 | 15000 | 11847687 | 88.705 |

모두 30fps다. [전체 파일의 FFprobe 결과](../verification/titles/streams.json)에서 정사각형 구간은 분수 프레임레이트 30프레임에 해당하는 영상 1.001초와 오디오 1초로 길이 차이가 1ms였다. 별도 구간 표본은 720p 24, QHD 25, UHD 60, 1080×1920 50 및 정사각 30000/1001 fps로 출력했다. 쇼케이스에는 점멸과 흔들림이 포함된다.

- [전체 프레임 검사](../verification/titles/continuity.json)에서 22,500프레임의 수가 맞았고 전체가 검게 나온 프레임은 없었다. 60초 데모의 48 kHz 오디오 11개 지점을 기준 믹스와 대조한 피크 오프셋은 모두 0샘플이었다.
- 가로와 세로 쇼케이스의 매 장면 18번 프레임을 원래 크기에서 다시 그려 압축 후 RGB와 대조했다. 평균 절대차는 [가로](../verification/titles/native.json) 1.508, [세로](../verification/titles/native_VERTICAL.json) 1.500이다. 배경과 RGB 거리 합이 30을 초과한 픽셀만 본 가장 큰 장면 평균 차이는 8.835였다.
- [미리보기 비교](../verification/titles/comparison.json)는 12개 장면마다 8개 시점을 320×180 RGB로 축소해 비교한다. H.264 압축, 색차 서브샘플링과 브라우저의 글자 안티에일리어싱 차이를 감안해 각 화면의 전체 채널 평균 절대차가 8/255를 넘으면 실패로 정했다. 96개 지점의 평균은 2.444/255, 가장 큰 프레임 평균은 3.112/255였다. [출력 사진](../verification/titles/encoded.png)과 [압축 전 그래픽](../verification/titles/design.png)도 확인했다. 이 표본 비교는 모든 글자의 모양이 완전히 같다는 보장이 아니다.

## 16. 검증 명령

npm run dev로 개발 창을 띄워 종료를 확인했다. npm run build로 실행 파일용 번들을 생성했다. npm run test는 20개 파일에서 904개 통과, Intel QSV 조건 한 건 건너뜀이다. 추가 네이티브 비교 시험 3개도 통과했다. npm run typecheck와 npm run lint를 통과했다. npm run test:e2e 전체 실행은 42개 중 41개 통과였다. 기존 데모의 조작 시험이 실패해 구형 제목의 배치 패널과 가로·세로 배율 연결을 복원했다. 재시험에서 발견한 전체 화면 Esc 가로채기도 수정했다. 수정 후 해당 시험과 타이틀 전용 5개는 각각 재실행해 통과했다.

## 17. 수정한 문제

기본 section 배경이 모니터를 가리던 문제를 편집 레이어에 투명 배경을 지정해 고쳤다. 프레임을 건너뛰어 재생할 때 직전 화면의 텍스트 잔상을 방지했다. 도구 모음의 T 버튼, 글꼴 파일명 충돌 방지, 부분 서식의 이미지 참조, 가운데 정렬 외곽선과 날짜 보간을 보완했다. 자동화에서는 타이틀과 시연 표시를 구별하고 드래그 직전에 존재하는 트랙을 대상으로 삼았다.

## 18. 기능상 제한

입력 중 textarea는 기본 서체로 편집하며 부분 효과는 합성 화면에서 확인한다. 입체 효과는 2.5D다. 복잡한 문자 연결과 양방향 조판, 세로쓰기에는 한계가 있다. 키트 로고와 별도 글꼴은 프로젝트에 포함되지 않는다. 고해상도 복합 효과의 실시간 재생 속도는 보장하지 않는다.

## 19. 환경상 미검증

물리 한글 IME, 모든 Windows 디스플레이 배율과 GPU 조합, 모든 글꼴 형식과 개별 문자, 장시간 반복에 따른 메모리 안정성은 확인하지 못했다. UI는 1280×720, 1920×1080, 2560×1440 및 3840×2160에서 자동화했다.

## 20. 실행

프로젝트 루트에서 START_BARA_STUDIO.bat을 실행하거나 Node 환경에서 npm run dev를 사용한다. Ctrl+, 설정에서 한국어를 선택한다.

## 21. 직접 확인

Ctrl+O로 test-output/BARA_TITLE_DESIGN_DEMO/BARA_TITLE_DESIGN_DEMO.barastudio를 연다. 신뢰하는 프로젝트의 미디어만 허용한다. 5초 장면을 두 번 클릭하고 부분 선택한 다음 Ctrl+U와 Ctrl+Enter를 누른다. 10초에서 카운터를, 45초에서 입체 제목을 본다. 50초에서 금색 순위 그래픽을 확인한다. 수정본은 다른 이름으로 저장한다.

## 22. 후속 단계

시간과 언어, 단어 정보는 자막 전용 데이터에서 관리하고 공통 글꼴, 배치, 모션과 렌더러는 재사용한다. 출력된 자막의 표시 시점과 편집기 시점을 같은 프레임 기준으로 비교한다.
