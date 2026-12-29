# 49 · 썸네일 제작 스튜디오 검증 보고서

2026-12-28 · Windows · BARA STUDIO 0.10.0-alpha.0

[최종 제작 폴더](../test-output/Thumbnail49/Delivery_vz20wm) · [A/B/C 비교](../test-output/Thumbnail49/Delivery_vz20wm/Thumbnail_Comparison.png) · [편집 프로젝트](../test-output/Thumbnail49/Delivery_vz20wm/Thumbnail_Sample_Project.json) · [36장 커버](../test-output/Thumbnail49/Delivery_vz20wm/Thumbnail_Production_nZfKD4/03_Shorts_Cover) · [조작 안내](USER_GUIDE_KO.md)

## 결과와 범위

1. **기존 프로젝트 분석 결과** · 구현 및 검증 완료. Git main의 최초 커밋이 없는 기존 작업 트리를 유지했다. 02/03의 파일·미디어 검증, 04 모니터, 08 이력, 09 FFmpeg, 11/15/17의 변형·문자·보정, 31–42의 생성 흐름, 43 그래픽, 44·45 데이터와 순위, 46–48 영상 출력과 쇼츠 문맥을 검토했다. 96번은 제외했다.
2. **새 기능** · 구현 및 검증 완료. [작업 공간](THUMBNAIL_STUDIO.md)은 로컬 이미지·영상 선택에서 시안 편집, 비교, 검사, 재열기와 실제 파일 출력까지 이어진다. [한국어 화면](../verification/thumbnail49/Korean.png)을 확인했다.
3. **생성한 파일** · 구현 및 검증 완료. 아래 신규 목록과 별도 [결과 폴더](../test-output/Thumbnail49/Delivery_vz20wm)에 구분했다.
4. **수정한 파일** · 구현 및 검증 완료. 아래 수정 목록은 작업 시작 스냅샷과 비교했다. 기존 프로젝트의 파일 형식을 바꾸지 않았다.
5. **라이브러리** · 구현 및 검증 완료. 추가 설치 없음. 기존 @napi-rs/canvas와 image-size로 CPU 합성과 형식 검사를 하고, Zod와 기존 FFmpeg·FFprobe를 재사용했다.
6. **대표 프레임** · 구현 및 검증 완료. 실제 쇼츠 12편에서 각 6개 후보를 분석하고 선택 시점을 원본 크기로 다시 추출했다. 후보 시간은 아래 표를 참조한다. 특수한 가변 FPS 소스의 탐색 정확성은 실행 검증 필요.
7. **피사체 자동 탐지** · 부분 구현. 경계 집중 영역과 좌우 여백을 추정한다. 실제 얼굴·기계·제품 등의 분류 모델을 사용하지 않았다.
8. **배경 제거** · 부분 구현. 색상 키·연결 영역·마스크와 알파 합성을 구현했다. 실사 자동 분할은 추가 환경 필요.
9. **수동 마스크** · 구현 및 검증 완료. [투명 인물 PNG](../test-output/Thumbnail49/Delivery_vz20wm/Thumbnail_Transparent_Subject.png)는 작업 공간의 유화풍 인물에 다각형과 경계 처리를 적용했다. 알파 범위 0–255. 타원 드래그, 복원, 반전, 그룹, [마스크 패키지](../test-output/Thumbnail49/Delivery_vz20wm/Exchange_hTWMqt/Mask_ognyg9) 복원을 확인했다.
10. **보정·강조** · 부분 구현. 픽셀 보정과 그림자, 외곽선, 패턴, 자르기를 지원한다. 4K·8K 입력을 축소해 원본 바이트 불변을 확인했다. 모든 효과 조합에 대한 수치 일치 검사는 남아 있다.
11. **한글 조판** · 구현 및 검증 완료. [산업안전기사 이미지](../test-output/Thumbnail49/Delivery_vz20wm/Thumbnail_Education.png)에서 자격증명, 기계안전 제목과 차수 배지를 확인했다. 한영 혼합, 문자소 경계, 자동 줄바꿈과 누락 글꼴 경고를 검사했다.
12. **입체 효과** · 구현 및 검증 완료. 30개 스타일 코드를 실행했다. [중앙 숫자](../test-output/Thumbnail49/Delivery_vz20wm/Thumbnail_Career_C.jpg)에 2D 돌출과 음영을 적용했다. 원근과 입체는 평면 효과다.
13. **문구 생성** · 부분 구현. 제목·대본·수치 기반의 규칙으로 최대 10개를 제안한다. ‘50대 기술직’, ‘지금부터 준비할 기술직’, ‘작은 습관의 힘’을 적용했다. 모델 기반 의미 검증은 미구현.
14. **자동 구도** · 부분 구현. 20개 구도 선택지와 역할별 배치, 수동 수정 보호, 세로 전환을 지원한다. 시선 방향이나 얼굴 영역 모델을 이용한 최적화는 추가 환경 필요.
15. **템플릿** · 구현 및 검증 완료. [한영 전체 목록 100종](THUMBNAIL_TEMPLATE_LIBRARY.md)을 모두 불러와 프록시 렌더. 같은 테스트 입력에서 유형·좌표·크기 조합이 100개였다.
16. **A/B/C** · 구현 및 검증 완료. [비교 화면](../verification/thumbnail49/Compare.png)과 한 시안만 변경하고 다음 시안의 문구를 대조하는 Electron 검사를 통과했다. 플랫폼 클릭률을 예측하지 않는다.
17. **모바일 가독성** · 부분 구현. [모바일 화면](../verification/thumbnail49/Mobile.png), 축소 폭 5종의 예상 글자 크기, 대비와 위치 등 6개 항목을 검사했다. 직업 시안 점수는 95/95/80이다. 인물과 공장 원본의 확대 경고 및 일부 주제 영역 겹침 경고를 보존했다.
18. **채널 브랜드** · 부분 구현. 43번의 12개 기본 프로필을 확장했다. [균형잡힌 성장](../test-output/Thumbnail49/Delivery_vz20wm/Thumbnail_Motivational_A.png)은 기존 인물과 브라운·아이보리 서체 구성을 썼다. 나이와 국적은 검증하지 않았다. 채널 프로필 자동 양방향 동기화는 미구현.
19. **쇼츠 커버** · 구현 및 검증 완료. 12편 × 3안, 1080×1920 PNG 36장. [편집용 책](../test-output/Thumbnail49/Delivery_vz20wm/Shorts_Project.json)과 12개 서로 다른 시퀀스 ID 및 영상명을 대조했다. 인코딩된 영상에는 삽입하지 않았다.
20. **원클릭 제작 연동** · 구현 및 검증 완료. [47번의 실제 완료 기록](../verification/thumbnail49/Creator.png)을 별도 프로필에 복사해 검증된 MP4와 원본 제목에서 시안 3개를 만들었다. 자동 시작 체크박스를 켠 상태로 영상 생성부터 다시 수행하는 경우는 구현 완료 / 실행 검증 필요.
21. **일괄 제작** · 부분 구현. [항목별 체크포인트](../test-output/Thumbnail49/Delivery_vz20wm/Thumbnail_Production_nZfKD4/06_Reports/Checkpoint.json)와 실패 격리 및 선택 출력을 확인했다. 제작 목록은 한 줄에 제목과 배지를 입력한다. 일반 CSV 파일의 인용부호·다중 열 처리, 중단된 출력의 자동 재개는 미구현.
22. **BARA CANVAS** · 부분 구현. 공식 형식이 없는 환경에서 [교환 JSON](../test-output/Thumbnail49/Delivery_vz20wm/Exchange_hTWMqt/Career_xMTNTA/BaraGraphicExchange.json), 분리 PNG, 마스크, 기본 벡터 SVG와 [편집본](../test-output/Thumbnail49/Delivery_vz20wm/Exchange_hTWMqt/Career_xMTNTA/Editable.json)을 만들고 STUDIO로 다시 열었다. 실제 CANVAS 왕복은 추가 환경 필요.
23. **출력** · 구현 및 검증 완료. 요청 파일 15개가 모두 있다. 기본 제작분은 JPG와 PNG 합계 54장이다. 추가 교환본은 [WebP](../test-output/Thumbnail49/Delivery_vz20wm/Exchange_hTWMqt/Reopened.webp)와 [SVG](../test-output/Thumbnail49/Delivery_vz20wm/Exchange_hTWMqt/Reopened.svg)를 포함한다. [출력 보고서](../test-output/Thumbnail49/Delivery_vz20wm/Thumbnail_Export_Report.json)와 [품질 보고서](../test-output/Thumbnail49/Delivery_vz20wm/Thumbnail_Quality_Report.json)에 세부 값이 있다.
24. **테스트 프로젝트** · 구현 및 검증 완료. [13개 시안](../test-output/Thumbnail49/Delivery_vz20wm/Thumbnail_Sample_Project.json)과 [36개 커버](../test-output/Thumbnail49/Delivery_vz20wm/Shorts_Project.json)는 승인한 샘플 이미지를 포함한다. 자료는 기존 38·43·48번 로컬 테스트 결과와 앱에서 제작한 그래픽이다. 직업 이미지는 자체 벡터 기술자이며 가상 수치는 가상 자료로 표시했다.
25. **자동화 테스트** · 구현 및 검증 완료. 타입·린트·빌드와 별도 개발 창을 확인했다. 전체 단위 실행은 55개 파일에서 3,018건 통과, Intel QSV 환경 1건 생략. 이후 디스크 부족 모의와 벡터 패키지 검사를 추가한 썸네일 단위 14건 전부 통과. 최종 Electron 대상 4건, 실제 제작 및 편집본 재검증 각 1건 통과. 전체 Electron 회귀 모음은 돌리지 않았다. 저장 공간 부족은 모의 오류를 주입했다. 원본 디스크를 채우지 않았다. 강제 창 종료 후 복구 제목을 확인했다.
26. **성능 측정** · 부분 구현. 동시 검사가 진행된 제작 실행에서 이미지 2장 등록 21ms, 문서 구성 50ms, 저장과 재열기 94ms, 영상별 분석·추출·커버 구성 15,970–19,541ms, 커버 36장 출력 20,955ms. 테스트 프로세스 최대 RSS 521,632KiB. 시안별 구간에는 프록시와 출력 검사가 포함된다. 순수 마스킹 시간, 장시간 누수, 캐시 적중률과 드래그 응답 시간은 미측정.
27. **수정한 문제** · 구현 및 검증 완료. 강제로 따라온 수동 마스크가 새 제목을 가리던 문제, 감성 인물 위의 아이콘, 세로 자막 잘림, TOP 부제와 순위 키워드 충돌, 다른 세션에서 회수한 47번 미리보기의 미등록 미디어 요청을 수정했다.
28. **남은 범위** · 부분 구현. 가이드·스냅과 패널 폭 조절은 제공한다. 개별 오버레이 제외, 정밀 눈금자·글자 기준선 스냅, 원근 변형, 레이어별 렌더 캐시와 워커, 고급 ICC·크로마 설정, 플랫폼 UI 정밀 재현, 영상 내부 커버 삽입은 미구현 또는 제한적이다. 전체 SVG는 합성 PNG를 내장한다.
29. **AI 환경** · 추가 환경 필요. 실사 인물 분할·얼굴·머리카락 품질에는 지원 모델과 검증 자료가 필요하다. 38번 배경 프롬프트 전달은 구현 완료 / 실행 검증 필요. 새 모델, 외부 API와 게시 요청은 실행하지 않았다.
30. **실행 방법** · 구현 및 검증 완료. [실행 파일](../START_BARA_STUDIO.bat)을 열고 홈 → 썸네일 제작 스튜디오 또는 Ctrl+Alt+Shift+T를 사용한다. 자료를 가져와 제목을 적고 시안을 만든다. 저장은 편집용 JSON, 출력은 배포용 이미지를 만든다.
31. **50번 준비** · 부분 구현. [ProductionDeliverables](../test-output/Thumbnail49/Delivery_vz20wm/Thumbnail_Production_nZfKD4/06_Reports/ProductionDeliverables.json)에 12개 프로젝트를 기록했다. 전체 제작부터 음성·자막·영상·커버의 사실 일치 검사는 50번에서 진행한다.

