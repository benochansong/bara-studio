# 43 · 방송 모션그래픽 제작과 출력 검증

전체 상태는 **부분 구현**이다. 그래픽을 직접 만들어 적용하고 출력할 수 있다. 긴 영상의 자동 배치는 [시간대별 검토표](GRAPHIC_REVIEW_FRAMES.md)를 보고 확정한다.

1. **기존 구조** 13·42단계 투영과 15단계 제목 렌더러, 16단계 자막, 35단계 자료, 40·41단계 제작·감독 코드를 확인했다. 설치된 Windows의 CPU 경로를 사용했다. Git에서 추적되지 않은 파일이 많아 시작 전 파일 스냅샷과 비교했다.
2. **기능** 문서·레이어·템플릿·추적·검토·출력과 두 언어 편집기에서 직접 변경, 저장, 복구를 구현하고 검증했다. [엔진](MOTION_GRAPHICS_ENGINE.md)
3. **생성 파일** 아래 신규 파일 목록을 참조한다. 미디어와 빌드 캐시는 별도다.
4. **수정 파일** 아래 수정 파일 목록을 참조한다.
5. **통합** 기존 text 클립에 선택 필드 motionGraphic v1을 붙였다. 타임라인, 실행 취소, 저장, 미리보기와 Main 합성 경로를 검증했다. [호환성](GRAPHIC_DATA_MODEL.md)
6. **벡터** 도형 32종, 자체 기호 20종과 경로 편집을 지원한다. SVG 가져오기는 허용된 수치 경로에 한정된다. [범위](VECTOR_SHAPE_ENGINE.md)
7. **동작** 정수 프레임, 키 보간과 레이어 지연·반복·역재생, 경로 그리기와 글자·단어 강조를 지원한다. 대응 경로점이 없으면 변형은 확대 효과로 대체한다. [한글 동작](KINETIC_TYPOGRAPHY.md)
8. **템플릿** 기본 100종과 확장 32종으로 하단 정보, 제목, 설명선, 비교·절차·정보 카드 등을 제공한다. 생성은 자동 검사했고 개별 문구의 최종 방송 품질에는 검토가 필요하다. [132개 목록](GRAPHIC_TEMPLATE_LIBRARY.md)
9. **추적** 42단계 표적 영상과 추적 좌표를 288프레임 대조했다. 정규화 좌표 거리의 최대 오차는 0.01418 미만이었다. 실제 사람이나 물체의 재식별 성능으로 해석하지 않는다.
10. **AI 연출** 부분 구현. 오프라인 규칙 추천이며 장편 C에서는 수용된 추천 5건에 시험용 수동 지시 56건을 추가했다. 모델 추론을 통한 연출은 미구현이다. [근거와 승인](AI_GRAPHICS_DIRECTOR.md)
11. **배치** 가로·세로 비교 7편의 최종 표본 검사에서 충돌 경고가 없었다. A는 90장면·그래픽 6개·19레이어·경고 없음, B는 127장면·8개·42레이어·피사체 경고 3건 중 1건은 안전 영역도 확인한다. C는 150장면·61개·218레이어·피사체 경고 35건이다. 표본 사이의 충돌까지 배제할 수 없다.
12. **한글** 실제 제목·설명·자막 출력과 입력, 줄바꿈 및 잘림 검사를 확인했다. 다른 PC에서 같은 글꼴이 없을 때는 대체 글꼴로 다시 확인한다.
13. **브랜드** 프로필과 개별 속성, 잠금 보존 및 저장 경로를 연결했다. [적용 방법](GRAPHIC_BRAND_SYSTEM.md)
14. **실제 출력** 아래 링크의 순서대로 첫 6편은 1280×720 10초 300프레임, Shorts는 1080×1920 60초 1,800프레임이다. 42단계의 합성 표적과 41단계의 환경음을 재사용했다. A 성장 9분 22초 16,860프레임, B 직업 15분 27,000프레임, C 산업 20분 36,000프레임은 1920×1080이다. 모두 H.264 30fps, AAC 48kHz다. A와 B는 무음 트랙, C는 기존 시험용 그림과 음성이다. 실제 직업 정보나 현장 기록이 아니다.
15. **자동화** 타입·린트·빌드와 별도 프로필의 개발 실행 확인. 전체 단위 검사 49개 파일 2,694건 통과, 1건 조건부 생략. 마지막 상자 폭 회귀 검사를 추가하고 그래픽 단위 82건 통과. 10개 제작과 10개 재검사 및 투명 출력 1건 통과. Electron 대상 19건 중 15건이 첫 실행에서 통과했고 편집기 2건과 시간 초과된 이력·자막 2건은 각각 수정 또는 단독 재실행으로 통과했다. 추가 미리보기 비교 6건에서 축소한 디코딩 영상과 Electron 51프레임의 프레임별 RGB 평균 절대 오차는 최대 3.300/255였다.
16. **성능** Ryzen AI 9 365 및 RTX 5060 Laptop 환경. C의 분석·수동 보완·컴파일·저장·재열기 1.36초, 해당 과정 RSS 시작 183MiB, 표본 최대 약 264MiB. 내보내기 작업 A 606.853초, B 1039.680초, C 1434.174초. 동시 작업의 영향을 포함한다. 장시간 반복 누수 검사는 별도다.
17. **수정** 템플릿 재개 시 주 제목 선택, 글자 대비와 위치, 하단 상자 폭, 테스트 프로젝트 미디어 권한 확인, 카메라 시험 자료 참조, OneDrive에서 하드링크 실패 시 덮어쓰지 않는 배타적 복사를 적용했다.
18. **남은 기능** 정확한 도형 불리언 연산, 자유 펜, 전체 그래프 편집, 임의 SVG, 유연한 격자와 지능형 안내선, 긴 문구 자동 분리, 자동 의미 식별, 재시작 후 분석 체크포인트와 독립 GPU 엔진은 미구현이거나 제한적이다.
19. **추가 환경 필요** RX 9070 XT와 다수의 실제 인물 영상, 장시간 메모리 반복 시험. 투명 MOV는 ProRes 4444 지원이 필요하다. 화면 고정 그래픽에 한해 이 PC에서 확인했다.
20. **직접 실행** START_BARA_STUDIO.bat에서 영상을 타임라인에 배치하고 Ctrl+Alt+Shift+G로 연다. 적용 후 Ctrl+S로 저장하고 Ctrl+M으로 내보낸다. [사용법](USER_GUIDE_KO.md#graphics43)
21. **44 준비** 출처와 셀 참조, 값과 단위 표시 및 숫자 바인딩을 구현했다. 전문 차트와 시계열은 44단계 범위다.

## 결과물

- [Original MP4](../test-output/Graphics43_Final/Graphics_Original/Exports/Graphics_Original.mp4) · [편집 프로젝트](../test-output/Graphics43_Final/Graphics_Original/Graphics_Original.barastudio) · [검사 기록](../test-output/Graphics43_Final/Graphics_Original/Reports/Graphics_Checks.json)
- [LowerThird MP4](../test-output/Graphics43_Final/Graphics_LowerThird/Exports/Graphics_LowerThird.mp4) · [편집 프로젝트](../test-output/Graphics43_Final/Graphics_LowerThird/Graphics_LowerThird.barastudio) · [검사 기록](../test-output/Graphics43_Final/Graphics_LowerThird/Reports/Graphics_Checks.json)
- [Callout MP4](../test-output/Graphics43_Final/Graphics_Callout/Exports/Graphics_Callout.mp4) · [편집 프로젝트](../test-output/Graphics43_Final/Graphics_Callout/Graphics_Callout.barastudio) · [검사 기록](../test-output/Graphics43_Final/Graphics_Callout/Reports/Graphics_Checks.json)
- [KineticText MP4](../test-output/Graphics43_Final/Graphics_KineticText/Exports/Graphics_KineticText.mp4) · [편집 프로젝트](../test-output/Graphics43_Final/Graphics_KineticText/Graphics_KineticText.barastudio) · [검사 기록](../test-output/Graphics43_Final/Graphics_KineticText/Reports/Graphics_Checks.json)
- [InformationCard MP4](../test-output/Graphics43_Final/Graphics_InformationCard/Exports/Graphics_InformationCard.mp4) · [편집 프로젝트](../test-output/Graphics43_Final/Graphics_InformationCard/Graphics_InformationCard.barastudio) · [검사 기록](../test-output/Graphics43_Final/Graphics_InformationCard/Reports/Graphics_Checks.json)
- [FullProduction MP4](../test-output/Graphics43_Final/Graphics_FullProduction/Exports/Graphics_FullProduction.mp4) · [편집 프로젝트](../test-output/Graphics43_Final/Graphics_FullProduction/Graphics_FullProduction.barastudio) · [검사 기록](../test-output/Graphics43_Final/Graphics_FullProduction/Reports/Graphics_Checks.json)
- [Shorts MP4](../test-output/Graphics43_Final/Graphics_Shorts/Exports/Graphics_Shorts.mp4) · [편집 프로젝트](../test-output/Graphics43_Final/Graphics_Shorts/Graphics_Shorts.barastudio) · [검사 기록](../test-output/Graphics43_Final/Graphics_Shorts/Reports/Graphics_Checks.json)
- [Growth MP4](../test-output/Graphics43/Graphics_Growth/Exports/Graphics_Growth.mp4) · [편집 프로젝트](../test-output/Graphics43/Graphics_Growth/Graphics_Growth.barastudio) · [검사 기록](../test-output/Graphics43/Graphics_Growth/Reports/Graphics_Checks.json)
- [Career MP4](../test-output/Graphics43/Graphics_Career/Exports/Graphics_Career.mp4) · [편집 프로젝트](../test-output/Graphics43/Graphics_Career/Graphics_Career.barastudio) · [검사 기록](../test-output/Graphics43/Graphics_Career/Reports/Graphics_Checks.json)
- [Documentary MP4](../test-output/Graphics43/Graphics_Documentary/Exports/Graphics_Documentary.mp4) · [편집 프로젝트](../test-output/Graphics43/Graphics_Documentary/Graphics_Documentary.barastudio) · [검사 기록](../test-output/Graphics43/Graphics_Documentary/Reports/Graphics_Checks.json)
- [투명 PNG](../test-output/Graphics43/Transparent/Graphics_Transparent.png) · [SVG](../test-output/Graphics43/Transparent/Graphics_Transparent.svg) · [시퀀스 첫 장](../test-output/Graphics43/Transparent/Graphics_Transparent.sequence/Frame_00000.png) · [알파 MOV](../test-output/Graphics43/Transparent/Graphics_Transparent.mov)

PNG에서 알파가 200을 넘는 픽셀은 63,243개다. 시퀀스는 12장, MOV는 140프레임이며 FFprobe에서 yuva444p12le 및 별도 알파 평면을 확인했다. 각 결과의 Reports 폴더에서 출력 보고서와 프레임을 확인할 수 있다.

## 신규 파일 46개

- src/main/render/graphics.ts
- src/main/services/graphics.ts
- src/main/services/graphicSvg.ts
- src/shared/graphics/animation.ts
- src/shared/graphics/catalog.ts
- src/shared/graphics/compiler.ts
- src/shared/graphics/data.ts
- src/shared/graphics/director.ts
- src/shared/graphics/files.ts
- src/shared/graphics/layout.ts
- src/shared/graphics/model.ts
- src/shared/graphics/render.ts
- src/shared/graphics/special.ts
- src/shared/graphics/tracking.ts
- src/shared/graphics/typography.ts
- src/shared/graphics/vector.ts
- src/renderer/src/graphics/composer.css
- src/renderer/src/graphics/Inspector.tsx
- src/renderer/src/graphics/labels.ts
- src/renderer/src/graphics/Library.tsx
- src/renderer/src/graphics/Review.tsx
- src/renderer/src/graphics/session.ts
- src/renderer/src/graphics/Stage.tsx
- src/renderer/src/graphics/Timeline.tsx
- src/renderer/src/graphics/Workspace.tsx
- docs/AI_GRAPHICS_DIRECTOR.md
- docs/BROADCAST_LOWER_THIRD.md
- docs/CALLOUT_SYSTEM.md
- docs/GRAPHICS_TEST_REPORT.md
- docs/GRAPHIC_AUTO_LAYOUT.md
- docs/GRAPHIC_BRAND_SYSTEM.md
- docs/GRAPHIC_COMPOSER.md
- docs/GRAPHIC_DATA_MODEL.md
- docs/GRAPHIC_RENDERING.md
- docs/GRAPHIC_REVIEW_FRAMES.md
- docs/GRAPHIC_TEMPLATE_LIBRARY.md
- docs/GRAPHIC_TRACKING.md
- docs/KINETIC_TYPOGRAPHY.md
- docs/MOTION_GRAPHICS_ENGINE.md
- docs/VECTOR_SHAPE_ENGINE.md
- tests/graphicsAlpha.test.ts
- tests/graphicsRender.test.ts
- tests/graphicsVerify.test.ts
- tests/e2e/graphicPixels.spec.ts
- tests/e2e/graphics.spec.ts
- tests/unit/graphics.test.ts

## 수정 파일 24개

- src/main/index.ts
- src/preload/index.ts
- src/shared/bridge.ts
- src/shared/project.ts
- src/main/render/motion.ts
- src/main/render/plan.ts
- src/main/services/titles.ts
- src/renderer/src/App.tsx
- src/shared/cinematic/compiler.ts
- src/shared/director/compiler.ts
- src/shared/titles/renderer.ts
- src/renderer/src/camera/Panel.tsx
- src/renderer/src/director/Workspace.tsx
- src/renderer/src/production/Workspace.tsx
- src/renderer/src/timeline/commands.ts
- src/renderer/src/timeline/ranges.ts
- src/renderer/src/components/timeline/Tracks.tsx
- docs/DEVELOPMENT_LOG.md
- docs/PROJECT_FORMAT.md
- docs/ROADMAP.md
- docs/SHORTCUTS.md
- docs/USER_GUIDE_KO.md
- tests/examplePipeline.ts
- README.md
