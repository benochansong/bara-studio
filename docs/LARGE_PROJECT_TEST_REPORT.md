# BARA STUDIO
## PHASE 6 — LARGE SCALE PROJECT OPTIMIZATION REPORT

2026-12-28 · Windows 로컬 시험 · **종합 판정은 부분 구현**이다. 1만 클립 구조, 편집과 재개방, 실제 30분 MP4 전체 출력은 통과했다. 3시간 연속 소리와 전체 프로그램 출력은 미검증이다. [실측 표](LARGE_PROJECT_PERFORMANCE.md) · [한국어 사용법](USER_GUIDE_KO.md) · [52번 결과](PROXY_CACHE_TEST_REPORT.md)

### 구현과 검증

1. **구조 분석 · 구현 및 검증 완료** Electron Main이 파일을 관리하고 preload를 통해 검증한 자료를 React와 Zustand에 전달한다. 실제 편집은 Project.sequences와 활성 시퀀스 기반이다. [구조와 이행](LARGE_PROJECT_ARCHITECTURE.md).
2. **기존 병목 · 구현 및 검증 완료** 선택마다 전체 클립 배열을 만들고 레인 재진입 시 정렬을 반복했다. 큰 세로 준비 영역과 전체 이력 검증, 앱 시작 시 프로세스 실행 지연을 확인했다. [변경 전](LARGE_PROJECT_BASELINE.md).
3. **환경** Windows x64, Node 24.24.0, Electron, Chromium, Vitest, Playwright, 로컬 FFmpeg와 FFprobe. Radeon 880M 및 RTX 5060 Laptop PC. 제작 시험은 CPU, UI는 1920×1080이다.
4. **새 기능 · 부분 구현** 배열별 인덱스, 가시 범위, 개요, 한영 통합 패널, 연결된 시퀀스, 일괄 작업, 보관과 변경 추적을 추가했다. [패널](../reports/screenshots/Large/Panel.png) · [개요](../reports/screenshots/Large/Navigator.png).
5. **생성 파일** 아래 신규 목록. 시험 산출물은 reports 및 test-output/Phase53에 별도로 보관한다.
6. **수정 파일** 아래 수정 목록. 커밋이 없는 작업 트리에서 53번 직전의 파일 목록과 변경 시각을 비교했다.
7. **추가 라이브러리** 없음. 기존 Zod, Canvas, node:worker_threads, Electron과 시험 도구를 사용했다.
8. **가상화 · 구현 및 검증 완료** [행과 클립](TIMELINE_VIRTUALIZATION.md), [그리기](TIMELINE_RENDERING.md). 화면과 준비 영역의 버튼 1,000→500개, 행 10→5개. 선택 ID는 화면 밖에서도 유지한다.
9. **클립 인덱스 · 구현 및 검증 완료** [방식](CLIP_INDEXING.md). 정렬·누적 최대 끝점과 배열 캐시를 사용한다. 2천 개 겹침 입력과 3시간의 7개 위치에서 단순 순회 결과와 대조했다.
10. **스크롤 · 구현 및 검증 완료** 32단계 2프레임 간격 시험과 별도 60단계 연속 갱신 시험을 구분했다. 초기 시행과 재측정, 지연 분포는 [계측](LARGE_PROJECT_PERFORMANCE.md)에 있다.
11. **확대와 축소 · 구현 및 검증 완료** 포인터 중심 휠 입력 각 10회에서 배율 변경과 선택 유지를 검사했다. 모든 화면 배율이나 장치 조합은 시험하지 않았다.
12. **미디어 라이브러리 · 부분 구현** 52번에서 만든 실제 PNG 100장으로 500개 클립을 구성했다. 1만 개 서로 다른 동영상의 동시 로딩 시험은 하지 않았다.
13. **지연 로딩 · 부분 구현** [기존 미디어 가상화와 프록시](LAZY_MEDIA_LOADING.md)를 유지하고 탐색에 메타데이터와 사용처 맵을 활용했다. 프로젝트 파일 자체는 통째로 읽는다.
14. **자막 · 구현 및 검증 완료** 한글 자막 1만 건, SRT와 VTT 각각 1만 구간. 5천 건에 스타일을 바꾸고 직렬화·재검증 후 전체 ID, 시간, 문장, 서식을 대조했다. [조회와 편집](../reports/project-lookups.json).
15. **키프레임 · 부분 구현** 그래프가 조밀한 경우 픽셀별 표시량을 줄인다. 실제 데이터와 평가기는 유지한다. 단일 채널에 10만 점을 모은 편집은 미검증이다.
16. **다중 시퀀스 · 구현 및 검증 완료** [탭](MULTI_SEQUENCE.md)과 [트랙 관리](TRACK_MANAGER.md). 13개 시퀀스 프로젝트 저장·복원, 오프닝·에피소드 10개·엔딩 참조를 확인했다.
17. **중첩 · 부분 구현** [부모에 잠긴 트랙을 배치](NESTED_SEQUENCE.md)한다. 자식 편집 전파와 순환 거부, 동일 자식 2회 배치와 12초 실제 출력 통과. 단순 30→60 fps는 구조 시험이다.
18. **복합 클립 · 부분 구현** [그룹화와 분리](COMPOUND_CLIPS.md) 및 [실제 UI](../reports/screenshots/Large/Compound.png). 연동 A/V를 묶고 저장·재실행·분리했다. 부모의 별도 레인 배치로 가림 순서가 달라질 수 있다.
19. **챕터 · 부분 구현** [생성과 교환](CHAPTER_MANAGEMENT.md), 이동·확대·목록 복사. 잠금 또는 경계 침범을 거절한다. 모든 리플 편집을 자동 추적하지 않는다.
20. **멀티캠 · 부분 구현** [2~4개 수동 전환](MULTICAM_EDITING.md). 두 테스트 영상의 30프레임 전환 뒤 저장과 기준 음성 하나 유지를 확인했다. 자동 정렬과 동시 각도 모니터는 미구현이다.
21. **통합 검색 · 부분 구현** [검색 범위](PROJECT_SEARCH.md). 1만 번째 클립을 찾아 실제 선택했다. 시간 없는 대본의 정확한 장면 매핑은 지원하지 않는다.
22. **스마트 폴더 · 구현 완료 / 실행 검증 필요** [규칙 저장과 필터](SMART_BINS.md). 각 필터의 모든 조합에 대한 Electron 회귀 검증은 남아 있다.
23. **일괄 편집 · 부분 구현** 전체, 반전, 같은 자료, 라벨과 배율. 1천 개 변경을 한 단계로 취소·재실행했다. 임의의 효과 체인 일괄 추가 기능은 미구현이다.
24. **증분 저장 · 부분 구현** [변경 범위 기록](INCREMENTAL_SAVE.md). 최종 저장은 검증과 백업, 임시 파일 동기화, 교체를 거치는 전체 스냅샷이다. 변경 블록만 쓰거나 저널로 복원하지 않는다.
25. **이력 · 구현 및 검증 완료** [구조 공유와 선별 검증](HISTORY_OPTIMIZATION.md). 100클립에서 연속 1천 단계, 1만 클립에서 1천 개 일괄 변경을 별도로 검증했다. [결과](../reports/history-performance.json).
26. **보관과 재연결 · 부분 구현** [수집 절차](PROJECT_ARCHIVE.md). 이름이 같은 원본 2개의 사본을 구분해 검증했다. 복원본과 원본의 12초 출력 해시가 같다. 다른 PC와 물리 디스크 분리 시험은 추가 환경이 필요하다.