## 실제 출력 검사

| 파일 | 바이트 | 디자인 점수 | 재디코딩 평균 RGB 절대오차 | 참고 |
|---|---:|---:|---:|---|
| [Thumbnail_Career_A.jpg](../test-output/Thumbnail49/Delivery_vz20wm/Thumbnail_Career_A.jpg) | 304898 | 95 | 1.515 | resolution |
| [Thumbnail_Career_B.jpg](../test-output/Thumbnail49/Delivery_vz20wm/Thumbnail_Career_B.jpg) | 308761 | 95 | 1.451 | resolution |
| [Thumbnail_Career_C.jpg](../test-output/Thumbnail49/Delivery_vz20wm/Thumbnail_Career_C.jpg) | 267499 | 80 | 1.139 | resolution, subject |
| [Thumbnail_Motivational_A.png](../test-output/Thumbnail49/Delivery_vz20wm/Thumbnail_Motivational_A.png) | 1010174 | 95 | 0.000 | resolution |
| [Thumbnail_Motivational_B.png](../test-output/Thumbnail49/Delivery_vz20wm/Thumbnail_Motivational_B.png) | 1010133 | 95 | 0.000 | resolution |
| [Thumbnail_Motivational_C.png](../test-output/Thumbnail49/Delivery_vz20wm/Thumbnail_Motivational_C.png) | 1026375 | 95 | 0.000 | resolution |
| [Thumbnail_Education.png](../test-output/Thumbnail49/Delivery_vz20wm/Thumbnail_Education.png) | 1252296 | 95 | 0.000 | resolution |
| [Thumbnail_Technology.png](../test-output/Thumbnail49/Delivery_vz20wm/Thumbnail_Technology.png) | 555482 | 100 | 0.000 | — |
| [Thumbnail_Ranking.png](../test-output/Thumbnail49/Delivery_vz20wm/Thumbnail_Ranking.png) | 1156049 | 95 | 0.000 | resolution |
| [Thumbnail_Data.png](../test-output/Thumbnail49/Delivery_vz20wm/Thumbnail_Data.png) | 124197 | 100 | 0.000 | — |
| [Thumbnail_Shorts_Cover.png](../test-output/Thumbnail49/Delivery_vz20wm/Thumbnail_Shorts_Cover.png) | 1228743 | 86 | 0.000 | resolution, subject |
| [Thumbnail_Transparent_Subject.png](../test-output/Thumbnail49/Delivery_vz20wm/Thumbnail_Transparent_Subject.png) | 358225 | 65 | 0.000 | resolution |
| [Thumbnail_Offline_Test.png](../test-output/Thumbnail49/Delivery_vz20wm/Thumbnail_Offline_Test.png) | 1327430 | 95 | 0.000 | resolution |

