# 56 · BARA CANVAS 통합 검증 기록

2026-12-28 Windows 로컬 개발 환경. 실제 CANVAS와 STUDIO를 각각 확인했다. 파일 기반 연동을 사용하며 직접 통신이나 외부 편집기의 저장 완료 응답은 제공하지 않는다. [시작 방법](BARA_CANVAS_INTEGRATION.md) · [예제 교환 폴더](examples/BaraAsset/manifest.json)

## 요청 항목별 결과

1. **기존 프로젝트 분석** Electron Main·Preload, React, Zustand, Zod, 프로젝트 v1, 기존 미디어 세션, 키프레임, 썸네일, 버전 이력과 렌더 엔진을 사용했다. 43단계 중립 교환 자료는 그대로 유지했다. Git 작업 트리는 기존 커밋이 없는 상태로 확인되어 56번 시작 직전의 파일 목록 및 수정 시각을 기준으로 집계했다.
2. **CANVAS 접근** 인접한 로컬 Bara-Canvas의 소스, 프로젝트 형식 문서, ZIP 내보내기 규약, Windows 실행 파일, 실제 배포 예제를 읽었다. CANVAS 저장소의 파일과 설치 설정은 바꾸지 않았다.
3. **연동 방식** [통합 계층](BARA_INTEGRATION.md)에서 사용자 선택 파일, 변경 감시, 레이어 패키지, 부분 네이티브 문서 읽기와 Windows 파일 인자 전달을 지원한다. 테스트 어댑터로 연결 상태를 만들지 않았다.
4. **지원 형식** PNG, JPEG, WebP, BMP, 제한 SVG, CANVAS v1 에셋 ZIP, 제한된 .bcanvas 1.0.0과 STUDIO의 [공통 선언 제안](BARA_ASSET_MANIFEST.md)을 읽는다. 상세 조건은 [호환성 표](CANVAS_COMPATIBILITY.md)를 따른다.
5. **신규 파일** 아래 신규 목록과 별도 시험 산출물에 기록했다.
6. **수정 파일** 아래 변경 목록에 기록했다. 실행 결과물과 의존성은 소스 집계에서 제외했다.
7. **프로그램 연결 관리** [환경 설정](../reports/screenshots/Canvas/Applications.png)에서 1.0.0-rc.1 탐색, 등록, 검사, 해제·재연결·초기화를 격리 프로필로 시험했다. 파일 대화상자와 등록 동의는 자동 시험에서만 제어했다. 디스크 검사와 실제 열기 검사를 구분한다.
8. **이미지 가져오기** [미리보기](../reports/screenshots/Canvas/Import.png), PNG·JPEG·WebP·BMP와 제한 SVG 디코딩, 원본 크기와 SHA-256 확인, 프로젝트 사본 생성을 시험했다.
9. **동적 연결** 동일 폴더 감시자 공유, 중복 알림 제거, 기록 후 다시 읽기, 변경 확인·자동·수동·잠금을 구현했다. [변경 비교](../reports/screenshots/Canvas/Compare.png)와 [운영 안내](DYNAMIC_ASSET_LINKING.md)를 참고한다.
10. **레이어 가져오기** 실제 CANVAS 배포 문서의 48×32 개별 레이어 3개와 합성본을 읽었다. 교환 예제의 마스크·반투명 그림과 15종 편집 가능한 프리셋을 시험했다. [레이어 안내](LAYER_IMPORT.md)
11. **레이어 변경** stable ID와 픽셀 해시로 로고만 갱신하고 그래프와 기존 키프레임을 보존했다. 단일 시퀀스 반영과 잠긴 트랙 분리를 확인했다. 삭제·순서·부모·혼합 변경은 사용자 검토 대상이다.
12. **벡터** 제한 도형의 정적 SVG를 읽고 위험한 참조, 이벤트, 스크립트, CSS를 거부했다. 보존본은 래스터다.
13. **투명도와 색상** 알파 마스크 모서리 0과 내부 255를 검사했다. sRGB 기반 RGB 결과를 비교했다. HDR, 인쇄 색상과 임의 ICC 프로필의 정확도는 검증하지 않았다.
14. **영상 프레임** [프로그램 모니터](../reports/screenshots/Canvas/Frame.png)에서 1920×1080 PNG와 frame.json을 생성하고 체크섬을 대조했다. 소스 원본 크기와 자막 제외 경로는 구현했으며 모든 소스 형식 및 프록시 조합은 시험하지 않았다.
15. **썸네일** 캡처 PNG를 [썸네일 스튜디오](../reports/screenshots/Canvas/Thumbnail.png)로 가져와 합성 작업본과 메타데이터를 확인했다. 후보 A/B/C 역할별로 관리한다. 기존 디자인에 모든 변경을 자동 전파하거나 업로드하는 기능은 없다.
16. **브랜드와 캐릭터** 기존 키트에 로고를 적용하는 UI를 시험했다. 현재 프로젝트의 캐릭터 참조 연결·장면 조회·참조 잠금·저장 후 재해석을 시험했다. 새로운 생성 요청이 없으며 다른 프로젝트를 수정하지 않는다.
17. **실행 취소와 버전** 자동 변경, Ctrl+Z, Ctrl+Y, 저장 판 복원과 수동 모드 복귀를 확인했다. 외부 원본 revision 2를 유지한 채 편집기에서 1로 돌아갔다. [저장 방법](ASSET_VERSION_MANAGEMENT.md)
18. **오프라인 복구** 격리 사본을 이동한 후 누락 표시, 개별 재연결, 파일명이 바뀐 폴더의 체크섬 일치 재연결을 시험했다. 프로젝트에 고해상도 PNG가 남는다. 외장 드라이브 분리나 OS 권한 강제 회수는 재현하지 않았다.
19. **패키징** [교환 패키지](BARA_ASSET_EXCHANGE.md)의 레이어, 미리보기와 선언을 다시 읽었다. 포함에 동의한 시험용 .bcanvas를 원본과 바이트 비교했다. 기존 프로젝트 보관은 프로젝트 미디어를 사용한다. 다른 PC로 이동해 재렌더하는 시험은 수행하지 않았다.
20. **실제 영상 출력** 아래의 두 차례 편집기 출력 비교와 [프레임 기록](../reports/canvas-frame-check.json)을 참고한다. 독립 영상 합성기를 쓰지 않았다.
21. **성능과 메모리** [측정 자료](../reports/canvas-scale.json)에서 원본 1,000개, 이미지 레이어 사용 5,000회, 중첩 시퀀스를 포함한 3개 시퀀스, UHD 그림 1개를 사용했다. 파일 생성과 가져오기 10.83초, 프로젝트 읽기·해석 85.1ms, 100개 변경 알림 수집 2.39초, 감시자 1→0, 테스트 프로세스 RSS 306→365 MiB였다. 해당 PC에서 한 차례 측정한 값이며 실시간 UI 첫 표시 시간, GPU 메모리, 누수 부재를 뜻하지 않는다.
22. **자동화** 전체 단위 62개 파일에서 3,111개 통과, 1개 건너뜀. 추가 네이티브·일반·프로젝트 선별 실행 25건 통과, 조건부 부하 시험 1건은 별도 활성화해 통과했다. 선별 Electron 시험은 설정, 파일, 썸네일, 버전, 실제 외부 앱과 편집기 출력이다. 전체 E2E 집계가 아니다.
23. **빌드** npm run typecheck, lint, i18n:check, i18n:report, build와 test:e2e 선별 실행에 성공했다. 영어·한국어 각 5,034키로 누락·빈 값·중복·변수·복수형·구조 오류 0개다. 기존 직접 표시 후보 572건과 미사용 후보 208건은 정적 검사 후보이며 [55번 범위](I18N_TEST_REPORT.md)를 참고한다.
24. **실제 앱 검증** 공식 로컬 배포 실행 파일에 시험 PNG 경로를 전달해 [실제 앱 창](../reports/screenshots/Canvas/Native.png) 및 문서 이름을 확인했다. 원본 그림 수정은 격리 시험에서 파일 생성기로 수행했다. 양 앱 간 무인 편집·저장·이벤트 왕복을 인증한 결과가 아니다.
25. **CANVAS 후속 개발** [협업 규격과 요구 사항](BARA_CANVAS_REQUIRED_CHANGES.md)에 내보내기, ID와 판 관리, 실행 인자, 기능 조회와 오류 응답 제안을 정리했다.
26. **미구현 및 제한** 특수 그룹과 텍스트·벡터의 원본 편집 모델, 서체 왕복, 단일 레이어 및 투명 영상 캡처, 다중 프로젝트 참조 검색과 원본 속성의 자동 병합은 제공하지 않는다. 감지 시 패키지 전체를 읽을 수 있고 PNG 반영은 선택 단위다. 동시 중단·복구 중 재종료·장치 분리·8K·특정 GPU의 장시간 검증도 남아 있다. 완전한 사용자 시나리오별 미술 작업 범위는 아래에 구분했다.
27. **다음 준비 상태** 공통 어댑터와 선언 스키마를 재사용할 수 있다. 57단계 구현을 시작하지 않았다.