27. **100클립 · 구현 및 검증 완료** 10트랙, 200자막, 1천 키. [열기](../test-output/Phase53/after/Large_Project_100_Clips.barastudio).
28. **500클립 · 구현 및 검증 완료** 20트랙, 1천 자막, 5천 키. [열기](../test-output/Phase53/after/Large_Project_500_Clips.barastudio).
29. **1천 클립 · 구현 및 검증 완료** 30트랙, 2천 자막, 2만 키. [열기](../test-output/Phase53/after/Large_Project_1000_Clips.barastudio).
30. **5천 클립 · 구현 및 검증 완료** 50트랙, 5천 자막, 5만 키. [열기](../test-output/Phase53/after/Large_Project_5000_Clips.barastudio). 저장과 로딩이 느려졌다.
31. **1만 클립 · 구현 및 검증 완료** 100트랙, 1만 자막, 10만 키. [열기](../test-output/Phase53/after/Large_Project_10000_Clips.barastudio). 텍스트 기반의 편집 가능한 구조이며 미디어 파일 1만 개의 시험과 구별한다.
32. **10만 키 · 구현 및 검증 완료** 1만 개 채널의 선형 보간 중점 9만 개 최대 오차 0. [시간 순회](../reports/timeline-index-validation.json).
33. **1시간 · 부분 구현** [균형잡힌 성장](../test-output/Phase53/Balanced_Growth_LongForm_Test/Balanced_Growth_LongForm_Test.barastudio) 합성 이미지 100장, 500클립, 1천 자막, 1만 키, 20장. 끝 6초만 실제 출력했다.
34. **3시간 구조 · 구현 및 검증 완료** [복합 스트레스 파일](../test-output/Phase53/BARA_TIMELINE_STRESS_TEST.barastudio)에 자동화, 중첩, 100챕터와 마커를 넣었다. 324,000프레임 기본 구조에서 0, 30, 60, 90, 120, 150분과 2:59:59의 48 kHz 샘플 왕복 일치. 별도 희소 프로젝트의 끝 6초는 첫 6초 기준과 파일 해시가 같다.
35. **로딩** 재측정 1만 클립 303→257 ms. 앱에서 첫 클립을 확인하기까지 최종 1.53~1.59초였다.
36. **저장** 재측정 1만 클립 686→673 ms, 5천 클립 363→388 ms. 장편 출력과 겹친 첫 시험도 보존했다.
37. **응답** 1만 클립 1천 개 이동과 이력 524→352 ms. 연속 스크롤 간격 중앙값 47.85~49.95→33.4~35.4 ms. [원자료](../reports/timeline-virtualization.json).
38. **메모리** 벤치 프로세스 누적 최대 RSS 597→592 MiB. 앱별 작업 집합 합산 표본 최대 2,456→2,671 MiB로 증가했다. 공유 페이지 중복 가능. 전용 VRAM은 미측정이다.
39. **실제 영상** 아래 8개 MP4 경로와 [파일 크기, 해시, FFprobe 결과](../reports/large-project-export.json). 1920×1080, 30 fps, 전부 프레임 수와 스트림 길이 확인. 처음·중간 양쪽·끝 [32장](../reports/screenshots/Large/Frames) 확인.
40. **프로젝트** 27~34번 링크, [13개 시퀀스](../test-output/Phase53/KidoSong_Multi_Sequence_Test/KidoSong_Multi_Sequence_Test.barastudio), [30분 경제 시험](../test-output/Phase53/Newssue_Economic_Test/Newssue_Economic_Test.barastudio), [중첩](../test-output/Phase53/Nested_Sequence_Test/Nested_Sequence_Test.barastudio), [복합](../test-output/Phase53/Compound_Clip_Test/Compound_Clip_Test.barastudio), [카메라](../test-output/Phase53/Camera_Angles.barastudio), [보관본](../test-output/Phase53/Large_Project_Archive_Test/BARA_Archive_d48804eb-5646-436a-8ed7-24b616ebcd19/Archive.barastudio).
41. **자동화** 타입, 린트, 빌드, 개발 창, 선택 E2E, smoke 통과. 전체 단위 59파일 3,063건 통과, QSV 1건 생략. 이후 추가 테스트는 별도 실행했다. 통합 154건, 시간축 최종 29건, 장편·복합·디코딩·대량 서식 검사를 통과했다. 별도 전체 표지 제작은 smoke에서 생략됐다. 최종 작업 스레드 변경 후 타입·린트·빌드, 선택·확대·스크롤 2회, 보관 재실행 및 실제 편집→저장→출력→재가져오기를 다시 통과했다. 전체 E2E를 모두 실행한 것은 아니다.
42. **수정한 오류** 시험 미디어 배열을 직접 수정해서 인덱스가 낡은 문제를 불변 교체로 고쳤다. 타입 오류, 구조 검증 누락 가능성과 FFmpeg 기능 검사 중 메인 스레드 지연을 수정했다.
43. **잔여 성능 문제** 전체 파일 검증과 IPC 전달, 메모리 증가, 밀집한 화면의 그리기, 일괄 이력 기록, 일부 규모의 저장·로딩 회귀가 남았다.
44. **부분 구현과 미구현** 시퀀스 합성과 카메라, 참조·진단, 증분 저장은 부분 구현이다. 부분 파일 로드, 작업 중 자동 복구, 전용 VRAM 계측, 모든 자료의 의존성 그래프는 미구현이다. [세부 제한](KNOWN_LIMITATIONS.md).
45. **실행** 저장소에서 npm run dev 후 Ctrl+O로 위 파일을 연다. 타임라인의 프로젝트 성능 버튼에서 검색과 시퀀스를 연다. [가이드 20개 항목](USER_GUIDE_KO.md)과 아래 재현 순서를 참고한다.
46. **54번 준비 · 부분 구현** 변경 정보, 저장 revision과 세션, 전체 저장 및 체크포인트를 제공한다. ProjectRecoveryContext의 모든 필드를 채우거나 장애 복구로 사용하는 것은 다음 단계다.