미리보기와 실제 출력은 13건 모두 문자 줄 배열이 일치했다. RGB 오차는 최종 합성 버퍼와 재디코딩 파일 간 차이다. [시안 비교](../test-output/Thumbnail49/Delivery_vz20wm/Thumbnail_Comparison.png), [직업 PNG 사본](../test-output/Thumbnail49/Delivery_vz20wm/Career_PNG)과 [오프라인 JPEG](../test-output/Thumbnail49/Delivery_vz20wm/Offline/Offline_Test.jpg)도 확인했다.

| 입력 프로젝트 | 선택 시각(초) | 프레임 추천 점수 |
|---|---:|---:|
| Shorts_Ranking.barastudio | 25.00002 | 42 |
| Shorts_Ranking_02.barastudio | 26.26668 | 41 |
| Shorts_Ranking_03.barastudio | 26.26668 | 41 |
| Shorts_Ranking_04.barastudio | 26.26668 | 42 |
| Shorts_Ranking_05.barastudio | 26.26668 | 43 |
| Shorts_Ranking_06.barastudio | 26.26668 | 43 |
| Shorts_Ranking_07.barastudio | 11.26668 | 41 |
| Shorts_Ranking_08.barastudio | 26.26668 | 41 |
| Shorts_Ranking_09.barastudio | 26.26668 | 43 |
| Shorts_Ranking_10.barastudio | 11.26668 | 42 |
| Shorts_TOP10.barastudio | 25.00002 | 39 |
| Shorts_TOP3.barastudio | 45.00002 | 37 |