## 편집기 출력 비교

첫 실행 [결과](../test-output/Canvas56-Z65U83/comparison.json)와 미리보기 비교를 추가한 [두 번째 결과](../test-output/Canvas56-qRnFQ0/comparison.json)의 영상 스트림 해시가 판별로 일치했다. 프로젝트는 1920×1080, 30fps, 30초, 900프레임이다. 영문·한글, 이중 자막, 경제 뉴스 로고, 그림자와 마스크, 그래프, 차트, 카운터와 패럴랙스 키프레임을 사용했다. 세 파일의 오디오 길이도 30초다.

| 판 | 3초 프레임 | 디코딩된 영상의 SHA-256 | 첫 미리보기와 첫 출력 프레임의 RGB 평균 절대 차이 |
| --- | --- | --- | --- |
| [최초 MP4](../test-output/Canvas56-qRnFQ0/Exports/Original.mp4) | [원본](../test-output/Canvas56-qRnFQ0/Original.png) | 583eb28e6ea9193c5deecd05911ebfaf8a60475a1b5a4225eacaa909bf571225 | 1.7904 |
| [변경 MP4](../test-output/Canvas56-qRnFQ0/Exports/Changed.mp4) | [변경](../test-output/Canvas56-qRnFQ0/Changed.png) | 58b4e1e650855dbc744f43ec0129afa9e2be40532dd8a5b798a6988812bef5cf | 1.7859 |
| [취소 MP4](../test-output/Canvas56-qRnFQ0/Exports/Undo.mp4) | [복원](../test-output/Canvas56-qRnFQ0/Undo.png) | 583eb28e6ea9193c5deecd05911ebfaf8a60475a1b5a4225eacaa909bf571225 | 1.7904 |