### 검증한 영상

|프로젝트와 링크|실제 구간|검사 내용|
|---|---|---|
|[기본](../test-output/Phase53/Timeline_Virtualization_Test/Exports/Timeline_Virtualization_Test.mp4)|6초 180f|서로 다른 패턴, 자막, 주기적인 소리|
|[복합](../test-output/Phase53/Compound_Clip_Test/Exports/Compound_Clip_Render_Test.mp4)|6초 180f|기본과 동일 해시|
|[장시간 위치](../test-output/Phase53/Long_Form_Sync_Test/Exports/Long_Form_Sync_Test.mp4)|323820~324000 직전 180f|기본과 동일 해시|
|[중첩](../test-output/Phase53/Nested_Sequence_Test/Exports/Nested_Sequence_Render_Test.mp4)|12초 360f|같은 자식 2회|
|[보관 복원](../test-output/Phase53/Archive_Verification/Exports/Archive_Restore.mp4)|12초 360f|중첩과 동일 해시|
|[경제 시험](../test-output/Phase53/Newssue_Economic_Test/Exports/Newssue_Economic_30min.mp4)|30분 전체 54,000f|10챕터, 예시 데이터 정지 카드 30장과 한글 자막, 무음 트랙|
|[이미지 중심](../test-output/Phase53/Balanced_Growth_LongForm_Test/Exports/Growth_Sample.mp4)|마지막 6초 180f|1시간 구조의 마지막 장면|
|[에피소드](../test-output/Phase53/KidoSong_Multi_Sequence_Test/Exports/Episodes_Sample.mp4)|5490~5670 직전 180f|첫 두 에피소드 경계|

