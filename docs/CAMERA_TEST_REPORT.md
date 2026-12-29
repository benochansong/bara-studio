# 13 · 카메라 모션 개발 및 검증 결과

## 1. 구현한 기능

Motion 작업 공간 및 속성, 켄 번즈 사각형, 경로와 초점, 2.5D 장면, 이동과 회전, 줌과 돌리, 시간 보간, 블러와 흔들림, 모션 계획과 프리셋, 임시 미리보기와 적용·취소, 키 변환, 프로젝트 저장 및 실제 영상 출력을 연결했다.

## 2. 신규 파일

- src/shared/camera 아래 model.ts, optics.ts, presets.ts, plan.ts, bake.ts
- src/renderer/src/camera 아래 state.ts, Panel.tsx, Controls.tsx, Details.tsx, Batch.tsx, Library.tsx, Scene.tsx, Overlay.tsx, camera.module.css
- src/main/services/diagnostics.ts, tests/unit/camera.test.ts, tests/e2e/camera.spec.ts, tests/fixtures/camera.mjs, tests/cameraRender.test.ts
- docs/CAMERA_MOTION.md, PARALLAX_SYSTEM.md, AUTO_MOTION.md 및 이 보고서, verification/camera 폴더의 로컬 검증 자료

## 3. 변경 파일

공유 project.ts, bridge.ts, render.ts, Main 및 Preload의 index.ts, Main의 render/plan.ts, motion.ts 등 합성 경로, Renderer의 preview/provider.ts, engine.ts, render.ts, features/library.ts, commands.ts, timeline/ranges.ts, editing.ts, placement.ts, commands.ts, components/layout/Workspaces.tsx, preview/Monitor.tsx, inspector/Inspector.tsx, timeline/EditDialogs.tsx, transform/Canvas.tsx, Inspector.tsx, i18n/en.json, ko.json, tests/examplePipeline.ts, verification/index.html 및 기존 안내 문서에 반영했다. Git 최초 커밋 전이라 기준 커밋과 비교한 목록은 없다.

## 4. 구조

[카메라 평가](CAMERA_MOTION.md) · [자동 모션](AUTO_MOTION.md) · [패럴랙스](PARALLAX_SYSTEM.md). 기존 키프레임과 렌더링 경로를 사용한다. 기존 파일에 카메라가 없으면 미디어와 기본 변형만 표시한다.

## 5. 카메라 프리셋

기본·시네마틱·역동적·패럴랙스 각 10개다. 첫 6개는 기존 프리셋 이름을 공유한다. 40개 경로 모두 5시점의 위치·줌·회전·깊이·초점 값 묶음이 달랐다. 1~4프레임 단축과 분수 FPS 역방향 평가도 검사했다. 권장 길이는 그룹별 5, 7, 3, 6초다.

## 6. Auto Motion

10개 스타일에 대해 각 100클립에서 시드 재현성, 직렬화, 적용 취소, 리비전 불일치 거부, 기존 모션 보존과 인접 중복 방지를 검사했다. 500클립 구조에서도 중단과 락, 빈 후보를 검증했다. 500개 실물 미디어 디코딩 시험은 아니다.

## 7. 패럴랙스

3개 독립 이미지 평면과 투명 PNG를 이용했다. 40~45초의 가로 마커 이동량은 480×270 비교 해상도에서 전경 117.27 px, 중경 64.47 px, 배경 34.37 px였다. 전경이 가장 멀리 움직였다.

## 8. 100장 일괄 작업

BARA_AUTO_MOTION_100의 실제 이미지 100장은 각 5초다. Documentary, 시드 1234에서 계획 생성만 1.879 ms였다. 클립별 자세 및 초점 키 195개, 인접 프리셋 중복 0건, 실행 취소 기록 1건이다. 확대 23, 축소 15, 왼쪽 15, 오른쪽 9, 시네마틱 전진 9, 후진 16, 다큐 팬 8, 정지 5개다. 실제 앱에서 생성 도중 취소, 기존 모션 100개 보호, 경제 뉴스 스타일 교체, 실행 취소 및 다시 실행, 저장 후 재시작을 확인했다.

## 9. 실제 MP4와 수치 비교

구성은 tests/fixtures/camera.mjs와 tests/cameraRender.test.ts를 참고한다. 프로젝트 타임라인의 실제 Queue → prepare → render → 검증 경로를 사용했다. 결과 및 FFprobe 원문은 각 프로젝트 Reports에 있다.

| 결과 | 크기 | FPS | 프레임 | 재생 길이 | 파일 바이트 | 렌더 보고 시간 |
|---|---|---|---|---|---|---|
| BARA_CAMERA_MOTION_DEMO | 1920×1080 | 30 | 1,800 | 60초 | 10,081,234 | 27.027초 |
| BARA_AUTO_MOTION_100 | 1920×1080 | 30 | 15,000 | 500초 | 29,491,320 | 179.860초 |