3초 위치의 최초와 변경 프레임에서 좌상단 780×340 영역의 RGB 채널 평균 차이는 18.871, 바깥은 0.466이었다. 80 이상 달라진 채널은 x 87~543, y 66~167 범위에 집중됐다. 영역 밖에도 25를 넘은 채널이 9개 있어 모든 배경 픽셀이 같지는 않다. 같은 위치의 최초와 취소 프레임은 RGB 전체가 일치했다. 저장 및 재실행 후 원래 revision 1을 확인했다. 미리보기 평균은 모니터 크기로 맞춘 첫 프레임의 비교로 전체 시간의 동등성 검사는 아니다.

## 프로젝트 시나리오와 재현

- A~D는 기존 Newssue_Economic_Test, BARA_BALANCED_GROWTH_QA, KidoSong_Multi_Sequence_Test, BARA_CAREER_TOP10_QA를 메모리에 복제하고 같은 두 레이어 시험 디자인으로 업데이트했다. 편집 전 프로젝트의 트랙과 다른 시퀀스 보존, 잠긴 그래픽, 변경된 이미지, 키프레임과 프로젝트 재해석을 확인했다. 캐릭터 참조 검사는 별도 시험 프로필을 사용했다. 각 시나리오의 인물·유화·표정별 디자인, 직업별 아이콘 10종, 개별 영상 출력과 모든 썸네일 변형을 각각 제작한 결과는 아니다.
- E는 1,000개 파일에 대한 별도 부하 시험이다. 5,000개 동시 네이티브 레이어를 한 문서에 가져오는 경우와 구분한다. 대부분 작은 그림이고 1개가 3840×2160이다.
- 전체 단위는 npm test, 추가 시험은 npx vitest run tests/native56.test.ts tests/projects56.test.ts tests/unit/exchange56.test.ts로 실행한다. 환경 변수 BARA_LINK_STRESS=1일 때 부하 시험도 실행한다. 로컬 기존 프로젝트와 CANVAS 예제가 없는 시험은 조건부로 건너뛴다.
- npm run test:e2e -- canvas56.spec.ts versions56.spec.ts exports56.spec.ts --workers=1로 편집기를 검사한다. 별도 native56.spec.ts는 실제 앱이 있고 BARA_CANVAS_LOCAL=1인 경우에만 실행한다. 56단계 기본 실행에는 사용자 프로젝트, 유료 요청, 서버 업로드가 필요 없다.
- 추가 산출물은 reports/canvas-frame-check.json, reports/canvas-scale.json, reports/screenshots/Canvas 아래 Applications, Compare, Frame, Import, LayersKO, Native, Thumbnail PNG다. 시험용 프로젝트·영상은 test-output, 명령 로그는 .tools 아래에 두었다. Git에 포함되지 않은 로컬 기록의 링크는 다른 PC에서 열리지 않을 수 있다.

