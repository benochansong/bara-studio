# 42단계 시네마틱 카메라 감독 구현·검증 보고서

2026-12-28 · Windows · **종합 판정은 부분 구현**. 프리셋부터 샷 분석, 영상 추적, 일괄 편집, 복사본과 출력까지 동작한다. 로컬 규칙과 실제 픽셀 처리를 사용했다. 신경망으로 사람이나 깊이를 알아낸 결과는 없다.

## 검증 파일

이 PC에 저장한 테스트 자료다. 편집 파일은 Media 폴더와 함께 보관한다. 출력 영상과 시험용 미디어는 Git 제외 대상이다.

| 사례 | 프로젝트 | 동영상 | 검증 |
|---|---|---|---|
| 원본 | [편집](../test-output/Camera42/Camera_Original/Camera_Original.barastudio) | [Camera_Original.mp4](../test-output/Camera42/Camera_Original/Exports/Camera_Original.mp4) | [10초 · 300프레임](../test-output/Camera42/Camera_Original/Reports/FFprobe_Result.json) |
| 자동 연출 | [편집](../test-output/Camera42/Camera_Cinematic/Camera_Cinematic.barastudio) | [Camera_Cinematic.mp4](../test-output/Camera42/Camera_Cinematic/Exports/Camera_Cinematic.mp4) | [10초 · 300프레임](../test-output/Camera42/Camera_Cinematic/Reports/FFprobe_Result.json) |
| 깊이 이동 | [편집](../test-output/Camera42/Camera_Parallax/Camera_Parallax.barastudio) | [Camera_Parallax.mp4](../test-output/Camera42/Camera_Parallax/Exports/Camera_Parallax.mp4) | [10초 · 300프레임](../test-output/Camera42/Camera_Parallax/Reports/FFprobe_Result.json) |
| 추적 | [편집](../test-output/Camera42/Camera_Tracking/Camera_Tracking.barastudio) | [Camera_Tracking.mp4](../test-output/Camera42/Camera_Tracking/Exports/Camera_Tracking.mp4) | [10초 · 300프레임](../test-output/Camera42/Camera_Tracking/Reports/FFprobe_Result.json) |
| D · 쇼츠 | [가로 및 세로 시퀀스](../test-output/Camera42/Camera_Shorts/Camera_Shorts.barastudio) | [Camera_Shorts.mp4](../test-output/Camera42/Camera_Shorts/Exports/Camera_Shorts.mp4) | [60초 · 1,800프레임](../test-output/Camera42/Camera_Shorts/Reports/FFprobe_Result.json) |
| C · 미래를 바꾸는 산업 기술 | [20분 프로젝트](../test-output/Camera42/Camera_Documentary/Camera_Documentary.barastudio) | [Camera_Documentary.mp4](../test-output/Camera42/Camera_Documentary/Exports/Camera_Documentary.mp4) | [1,200초 · 36,000프레임](../test-output/Camera42/Camera_Documentary/Reports/FFprobe_Result.json) |
| A · 균형잡힌 성장 | [9분 22초](../test-output/Camera42/Camera_Growth/Camera_Growth.barastudio) | [첫 10초 무음 발췌](../test-output/Camera42/Camera_Growth/Exports/Camera_Growth_Excerpt.mp4) | [편집 범위 16,860프레임](../test-output/Camera42/Camera_Growth/metrics.json) |
| B · 앞으로 주목할 기술직 10가지 | [15분](../test-output/Camera42/Camera_Career_Safe/Camera_Career_Safe.barastudio) | [첫 10초 무음 발췌](../test-output/Camera42/Camera_Career_Safe/Exports/Camera_Career_Safe_Excerpt.mp4) | [편집 범위 27,000프레임](../test-output/Camera42/Camera_Career_Safe/metrics.json) |

[영어 편집 화면](../verification/ai/Camera42-en.png) · [한국어 가로·세로 비교](../verification/ai/Camera42-ko.png) · [영상 추적 화면](../verification/ai/Camera42-tracking.png)

## 19개 요청 항목