## 재현

- npm.cmd run typecheck, npm.cmd run lint, npm.cmd run build, npm.cmd run test -- --maxWorkers=2 --testTimeout=120000 --hookTimeout=120000
- npm.cmd run test:e2e -- thumbnail.spec.ts --workers=1. 로컬 38·47·48번 자료가 필요한 테스트가 있다.
- BARA_PRODUCTION_49를 1로 설정한 후 node node_modules/vitest/vitest.mjs run tests/thumbnailProduction.test.ts를 실행하면 새 폴더를 만든다. BARA_REOPEN_49에 Delivery_로 시작하는 폴더명만 지정하면 편집본과 교환 형식을 다시 검증한다.

## 신규 파일 43개

- src/main/thumbnail/export.ts
- src/main/thumbnail/frames.ts
- src/main/thumbnail/patterns.ts
- src/main/thumbnail/pixels.ts
- src/main/thumbnail/render.ts
- src/main/thumbnail/service.ts
- src/main/thumbnail/store.ts
- src/main/thumbnail/type.ts
- src/main/thumbnail/vector.ts
- src/shared/thumbnail/catalog.ts
- src/shared/thumbnail/compose.ts
- src/shared/thumbnail/context.ts
- src/shared/thumbnail/delivery.ts
- src/shared/thumbnail/editing.ts
- src/shared/thumbnail/ipc.ts
- src/shared/thumbnail/model.ts
- src/renderer/src/thumbnail/Inspector.tsx
- src/renderer/src/thumbnail/session.ts
- src/renderer/src/thumbnail/Source.tsx
- src/renderer/src/thumbnail/Stage.tsx
- src/renderer/src/thumbnail/thumbnail.css
- src/renderer/src/thumbnail/words.ts
- src/renderer/src/thumbnail/Workspace.tsx
- docs/BACKGROUND_REMOVAL.md
- docs/BARA_CANVAS_BRIDGE.md
- docs/SHORTS_COVER_DESIGNER.md
- docs/THUMBNAIL_BRAND_PROFILE.md
- docs/THUMBNAIL_COMPOSITION.md
- docs/THUMBNAIL_COPYWRITING.md
- docs/THUMBNAIL_DATA_MODEL.md
- docs/THUMBNAIL_EXPORT.md
- docs/THUMBNAIL_FRAME_EXTRACTION.md
- docs/THUMBNAIL_IMAGE_EFFECTS.md
- docs/THUMBNAIL_READABILITY.md
- docs/THUMBNAIL_STUDIO.md
- docs/THUMBNAIL_SUBJECT_DETECTION.md
- docs/THUMBNAIL_TEMPLATE_LIBRARY.md
- docs/THUMBNAIL_TEST_REPORT.md
- docs/THUMBNAIL_TYPOGRAPHY.md
- docs/THUMBNAIL_VARIATIONS.md
- tests/thumbnailProduction.test.ts
- tests/e2e/thumbnail.spec.ts
- tests/unit/thumbnail.test.ts