## 신규 파일 43개

- src/main/exchange/app.ts
- src/main/exchange/decode.ts
- src/main/exchange/native.ts
- src/main/exchange/package.ts
- src/main/exchange/safe.ts
- src/main/exchange/service.ts
- src/main/exchange/watch.ts
- src/shared/exchange/model.ts
- src/shared/exchange/profiles.ts
- src/shared/exchange/timeline.ts
- src/renderer/src/exchange/controller.ts
- src/renderer/src/exchange/Importer.tsx
- src/renderer/src/exchange/labels.ts
- src/renderer/src/exchange/Links.tsx
- src/renderer/src/exchange/panel.css
- src/renderer/src/exchange/Panel.tsx
- src/renderer/src/exchange/Profiles.tsx
- src/renderer/src/i18n/locales/en-US/canvas.json
- src/renderer/src/i18n/locales/ko-KR/canvas.json
- docs/ASSET_VERSION_MANAGEMENT.md
- docs/BARA_ASSET_EXCHANGE.md
- docs/BARA_ASSET_MANIFEST.md
- docs/BARA_CANVAS_INTEGRATION.md
- docs/BARA_CANVAS_REQUIRED_CHANGES.md
- docs/BARA_INTEGRATION.md
- docs/CANVAS_COMPATIBILITY.md
- docs/CANVAS_INTEGRATION_TEST_REPORT.md
- docs/DYNAMIC_ASSET_LINKING.md
- docs/FRAME_EXCHANGE.md
- docs/LAYER_IMPORT.md
- docs/examples/BaraAsset/manifest.json
- docs/examples/BaraAsset/layers/badge.png
- docs/examples/BaraAsset/layers/figure.png
- docs/examples/BaraAsset/layers/mask.png
- tests/exchangeFixture.ts
- tests/native56.test.ts
- tests/projects56.test.ts
- tests/e2e/bilingual.ts
- tests/e2e/canvas56.spec.ts
- tests/e2e/exports56.spec.ts
- tests/e2e/native56.spec.ts
- tests/e2e/versions56.spec.ts
- tests/unit/exchange56.test.ts

## 수정 파일 27개

- src/main/index.ts
- src/preload/index.ts
- src/shared/bridge.ts
- src/shared/project.ts
- src/main/media/session.ts
- src/main/render/engine.ts
- src/renderer/src/App.tsx
- src/shared/thumbnail/ipc.ts
- src/renderer/src/features/commands.ts
- src/renderer/src/i18n/index.ts
- src/renderer/src/preview/engine.ts
- src/renderer/src/stores/editor.ts
- src/renderer/src/thumbnail/Inspector.tsx
- src/renderer/src/thumbnail/session.ts
- src/renderer/src/thumbnail/Source.tsx
- src/renderer/src/components/dialogs/Dialogs.tsx
- src/renderer/src/components/media/Browser.tsx
- src/renderer/src/components/preview/Controls.tsx
- docs/BARA_CANVAS_BRIDGE.md
- docs/DEVELOPMENT_LOG.md
- docs/ROADMAP.md
- docs/SHORTCUTS.md
- docs/USER_GUIDE_EN.md
- docs/USER_GUIDE_KO.md
- tests/e2e/exports55.spec.ts
- scripts/i18n55.mjs
- README.md