두 파일 모두 H.264와 AAC 스트림이다. 데모 일부도 UHD 24, QHD 25, 세로 50, 정사각 60에서 각각 1초, FHD 30000/1001에서 60프레임 2.002초로 출력했다.

각 장면의 첫·중간·끝 프레임 36개를 미리보기 캔버스와 디코딩한 출력에서 비교했다. 480×270 RGB 평균 절대 오차는 평균 2.511, 최대 2.683으로 255 중 7 이하 기준을 만족했다. 계산값 주변 25×25 px 안에서 마커 색 픽셀을 찾아 중심을 측정했다. 최소 21픽셀 검출 및 중심 오차 2 px 미만을 요구했고 최대 오차는 0.537 px였다. 첫 장면의 두 마커 간 거리 비율 1.0999는 예상 1.0928과 0.015 이내다. 이 허용치는 리사이즈 및 YUV 색차 압축과 마커 중심의 부분 픽셀 차이를 고려했다.

1,800프레임 전체를 160×90으로 내려 검사했다. 외곽 RGB 합 최솟값 101, 프레임 평균 최솟값 95.14, 컷 제외 연속 프레임 평균 변화 최댓값 4.71로 각각 25 초과, 25 초과, 15 미만을 만족했다. 검은 테두리, 빈 프레임, 큰 밝기 급변 징후는 없었다. 미세한 국소 결함 전부를 배제하는 시험은 아니다. [실측값](../verification/camera/comparison.json) · [검증 화면](../verification/index.html#p13)

## 10. 정적 검사 및 빌드

TypeScript, ESLint, 빌드 및 Electron 개발 실행과 종료가 성공했다. Vitest 전체 667건이 통과했고 Intel QSV 하드웨어 비교 1건은 제외했다. 전체 Electron 33건 중 32건이 처음에 통과했다. 한 건은 이전 애니메이션 1,440번째 프레임의 로드가 끝나기 전에 배경을 캡처했다. 실제 캔버스에 표시된 프레임 번호를 확인하도록 변경한 뒤 같은 오차 기준으로 204개 비교를 통과했다. 카메라 UI도 재검증했다. 별도 실제 내보내기 시험 3건을 통과했다. BARA_CAMERA_VIDEO는 자체 제작한 동영상의 1.5배속 구간과 정지 구간에 회전 채널 및 카메라를 적용해 4초를 출력한 추가 검사다.

## 11. 발견한 문제와 수정

캐시와 섬네일 갱신이 사용자 편집처럼 일괄 계획을 취소하는 현상을 발견했다. 프로젝트 ID, 시퀀스 및 편집 리비전을 기준으로 변경을 감지한다. 사용 중지된 카메라와 키도 덮어쓰지 않게 했다. JSON 저장 전후 음수 0 차이는 생성기에서 정규화했다. 첫 미디어 로딩 중 조기 캡처를 수정하고 마커 최소 검출량을 추가했다. 직접 변형과 카메라 핸들이 겹치지 않도록 모드를 분리했다.

## 12. 현재 제한

원근은 평행한 평면을 대상으로 한다. 단일 이미지에서 실제 시차를 생성하지 않는다. 자동 깊이 및 얼굴 인식은 인터페이스만 있다. 키 변환은 단일 평면, 블러 끔, 10,000프레임 이하로 제한한다. 모든 확대·크롭 조건에서 원본 픽셀의 품질을 보장할 수 없다. 모니터 도식은 편집용이다.

## 13. 미검증 환경

이 Windows 환경의 소프트웨어 인코딩과 일부 크기·FPS 조합을 측정했다. 다른 GPU, macOS, Linux, 장시간 4K 다중 레이어의 실시간 성능과 모든 코덱 조합은 확인하지 않았다.

## 14. 실행

로컬 START_BARA_STUDIO.bat을 실행하거나 npm run dev를 사용한다. Ctrl+O로 test-output 아래 프로젝트와 같은 이름의 .barastudio 파일을 연다. Ctrl+,에서 한국어로 전환할 수 있다.

## 15. 확인 방법

40초에서 45초 사이를 선택하고 Motion → Parallax에서 전경 깊이를 바꾼다. 적용 전후를 비교하고 Ctrl+Z로 복구한다. 100장 예제에는 이미 자동 모션이 있으므로 먼저 보호 결과를 확인한다. 새 결과가 필요하면 복사본에서 기존 카메라 교체를 명시적으로 선택한다. Ctrl+M으로 출력한다.

## 16. 다음 단계

트랙 전환에서 두 클립의 로컬 시각을 구한 뒤, 각 클립의 카메라와 모든 레이어를 먼저 합성한다. 향후 AI Director는 시드와 리비전이 있는 CameraMotionPlan을 검증한 뒤 동일한 미리보기와 적용 경로를 사용할 수 있다.

## 42단계 추가 검증

13단계 기록은 위에 보존했다. 후속 자동 연출, 피사체 추적, 깊이, 자동 리프레임, 장편 렌더와 회귀 테스트는 [42단계 검증 결과](CAMERA_TEST_REPORT_42.md)에서 확인한다.