실제 RenderPlan과 제품 출력 경로를 썼다. 모두 FFprobe로 프레임을 세고 처음 5개는 FFmpeg -xerror로도 전 구간을 검사했다. 실사용자 소재나 음성, 음악을 넣은 완성 콘텐츠는 이번 시험에 포함하지 않았다.

### 재현 순서

1. npm run typecheck, npm run lint, npm test, npm run test:integration, npm run test:timeline, npm run build. 회귀 실행에서는 단위 워커를 3개로 제한했다.
2. npm run benchmark:large-project 다음 npm run benchmark:timeline. 보존한 52번 소스 비교와 추가 실행은 별도 폴더와 환경 변수 BARA_BASELINE, BARA_TEST_AUTO_DIR, BARA_REPEAT를 썼다. node scripts/summary53.mjs로 표를 생성한다.
3. 로컬 FFmpeg·FFprobe 및 52번 benchmark:cache 출력을 준비한 환경에서 npm run test:sequences 다음 npm run test:large-project. PowerShell에서 `$env:BARA_FULL53='1'`을 지정하면 긴 출력까지 수행한다. 이후 `npx --no-install vitest run tests/decode53.test.ts`로 장편을 검사한다. 재실행 시 테스트 폴더와 보고서는 새로 기록될 수 있다.
4. npm run test:e2e -- large53.spec.ts compound53.spec.ts interaction53.spec.ts --workers=1 및 npm run test:smoke. 시험 시에는 빌드 후 파일별 실행도 사용했다.