1. **구현 및 검증 완료 · 기존 구조**. Git 첫 커밋이 없어 시작 시 파일 목록과 마지막 수정 시각을 기록했다. 05·08 타임라인과 이력, 09·10 FFmpeg와 출력, 11~14 변형·키·카메라·전환, 17·18 색과 마스크 추적, 19 원본 시간 매핑, 29 동기화 참조, 31·36~41 제작과 감독 구조를 확인했다. 기존 13단계 40종 식별자와 다층 카메라, 공통 투영·크롭, 41단계 편집 보호를 유지했다.
2. **구현 및 검증 완료 · 핵심 기능**. 50개 경로, 15개 스타일, 11개 감정 설정, 16개 구도 선택, 11개 시간 보간, 영역 선택·우선순위, 경로 핸들, 미리보기, 검토·일괄 적용과 내보내기를 구현했다. [기술 설명](CINEMATIC_CAMERA_DIRECTOR.md).
3. **구현 및 검증 완료 · 연결**. AI 감독과 모션, 제작 17단계에서 편집기를 연다. 변형 계산은 기존 옵틱스에 연결하고 원본 타임라인에 적용하거나 동일 프로젝트의 새 시퀀스를 만든다. 오디오와 자막 시각은 유지한다. 새 라이브러리나 추가 모델을 설치하지 않았다.
4. **구현 및 검증 완료 · 새 파일**. 아래 목록 참조.
5. **구현 및 검증 완료 · 변경 파일**. 아래 목록 참조.
6. **구현 및 검증 완료 · 프리셋**. [전체 50종과 스타일 15종](CAMERA_PRESETS.md). 7개 시점의 변환 서명이 경로마다 다른지 확인했다. 매우 짧거나 확대가 제한된 실제 클립에서 동작 차이가 작아질 수 있다.
7. **부분 구현 · 피사체**. 연결된 대비 영역과 수동 선택, 실제 템플릿 매칭, 양방향 탐색, 저신뢰 유지, 재탐색, 평활화와 원본 시간 매핑을 구현했다. 10초 100개 및 60초 600개 표본의 합성 센서 추적은 원본 정규 위치 오차 0.04 미만을 검사했다. 직업 정보의 움직이는 작업자는 색상 도형으로 만든 합성 표적이다. 얼굴·사람의 종류는 수동 표시다.
8. **외부 모델 필요 · AI 깊이**. 이 PC의 작업 런타임과 ComfyUI 폴더에서 사용 가능한 깊이·객체 모델을 찾지 못했다. [수동 깊이와 8비트 외부 맵](DEPTH_ESTIMATION.md)은 사용할 수 있다. 별도 추론 공급자 연동과 모델이 더 필요하다.
9. **구현 및 검증 완료 · 패럴랙스 기본 동작**. 13단계 멀티플레인과 42단계 깊이 격자 기반의 역방향 픽셀 매핑을 구분한다. 촬영 전·후와 깊이 효과를 적용한 영상에 같은 표적을 사용했다. 시네마틱과 패럴랙스 사이 RGB 채널 평균 절대 차이는 축소 디코딩 기준 1.715였다. [깊이 표현 범위](PARALLAX_RENDERING.md).
10. **구현 및 검증 완료 · 리프레임**. 1280×720 가로 영상을 1080×1920 세로 시퀀스로 복제했다. 원본 시퀀스 전체와 비교했고 1,800프레임에서 표적 중심의 수평 편차는 화면 폭의 최대 3.68%였다. 인물 전신 보존·시선 자동 인식은 검증 대상에 포함되지 않는다.
11. **부분 구현 · AI 감독**. 장면·대본·감정·목적·화면 자료와 연출 힌트를 읽고 감독 컴파일러에서 카메라 편집 명령을 검증한다. 일괄 처리와 수동 승인을 구분한다. AI 감독 감정 설정에서 Hope를 전달하면 희망의 상승 경로를 선택하는지 검사했다. 카메라 분석에 LLM 추론이나 외부 유료 호출은 없었다.
12. **구현 및 검증 완료 · 출력**. 위 비교 5편과 장편은 모두 H.264 MP4 30fps 및 AAC 48kHz다. 비교용 앞 4편은 1280×720, 쇼츠는 1080×1920, 장편은 1920×1080이다. 영상과 오디오 스트림 길이는 일치했다. 비교용 소리는 기존 실내 환경음이다. A·B는 타임라인 전체를 저장하고 무음 발췌만 출력했다. 모든 출력은 실제 RenderPlan과 Export Engine에서 만들어 [전체 검증](../test-output/Camera42/Camera_Documentary/Reports/Render_Report.json)을 수행했다. 별도 스크립트는 원본 도형 자료의 생성과 결과 검사에 사용했다.
13. **자동화**. 타입 검사, 린트, 빌드, 별도 프로필의 개발 서버와 창 실행을 확인했다. npm test로 48개 파일의 2,613건 통과, 조건부 생략 1건, 실패 0건이었다. 카메라 전용 37건이 포함된다. 별도 렌더 시나리오 8건, 최종 저장 파일과 렌더 계획 대조 8건 및 비교 영상 전체 디코딩 1건이 통과했다. 첫 Electron 회귀 실행은 11건 통과, 로컬 모델 조건부 1건 생략이었다. 이후 승인된 로컬 Ollama qwen3:4b로 제작 마법사의 대본·스토리보드 검사를 별도 통과했고, 카메라 화면 2건을 다시 검증했다. 외부 깊이맵의 PNG 출력, 스타일 JSON 저장과 가져오기, 맵을 적용한 프로젝트 저장도 추가 통과했다. 중복 실행을 제외한 대상 Electron 검사 총 13건 통과, 0건 실패다. 로컬 언어 모델은 제작 회귀 시험에만 사용했다.
14. **구현 및 검증 완료 · 성능**. [장편 실행 기록](../test-output/Camera42/Camera_Documentary/metrics.json)에서 150장면의 컨텍스트 분석, 160×90 이미지 대비 측정, 제안과 안전 검사에 4.05초가 걸렸다. 25개 완료 후 취소·재개해 총 읽기 횟수는 150회였다. 프로세스 RSS 표본은 시작 164.5 MiB, 최대 313.4 MiB였다. 별도의 실제 장편 내보내기 작업 시간은 약 18분 36초였다. 사전 준비·미디어 검사까지 포함한 테스트 전체는 약 27분 53초였다. 단일 측정이며 메모리 누수 장기 시험은 수행하지 않았다.
15. **구현 및 검증 완료 · 수정**. 마우스 입력을 막던 공통 SVG 스타일, 배경색과 함수의 이름 충돌, 단색 패치의 경계 오차, 실행 중 입력 변경과 잠금 검사, 리프레임 실행 취소 시 크기, 부분 승인 시 다른 초안 유지를 보완했다. 초기 파일명 충돌은 기존 13단계 테스트의 동일 수정 시각 보관본을 복원하고 해시를 대조한 뒤 분리했다. [B의 첫 측정](../test-output/Camera42/Camera_Career/metrics.json)에서 자막 충돌 경고가 120건이었고 별도 시험본의 자막을 위로 옮긴 후 0건이었다.
16. **부분 구현 · 제한**. 심한 가림·크기 변화 후 동일 대상 재획득, 물리적인 가속 한도 강제, 앞뒤 여러 장면의 전역 경로 최적화, 그래프의 모든 속성별 직접 편집, 장기간 유지되는 작업 큐, 모드별 완전히 분리된 흐름, 실제 글자 단위 침범 판독에는 제한이 있다. 초안 재개는 같은 편집 창에서 가능하다. 자유형 마스크 생성, 고정밀 맵 보존, 배경 복원과 시선 자동 인식은 **미구현**이다.
17. **실행 환경 필요**. Ryzen AI 9 365와 RTX 5060 Laptop, Electron에서 WebGL 2 가용성을 확인했다. 이번 경로와 분석은 CPU로 실행했다. RX 9070 XT, DirectML·WebGPU 가속, 고해상도 깊이 실시간 재생과 실제 가변 프레임레이트 장편 추적은 별도 검증이 필요하다. 모든 사용자 설정의 조합 및 장기 세션 누수 검사는 **구현 완료 / 실행 검증 필요** 범위에 해당한다.
18. **구현 및 검증 완료 · 사용법**. START_BARA_STUDIO.bat 또는 npm run dev로 시작한다. Ctrl+Alt+D → 카메라 감독에서 실행한다. [한국어 안내](USER_GUIDE_KO.md#camera42).
19. **부분 구현 · 43단계 준비**. graphicContext에 장면, 샷, 경로, 이동량, 초점, 투영 영역, 제목 후보 영역, 자막 위치, 감정, 길이, 깊이, 전환과 좌표 변환을 제공한다. 방송 그래픽 엔진은 후속 작업이다.

## 실제 확인 범위

- [비교 프레임 기록](../test-output/Camera42/Checks.json)은 5개 영상 전체 3,000프레임을 가로·세로 각 1/8 크기로 디코딩해 표적 중심, 프레임 수와 검은 가장자리 픽셀을 검사한 결과다. 표적 누락 및 검사 기준의 검은 테두리 검출은 모두 0이었다. 시작·중간·마지막·키 위치를 기록했다. 기준 투영과의 최대 정규 거리 차이는 원본 0.00230, 연출 0.00405, 깊이 0.01321, 추적 0.00454, 쇼츠 0.00247 이내였다. 깊이의 기준은 2D 투영이므로 의도한 추가 이동량을 포함한다. 픽셀 전체가 미리보기와 일치한다거나 모든 찢어짐이 없다고 단정할 수는 없다.
- A는 기존 그림 두 장을 반복한 90장면 중 정지 20개다. 얼굴은 사람이 지정한 상자이며 연령·등장인물의 동일성을 확인하지 않았다. B는 127장면 131클립 중 정지 37개이며 산업 그림과 합성 작업자를 재사용했다. 두 프로젝트는 테스트 자료로만 사용하며 실제 강연·직업 순위를 주장하지 않는다.
- C는 기존 개념 그래픽·음성으로 구성한 장편의 시험 사본에서 기존 자동 카메라를 제거한 다음 150개 경로를 새로 구성했다. 고정 32개, 위 세 시나리오 모두 같은 동작 프리셋의 연속 반복은 0건이었다. C의 **2번**은 저신뢰·해상도 주의, **1·9·35·61·87·113번**은 제목, **37·42·44·47·52·59·72번**은 자막 영역 검토 대상이다. 경고를 포함해 출력하는 기술 시험으로 진행했다. 원본 제목이나 자막을 변경하지 않았다.

## 재현 방법

작업 폴더에서 아래 명령을 실행한다. 렌더 시험은 기존 검증용 Phase4_Ready 미디어와 Director41의 환경음이 필요하다. 기존 파일을 덮어쓰지 않으므로 새로운 출력을 만들려면 별도 시험용 작업 사본을 사용한다.

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test -- --maxWorkers=2
npm.cmd run build
$env:BARA_SLOW_UI='1'
$env:BARA_CAMERA_EXPORT='1'
$env:BARA_CAMERA_LONG='1'
$env:BARA_CAMERA_CASES='1'
node_modules\.bin\vitest.cmd run tests/cinematicRender.test.ts tests/cameraLong.test.ts tests/cameraScenarios.test.ts --maxWorkers=1
node_modules\.bin\vitest.cmd run tests/cameraVerify.test.ts tests/cinematicRelease.test.ts --maxWorkers=1
$env:BARA_LOCAL_TEST='qwen3:4b'
npm.cmd run test:e2e -- cinematic.spec.ts camera.spec.ts director.spec.ts history.spec.ts production.spec.ts --workers=1
```

## 신규 파일 39개

- src/shared/cinematic/analyze.ts
- src/shared/cinematic/catalog.ts
- src/shared/cinematic/clock.ts
- src/shared/cinematic/compiler.ts
- src/shared/cinematic/depth.ts
- src/shared/cinematic/path.ts
- src/shared/cinematic/planner.ts
- src/shared/cinematic/safety.ts
- src/shared/cinematic/schema.ts
- src/shared/cinematic/vision.ts
- src/renderer/src/cinematic/cinematic.css
- src/renderer/src/cinematic/Controls.tsx
- src/renderer/src/cinematic/detect.worker.ts
- src/renderer/src/cinematic/Inspector.tsx
- src/renderer/src/cinematic/Library.tsx
- src/renderer/src/cinematic/media.ts
- src/renderer/src/cinematic/Monitor.tsx
- src/renderer/src/cinematic/session.ts
- src/renderer/src/cinematic/Timeline.tsx
- src/renderer/src/cinematic/Workspace.tsx
- docs/AUTO_REFRAME.md
- docs/CAMERA_DATA_MODEL.md
- docs/CAMERA_PATH_EDITOR.md
- docs/CAMERA_PRESETS.md
- docs/CAMERA_RENDERING.md
- docs/CAMERA_TEST_REPORT_42.md
- docs/CINEMATIC_CAMERA_DIRECTOR.md
- docs/DEPTH_ESTIMATION.md
- docs/PARALLAX_RENDERING.md
- docs/SMART_FRAMING.md
- docs/SUBJECT_TRACKING.md
- tests/cameraLong.test.ts
- tests/cameraScenarios.test.ts
- tests/cameraVerify.test.ts
- tests/cinematicRelease.test.ts
- tests/cinematicRender.test.ts
- tests/e2e/cinematic.spec.ts
- tests/fixtures/cameraPlate.ts
- tests/unit/cinematic.test.ts

## 수정 파일 24개

- src/main/render/motion.ts
- src/main/render/plan.ts
- src/main/services/color.ts
- src/shared/camera/model.ts
- src/shared/camera/optics.ts
- src/shared/camera/plan.ts
- src/shared/color/files.ts
- src/shared/director/compiler.ts
- src/shared/time/mapping.ts
- src/renderer/src/camera/Panel.tsx
- src/renderer/src/director/Workspace.tsx
- src/renderer/src/preview/provider.ts
- src/renderer/src/preview/render.ts
- src/renderer/src/production/Workspace.tsx
- src/renderer/src/components/engine/Common.tsx
- docs/CAMERA_DIRECTION.md
- docs/CAMERA_TEST_REPORT.md
- docs/DEVELOPMENT_LOG.md
- docs/PROJECT_FORMAT.md
- docs/ROADMAP.md
- docs/SHORTCUTS.md
- docs/USER_GUIDE_KO.md
- tests/examplePipeline.ts
- README.md