## 수정 파일 16개

- src/main/index.ts
- src/preload/index.ts
- src/shared/bridge.ts
- src/main/production/creator.ts
- src/renderer/src/App.tsx
- src/renderer/src/oneclick/Center.tsx
- src/renderer/src/oneclick/Review.tsx
- src/renderer/src/oneclick/session.ts
- src/renderer/src/shorts/session.ts
- src/renderer/src/shorts/Workspace.tsx
- src/renderer/src/components/layout/Home.tsx
- docs/DEVELOPMENT_LOG.md
- docs/ROADMAP.md
- docs/SHORTCUTS.md
- docs/USER_GUIDE_KO.md
- README.md

## 핵심 질문 10개

1. **완성 영상에서 프레임을 추출할 수 있는가?** 가능하다. 12편의 FFmpeg 추출 시각과 보관한 프레임을 [커버 프로젝트](../test-output/Thumbnail49/Delivery_vz20wm/Shorts_Project.json)에서 확인했다.
2. **직접 이미지를 불러와 편집할 수 있는가?** 가능하다. Electron에서 공장 PNG를 가져와 자막과 도형을 얹고 출력 결과를 다시 입력했다.
3. **배경 제거와 수동 마스크가 작동하는가?** 수동과 색상 기반 제거는 작동했다. [투명 인물](../test-output/Thumbnail49/Delivery_vz20wm/Thumbnail_Transparent_Subject.png)의 알파와 마스크 패키지를 검사했다. 모델 기반 실사 분리는 미검증이다.
4. **한글이 정상 출력되는가?** 검사한 한글 문구는 정상이다. [학습용 제목](../test-output/Thumbnail49/Delivery_vz20wm/Thumbnail_Education.png)과 감성 시안을 확인했다. 모든 글꼴과 문자 조합을 보증하지 않는다.
5. **서로 다른 A/B/C를 만들 수 있는가?** 가능하다. [직업 3종 비교](../test-output/Thumbnail49/Delivery_vz20wm/Thumbnail_Comparison.png)와 개별 수정 검사를 확인했다.
6. **AI 모델 없이 제작 가능한가?** 가능하다. [오프라인 PNG](../test-output/Thumbnail49/Delivery_vz20wm/Thumbnail_Offline_Test.png)와 JPEG를 모델 호출 없이 만들었다.
7. **세로 커버가 가능한가?** 가능하다. [36개 파일](../test-output/Thumbnail49/Delivery_vz20wm/Thumbnail_Production_nZfKD4/03_Shorts_Cover)을 다시 열어 모두 1080×1920임을 확인했다.
8. **레이어를 저장하고 다시 편집할 수 있는가?** 가능하다. [편집본](../test-output/Thumbnail49/Delivery_vz20wm/Thumbnail_Sample_Project.json) 재열기와 수정, 미저장 창 종료 후 복구를 검증했다.
9. **JPG와 PNG가 실제로 출력되는가?** 가능하다. [JPG](../test-output/Thumbnail49/Delivery_vz20wm/Thumbnail_Career_A.jpg)와 [PNG](../test-output/Thumbnail49/Delivery_vz20wm/Career_PNG/Career_A.png)의 크기와 디코딩을 확인했다.
10. **자동 영상 제작 시스템과 연결되는가?** 47번 완료 기록에서 시안 3개를 만든 [실행 화면](../verification/thumbnail49/Creator.png)과 48번의 12개 프로젝트 연결을 확인했다. 41–49번 전체 자동 경로는 50번 검증 대상이다.