### 10개 승인 기준

|Gate|판정|근거|
|---|---|---|
|1 가상화|PASS|1만 클립, 확대·스크롤·화면 밖 검색 선택|
|2 인덱스|PASS|순회 대조, 불변 배열 변경 후 재조회|
|3 규모|PASS|다섯 크기 저장·재개방|
|4 시퀀스|PARTIAL|사용과 전파·순환 거부 확인, 고급 믹싱 제한|
|5 대량 편집|PASS|구조와 편집 시험 범위에서 1만 자막, 10만 키, 이력 확인|
|6 자원|PARTIAL|가시 영역과 프록시 재사용, 앱 메모리 증가와 정리 장기 시험 잔여|
|7 장시간 정확성|PARTIAL|시간 왕복 및 끝 구간 출력, 3시간 연속 출력 미검증|
|8 안전성|PARTIAL|보관본 및 기존 프로젝트, 저장 티켓, 재연결 시험. 다른 PC 미검증|
|9 렌더|PARTIAL|8개 디코딩과 30분 전체 출력, 전 조합 미리보기 일치 미검증|
|10 계측|PARTIAL|이전과 이후 실측 및 악화 항목 공개, VRAM·장시간 누수 시험 잔여|

## 신규 파일 45개

- src/main/engine/discover.ts
- src/main/engine/discoveryWorker.ts
- src/main/large/archive.ts
- src/main/large/journal.ts
- src/shared/large/recovery.ts
- src/renderer/src/large/angles.ts
- src/renderer/src/large/catalog.ts
- src/renderer/src/large/changes.ts
- src/renderer/src/large/chapters.ts
- src/renderer/src/large/Navigator.tsx
- src/renderer/src/large/sequences.ts
- src/renderer/src/large/studio.css
- src/renderer/src/large/Tools.tsx
- docs/CHAPTER_MANAGEMENT.md
- docs/CLIP_INDEXING.md
- docs/COMPOUND_CLIPS.md
- docs/HISTORY_OPTIMIZATION.md
- docs/INCREMENTAL_SAVE.md
- docs/LARGE_PROJECT_ARCHITECTURE.md
- docs/LARGE_PROJECT_BASELINE.md
- docs/LARGE_PROJECT_PERFORMANCE.md
- docs/LARGE_PROJECT_TEST_REPORT.md
- docs/LAZY_MEDIA_LOADING.md
- docs/MULTICAM_EDITING.md
- docs/MULTI_SEQUENCE.md
- docs/NESTED_SEQUENCE.md
- docs/PROJECT_ARCHIVE.md
- docs/PROJECT_DEPENDENCIES.md
- docs/PROJECT_SEARCH.md
- docs/SMART_BINS.md
- docs/TIMELINE_RENDERING.md
- docs/TIMELINE_VIRTUALIZATION.md
- docs/TRACK_MANAGER.md
- tests/bench53.test.ts
- tests/decode53.test.ts
- tests/fixture53.ts
- tests/lookups53.test.ts
- tests/production53.test.ts
- tests/render53.test.ts
- tests/stress53.test.ts
- tests/e2e/compound53.spec.ts
- tests/e2e/interaction53.spec.ts
- tests/e2e/large53.spec.ts
- tests/unit/large53.test.ts
- scripts/summary53.mjs

