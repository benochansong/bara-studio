# BARA STUDIO 17 · 색상 보정 결과

## 1. 실제 구현

Color 작업 화면, 공통 픽셀 보정, 강도와 구간 키, 범위 조정 레이어, 마스크, 모니터 비교, 스코프, LUT와 사용자 룩, 기준 일치와 일괄 적용 및 렌더링을 연결했다. [검증 화면](../verification/index.html#p17)과 [출력별 측정값](../verification/color/outputs.json)은 이 작업 폴더에 있다. 기본 경로는 로컬 CPU 처리다.

## 2. 신규 파일

- `src/shared/color/` 아래 model.ts, space.ts, curves.ts, lut.ts, correction.ts, spatial.ts, pipeline.ts, analysis.ts, auto.ts, plan.ts, presets.ts, files.ts
- `src/renderer/src/color/` 아래 Workspace.tsx, Fields.tsx, Controls.tsx, Library.tsx, Scopes.tsx, Auto.tsx, state.ts, runtime.ts, batch.ts, analysis.worker.ts, desk.module.css
- `src/main/services/color.ts`, `tests/unit/color.test.ts`, `tests/colorRender.test.ts`, `tests/e2e/color.spec.ts`, `tests/fixtures/colorCharts.mjs`, `tests/fixtures/color.mjs`, `tests/fixtures/checkColor.mjs`
- docs 아래 COLOR_ENGINE, COLOR_MANAGEMENT, COLOR_GRADING, COLOR_CURVES, LUT_SYSTEM, AUTO_COLOR, COLOR_MATCH, COLOR_SCOPES, COLOR_RENDERING 및 이 보고서의 Markdown 파일
- verification/color 아래 12개 차트, 2개 CUBE, 화면 기록과 측정 JSON. test-output 아래 BARA_COLOR_GRADING_DEMO, BARA_COLOR_PRESET_SHOWCASE, BARA_COLOR_MATCH_100, BARA_COLOR_STRESS_TEST, BARA_COLOR_VIDEO의 프로젝트, 미디어, 보고서 및 출력 파일

## 3. 기존 파일 변경

저장소에 기준 커밋이 없어 16단계 작업 상태를 기준으로 기록했다.

- src/shared의 project.ts, render.ts, bridge.ts와 src/preload/index.ts
- src/main의 index.ts, engine/probe.ts, media/analysis.ts, services/files.ts, render/engine.ts, render/graph.ts, render/motion.ts, render/plan.ts
- src/renderer/src의 components/engine/Common.tsx, components/layout/Chrome.tsx, components/layout/Workspaces.tsx, components/preview/Monitor.tsx, preview/provider.ts, preview/engine.ts, preview/render.ts, timeline/commands.ts, timeline/placement.ts, timeline/ranges.ts, features/commands.ts, history/content.ts, stores/editor.ts, stores/preferences.ts, i18n/en.json, i18n/ko.json
- tests/e2e/camera.spec.ts, README.md, docs/ROADMAP.md, docs/DEVELOPMENT_LOG.md, docs/SHORTCUTS.md, docs/USER_GUIDE_KO.md, verification/index.html

## 4. 구조

[공통 엔진](COLOR_ENGINE.md)에서 클립별 키와 레이어 키를 평가한다. 입력 변환 → 기술 LUT → WB·기본 → 휠 → 커브 → HSL·선택 보정 → 연출 LUT → 연출·디테일과 마스크를 거친다. 클립별 결과를 카메라와 전환 및 문자와 합성한 뒤 출력 신호로 바꾼다. 선언형 데이터와 실행 코드를 분리했다.

## 5. 색공간

[SDR sRGB와 Rec.709](COLOR_MANAGEMENT.md), RGB·YUV의 전 범위와 제한 범위를 다룬다. FFprobe와 미디어 정보를 읽고 누락은 추정으로 표시한다. 영상의 색상 태그와 실제 변환을 함께 검사했다. 디스플레이 보정이나 HDR 마스터링은 지원 범위 밖이다.

## 6. 기본 보정

선형광 노출 ±5 EV, 상대 색온도와 색조, WB 스포이드, 명암·밝기·영역별 조절, 채도, 생동감, 감마, 피벗과 클리핑 완화를 제공한다. 12개 차트의 중립 보정 결과는 디코딩한 RGBA 바이트와 동일했다. 회색 127의 +1 EV를 전달함수 기반 기대값과 대조했다.

## 7. 휠

Lift, Gamma, Gain, Offset, Shadows, Midtones, Highlights, Global을 지원한다. 휠 드래그와 수치 입력을 연결하고 어두운 영역의 Lift 응답 및 350°→10° 보간을 확인했다. [가중치와 조작](COLOR_GRADING.md)

## 8. RGB와 HSL 커브

[11개 커브](COLOR_CURVES.md)의 점 순서, 끝점, 순환, 직선과 부드러운 보간을 구현했다. HSL 선택, 매트 확인, 경계 처리, 선택 색상 상대·절대 방식을 지원한다. UI에서 커브 점 추가와 저장을 확인했다.

## 9. LUT

[.cube](LUT_SYSTEM.md)의 1D·3D 표, 주석, 정의역과 오류 검증, 삼선형·사면체 보간을 구현했다. 17³·33³·65³ 항등 표는 두 방법으로 수치 확인했다. 비선형 2³ 표의 중심값은 각각 0.125와 0.5였다. 사용자 보정의 표 재입력과 앱에서 가져오기·내보내기를 확인했다. 공간 효과를 담은 룩은 표로 내보내지 못하도록 차단했다.

## 10. 자동 보정

[자동 스타일 15개](AUTO_COLOR.md)와 사용자 목표값을 지원한다. 낮은 신뢰도는 보정을 줄이고 검토 상태로 표시한다. 대표 프레임을 묶어 고정값 또는 장면 경계의 유지 키로 기록한다. 빠른 장면 변화를 모두 찾는 정밀 컷 검출은 아니다.

## 11. 기준 일치

[참조 갤러리](COLOR_MATCH.md)의 캡처와 저장, 노출·대비·WB·채도·통계·톤 분포·종합 일치 및 공통 설정 복사를 지원한다. 단순 합성 표본의 평균 밝기를 비교한 수치이며 주제나 연출 의도를 평가하지 않는다.

## 12. 이미지 100장

각각 5초인 100장에 대해 62번째 원본을 기준으로 500초 영상을 만들었다. 밝기 및 상대 색온도 편차를 준 같은 구도의 합성 자료다. 각 클립 가운데 프레임을 192×108로 읽고 Rec.709에서 sRGB로 되돌렸다. 기준 평균 밝기와의 평균 절대차는 0.080803 → 0.007359, 표본 집단의 표준편차는 0.087524 → 0.002159다. 분석과 계획 생성은 약 588 ms였다. Electron에서 미리보기 취소, 재분석, 한 번에 적용, 한 번의 Undo와 Redo, 저장 및 재열기를 확인했다.

## 13. 프리셋

직접 작성한 매개변수로 80개를 구성했다. 같은 입력 차트에서 양자화한 출력 80개가 모두 달랐다. 원본 프리셋의 변화량은 0이다. [80종 영상 표본](../verification/color/looks.png)은 각각 1초인 영상의 중간 프레임이다.

## 14. 스코프

실제 모니터의 히스토그램, 휘도·RGB 파형, RGB·YUV 퍼레이드, 벡터스코프를 표시한다. 16×16 입력에서 투명 픽셀 1개를 제외한 합계 255, 절반 영역 127과 중립색의 무채색 중심 집중을 확인했다. 비교·가이드·스포이드는 별도 화면에 표시한다. [해석 방법](COLOR_SCOPES.md)

## 15. CPU와 GPU

AMD Radeon 880M ANGLE WebGL2로 시험했다. 보정된 1920×1080 정지 화면에서 GPU 전환 버튼과 캔버스 전체 읽기까지 포함해 각 5회 CPU 중앙값 44.7 ms, WebGL2 28.2 ms (첫 60.3 ms), 채널 평균절대차 0.143/255 최대 4다. 재생 FPS는 이 값만으로 산출할 수 없다. [자료](../verification/color/webgl.json)

## 16. 색상 정확도

데모의 장면별 가운데와 마지막 애니메이션 구간을 합해 14개 지점을 비교했다. 실제 프로그램 캔버스, 보정 전 캔버스, frameWriter가 출력하는 인코딩 전 RGBA, MP4 디코딩 결과를 각각 320×180 RGB로 맞췄다. MP4는 BT.709 행렬과 전 범위로 디코딩한 뒤 sRGB 전달함수로 환산했다. 자막, 타이틀, 색차 서브샘플링과 축소 필터 차이가 포함된다. 0–255 채널 단위다.

| 비교 | 평균 | R | G | B | 최대 | 휘도 오차 | 클리핑 % | 프레임 평균 최대 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 모니터 → 합성 | 0.712 | 0.817 | 0.691 | 0.628 | 66.000 | 0.690 | 1.129 | 0.800 |
| 합성 → 출력 | 2.461 | 3.244 | 1.722 | 2.418 | 110.000 | 1.924 | 1.726 | 2.892 |
| 모니터 → 출력 | 2.760 | 3.514 | 2.069 | 2.698 | 98.000 | 2.281 | 1.726 | 3.174 |
| 원본 → 보정 후 | 14.472 | 15.038 | 10.579 | 17.800 | 126.000 | 7.645 | 1.023 | 25.977 |

프레임별 평균 오차 한도는 모니터와 합성 5, 합성과 출력 6, 모니터와 출력 8이다. 표의 최대는 개별 채널 최댓값이다. 윤곽과 문자의 국소 오차가 커서 픽셀 완전 일치를 보장하지 않는다. 클리핑은 결과 채널 중 0 또는 255 비율이며 원래 검정·흰색도 포함한다. [상세 자료](../verification/color/comparison.json)

## 17. 대량 처리

4K 이미지 500장에 17³ LUT 두 개를 적용해 500프레임을 출력했다. 100장 일치 영상 출력 시험은 211.7초, 500장 UHD 시험은 222.3초가 걸렸다. 대기·검사·인코딩을 포함한다. 초기 시험 도구가 4K 원본을 반복 디코딩하면서 마지막 관측 16.22 GB까지 증가했다. 별도 FFmpeg에서 192×108로 축소한 프레임을 스트림으로 전달하도록 바꿨다. 스코프 2종 계산은 500장에 1.135초, 50장마다 기록한 Node RSS는 290–320 MB였다. 이 값은 자식 FFmpeg 메모리를 포함하지 않으며 앱 전체의 최대 메모리로 해석하면 안 된다.

Electron에서 500장 프로젝트의 다섯 위치를 탐색했다. [자동화 대기 220 ms를 포함한 시간](../verification/color/uhd.json)은 1727–2058 ms, 각 위치에서 앱 관련 프로세스의 작업 집합 합은 1596–1996 MiB였다. 공유 메모리가 중복될 수 있다. 한국어 축소 창에서 스코프를 전환했다. 500장 전체 실시간 재생 성능은 측정하지 않았다.

## 18. MP4

기존 Export Engine으로 아래 10개를 출력했다. 전부 FFprobe에서 BT.709 primaries, transfer, matrix와 tv 범위 및 yuv420p를 확인했다. 영상·오디오 길이 차이는 최대 5 ms였다. 주요 프로젝트 다섯 개를 전 프레임 축소 디코딩해 전체 검정 프레임이 없음을 확인했다. 60초 데모에서 5초 간격 11개 구간의 기준음 상관 분석 오프셋은 모두 0샘플이다.

| 파일 또는 접미사 | 해상도 | fps | 프레임 | 초 |
|---|---|---:|---:|---:|
| GRADING_DEMO | 1920×1080 | 30 | 1800 | 60 |
| _4K | 3840×2160 | 24 | 48 | 2 |
| _QHD | 2560×1440 | 25 | 50 | 2 |
| _vertical | 1080×1920 | 50 | 100 | 2 |
| _square | 1080×1080 | 60 | 120 | 2 |
| _fraction | 1280×720 | 30000/1001 | 150 | 5.005 |
| PRESET_SHOWCASE | 1280×720 | 30 | 2400 | 80 |
| MATCH_100 | 1280×720 | 30 | 15000 | 500 |
| STRESS_TEST | 3840×2160 | 30 | 500 | 16.667 |
| VIDEO | 1280×720 | 30 | 60 | 2 |

마지막 검사는 실제 MP4 소스를 다시 가져와 흑백과 시간 노이즈 필터를 적용했다. 축소 디코딩한 60프레임의 평균 최대·최소 채널 차이는 0이었다. [데모 장면](../verification/color/scenes.png) · [출력 경로](COLOR_RENDERING.md)

## 19. 실행 검증

npm run typecheck, lint, test, build를 실행했다. 단위 테스트 1,039개 통과, 1개 건너뜀. npm run dev로 BARA STUDIO 창 실행을 확인했다. npm run test:e2e의 첫 전체 검사는 50개 중 49개 통과, 카메라 일괄 취소가 진행 표시를 놓쳐 실패했다. 표시와 취소를 같은 화면 갱신에서 처리하도록 검사 방법을 바꿨다. 추가 검사 중 발견한 편집 입력 문제 수정 후 카메라 일괄 취소와 색상 UI 전체 6개를 다시 실행해 모두 통과했다. 실제 출력 검증은 별도 렌더링 통합 테스트로 실시했다.

## 20. 18단계 연결

독립적인 18단계 추적 시스템은 현행 코드에 없었다. 조정 레이어와 사각형·타원·알파·휘도 마스크를 구현했다. 베지어 및 추적 마스크에 대해서는 공급 타입을 정의했으며 공급자가 없으면 출력 전에 중단한다. 기존 합성기에서 보정된 영상 위에 자막과 제목을 렌더링했다.

## 21. 발견과 수정

인코더의 기본색과 전달함수 누락을 발견해 구간 및 최종 단계 속성을 명시했다. 부분 범위도 시퀀스의 색상 처리 여부를 따르게 했다. 투명 픽셀 뒤의 HSL 인덱스, 잘못된 키 값, 색상 썸네일의 기록 거부, 캐시 생성 전 썸네일 접근, SVG 포인터 차단 및 LUT 교체 후 GPU 표 무효화를 수정했다. 시간 필터의 참조를 각 보정 단계의 같은 색상 기준으로 일치시켰다. 프레임 추출 목록도 시간 순서로 정렬해 비교 순서 오류를 제거했다. FFprobe 조회 완료가 스포이드를 해제하는 문제와 버튼의 포커스 이동이 커브 편집을 취소하는 문제를 수정했다.

## 22. 미완성 및 지원 제한

전용 HDR·Log·P3 색상 변환, 임의 ICC 변환, 고비트 심도 합성, .3dl과 .look, 추적 및 베지어 공급기, 픽셀 단위 부분 갱신, 전 효과의 GPU 가속은 미지원이다. HSL 매트 미리보기는 원본 기준이다. 시간 필터의 이전 표본은 탐색·클립·출력 조각 경계에서 초기화된다. 일반 사용자 프로젝트의 16 MiB 파일 한도가 적용된다. 표와 프리셋은 프로젝트별로 관리한다.

## 23. 환경상 확인하지 못한 범위

다른 GPU 제조사, 보정된 외부 모니터, 모든 Windows 디스플레이 배율, 20분 내내 복합 4K 보정을 재생하는 경우의 프레임률은 검증하지 않았다. 합성 시험의 오차를 임의의 실사, 잡음 및 극단적인 색상 변환에 일반화할 수 없다.

## 24. 실행

프로젝트 폴더에서 START_BARA_STUDIO.bat를 실행하거나 Node.js 환경에서 npm run dev를 사용한다. 샘플과 FFmpeg 바이너리는 이 컴퓨터의 로컬 자료다.

## 25. 확인 순서

Ctrl+O로 test-output/BARA_COLOR_GRADING_DEMO/BARA_COLOR_GRADING_DEMO.barastudio를 열고 Shift+C를 누른다. 두 번째 클립에서 Exposure를 조절하고 Shift+B로 비교한다. Curves에서 점을 추가하고 하단 스코프와 상단 세로 분할을 살핀다. Reference로 표본을 캡처하고 Auto에서 대상과 보존 정책을 고른다. 원본 데모를 유지하려면 사본으로 저장한다.

## 26. 다음 단계

기본색 및 프레임 시간의 해석을 [공통 엔진](COLOR_ENGINE.md)에 유지한다. 시간 매핑을 추가할 때 소스 기준 키와 타임라인 기준 키, 조정 레이어의 시퀀스 시각을 구분하고, 추적 마스크는 원본 PTS를 제공받게 설계한다. 추적 범위를 보장할 수 없는 보안 가림은 출력 허용 대상으로 간주하지 않는다.