## 수정 파일 26개

- src/shared/files.ts
- src/shared/project.ts
- src/main/engine/service.ts
- src/main/services/files.ts
- src/main/services/projects.ts
- src/renderer/src/animation/chart.ts
- src/renderer/src/features/projects.ts
- src/renderer/src/history/content.ts
- src/renderer/src/history/core.ts
- src/renderer/src/i18n/en.json
- src/renderer/src/i18n/ko.json
- src/renderer/src/stores/editor.ts
- src/renderer/src/stores/preferences.ts
- src/renderer/src/timeline/actions.ts
- src/renderer/src/timeline/commands.ts
- src/renderer/src/timeline/viewport.ts
- src/renderer/src/components/dialogs/Dialogs.tsx
- src/renderer/src/components/timeline/Timeline.tsx
- src/renderer/src/components/timeline/Tracks.tsx
- docs/DEVELOPMENT_LOG.md
- docs/KNOWN_LIMITATIONS.md
- docs/ROADMAP.md
- docs/SHORTCUTS.md
- docs/USER_GUIDE_KO.md
- README.md
- package.json

## 최종 질문 18개

|번호|질문|결과와 검증 근거|
|---|---|---|
|01|1천 클립 이상 열기|예. 1천·5천·1만 파일 디코딩과 1만 실제 앱 열기.|
|02|1만 구조 시험|통과. 100트랙, 324,000프레임과 저장 전후 일치.|
|03|보이는 구간만 그리는가|화면과 준비 범위를 그린다. 같은 배율에서 버튼 500개, 준비 폭 조절 가능.|
|04|수천 자막 검색·편집|예. 1만 검색과 5천 스타일 변경, 전체 재검사.|
|05|10만 키프레임 처리|분산 구조 통과. 선형 중간값 9만 개 대조.|
|06|다중 시퀀스|예. [13개 재개방](../reports/sequence-integration.json).|
|07|중첩 배치|예. 같은 하위 시퀀스의 두 위치 합성과 12초 출력.|
|08|복합 클립|예. 실제 음성과 영상 묶기, 재실행 후 분리.|
|09|상위 반영|예. 두 부모, 여러 단계의 길이 변경 전파 단위 시험 통과. 모든 편집 조합 검증은 남음.|
|10|장시간 음성 싱크|부분. 3시간 끝 위치 6초는 기준과 해시 동일. 연속 소리 시험은 아님.|
|11|Undo Redo|예. 1천 개 일괄 변경 복원, 작은 자료에서 1천 단계 왕복.|
|12|저장과 복원|시험 입력 일치. 모든 버전과 장애 조건의 무손실은 보장하지 않음.|
|13|미디어 동시 보관|예. 같은 이름의 다른 두 원본 SHA-256과 매니페스트 확인.|
|14|다른 경로에서 열기|같은 PC의 새 보관 폴더에서 재검증 및 렌더 일치. 다른 PC는 미검증.|
|15|모든 시퀀스 출력|활성 부모에 배치된 하위만 합성. 2회 참조 출력과 에피소드 경계 확인. 13개 전체 장편은 미검증.|
|16|실제 개선|반복 시험에서 스크롤, 확대, 1만 클립 조회와 이동은 개선. 일부 저장과 메모리는 악화.|
|17|주요 병목|전체 직렬화와 데이터 전달, 조밀한 레인 그리기와 대량 편집 이력 검증.|
|18|자동 저장과 장애 복구 준비|부분. revision 및 변경 추적과 체크포인트 왕복 완료. 53번 시점에 복구 저널과 자동 복원은 미구현.|
