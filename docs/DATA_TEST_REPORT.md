# 44 · 데이터 시각화와 인포그래픽 검증

2026-12-28 Windows 로컬 실행. 전체 상태는 **부분 구현**이다. 표 입력에서 편집, 저장, 재열기와 실제 내보내기까지 연결했다. 시험 영상은 화면에 가상 자료임을 표시한 기능 검증본이다. 실제 연봉·기업 실적·주가 등으로 인용하지 않는다.

1. **기존 구조 분석** 타임라인·이력·내보내기, 변환·키·제목·자막, 발음·음성 시간 정보와 동기화, AI 프로젝트·대본·조사·스토리보드·제작, 감독·샷·그래픽의 연결 지점을 확인했다. 분석에 재사용한 자료는 편집 시퀀스의 영상, 대사와 자막, 승인된 조사 표다. 기존 단계의 모든 AI 서비스를 실행한 것은 아니다. Git에 현재 작업을 비교할 로컬 커밋이 없어 43단계를 마친 직후의 파일 스냅샷과 비교했다.
2. **새 기능** [표 입력](DATA_IMPORT.md), [편집](SPREADSHEET_EDITOR.md), 검증·계산, 공통 차트 캔버스, 선택·배치, 키와 대사 시간, 로컬 추천, 출처, 승인과 실제 V3 배치, 저장 및 합성을 연결했다. [전체 구조](DATA_VISUALIZATION_ENGINE.md)
3. **생성 파일** 하단 신규 파일 목록을 참조한다. 출력물은 따로 링크했다.
4. **수정 파일** 하단 수정 파일 목록을 참조한다. 기존 프로젝트와 캐시를 일괄 삭제하거나 Git으로 되돌리지 않았다.
5. **라이브러리** 추가 없음. fflate와 TextDecoder, Canvas, Zod, FFmpeg, FFprobe, 기존 React·Electron·Playwright를 사용했다. XLSX 쓰기는 스토리보드 구현을 분리해 공유한다. 데이터는 외부로 보내지 않았다.
6. **입출력** 구현 및 검증 완료. CSV·TSV·XLSX·JSON과 중첩 경로, 붙여넣기·직접 입력, 프로젝트 표와 승인된 조사 자료, 사용자 GeoJSON을 지원한다. 엑셀 범위와 저장된 수식 결과는 제한된 OOXML 문법에서 처리한다. 가져오기 12 MiB, 10만 행·128열·50만 셀, XLSX 내보내기 26열·49,999 데이터 행까지다.
7. **차트** 요청된 30종과 카드·카운터·OHLC·지도, 총 34종을 구현해 가로와 세로 Canvas 그리기를 확인했다. 각 종류의 심화 기능은 부분 구현이다. [유형별 연결 열](CHART_ENGINE.md)
8. **템플릿** 8개 범주 80개를 표에 연결하고 생성 및 기본 그리기를 검사했다. 20개 스타일을 순환해 사용했다. 구성·동작·표시 개수와 바인딩 기반의 프리셋이다. 80개가 모두 서로 다른 차트 알고리즘을 사용하는 것은 아니다. [목록](DATA_TEMPLATES.md)
9. **계산 정확성** 18개 계산, 결측과 보간, 기준값 0과 음수, 20%에서 30%로의 10%p 및 50% 증가, CAGR, 원화 만·억·조, 반올림, 역방향 프레임과 최종값을 검사했다. [표시 규칙](DATA_CALCULATION.md) · [검사 범위](DATA_VALIDATION.md)
10. **순위 경주** 30개 가상 기업과 2000~2025년 26개 관측 시점의 상위 10개 항목과 수치가 정렬한 원자료와 일치했다. H.264 디코딩 후 각 관측 시점에 가장 가까운 프레임에서 260개 막대 길이를 측정했다. 유효 폭 855.82px 기준 최대 오차 2.368px, 연봉 막대 5개는 1.116px 미만이다. [순위 측정](../test-output/Data44/Data_BarChartRace/Reports/Bar_Pixels.json) · [연봉 측정](../test-output/Data44/Data_BarChart/Reports/Bar_Pixels.json)
11. **금융** 가상 60개 일자의 캔들·거래량·이동평균·종가·수익률·기준 100과 날짜 축을 출력했다. 마지막 종가 193원, 변화율 41.91%, 기준 지수 141.9를 프레임에서 확인했다. 실시간 시세와 배당·분할 자동 조정은 미구현이다. [금융 입력](FINANCIAL_CHART.md)
12. **지도** 부분 구현. 도시 5곳에 가상 수량을 배치한 거품 지도를 출력했다. 단순 경위도 투영과 GeoJSON 속성의 정확한 일치만 사용한다. [지도 제한](MAP_VISUALIZATION.md)
13. **AI 시각화** 부분 구현. 대본·자막의 숫자 위치, 추천과 사유, 대안, 표와의 수치 일치 여부를 표시한다. 로컬 규칙 기반이며 LLM 분석과 자동 사실 확인을 하지 않는다. 중단·재개·개별 재검사는 해당 창의 메모리에서 동작한다. [승인 절차](DATA_STORYTELLING.md)
14. **내레이션** 수동 단어 시각이 있는 한국어 시험 자막에서 ‘삼천오백만’과 3,500만 원의 시작점을 대조했고 없는 경우 추정 표시를 검사했다. 장편 2편의 실제 화자 음성 동기화는 검증하지 않았다. 영상의 AAC는 무음 트랙이다.
15. **출처** 승인 조사 표의 수정값 및 출처 ID, 가상 자료 경고, 저장된 표, 수치 변경과 잠금, 오래된 리비전 거절을 검사했다. 원본 변경을 자동으로 감시하지 않는다. [자료 관리](DATA_SOURCE_MANAGEMENT.md)
16. **출력** 아래 표의 12개 파일은 실제 BARA 편집 프로젝트를 저장·복원하고 snapshotForRender, prepare, Queue와 render로 합성했다. 첫 장과 42% 지점, 끝 장면을 추출했다. FFprobe의 디코딩 프레임 수와 스트림 길이가 전부 일치했다. 15분 시나리오 A는 제시된 5개 수치로 만든 비교본과 가상 직업 5개를 추가한 TOP 10 버전을 따로 보관한다. 20분 시나리오 B는 기업·국가·시장 자료를 이용한 20개 시험 구간이다. 일부 도표와 구성은 반복한다.
17. **자동 검사** npm run typecheck, lint, build와 격리 프로필의 dev 실행을 확인했다. 전체 단위 테스트 50개 파일에서 2,851건 통과, 조건부 생략 1건, 실패 0건. 최신 시각화 단위 156건 통과. Electron의 데이터 편집·표 수정·취소·재적용·저장·재열기·MP4 출력, 그래픽 회귀 2건과 프로그램 모니터 비교 6건도 통과했다. 6개 영상, 총 54프레임에서 축소한 미리보기와 디코딩 영상의 프레임별 평균 RGB 절대 오차는 최대 4.260/255였다. 장면의 35개와 입력 34가 다를 때 승인을 차단하고 35로 수정한 뒤 단일 그래픽으로 적용하는 [검토 테스트](../verification/data44/Review.png)도 통과했다. 중복 재실행을 제외한 대상 Electron 테스트는 10건이다. 전체 앱의 모든 Electron 테스트를 실행한 것은 아니다. [한국어 화면](../verification/data44/Editor-ko.png) · [영어 화면](../verification/data44/Editor-en.png)
18. **성능** 아래 실측표를 참조한다. 테스트 프로세스에서 표본을 측정했다. 캐시가 차기 전후, 디스크, 병행 작업의 영향이 있다. 장기 누수가 없다는 보증은 아니다.
19. **수정 사항** 4개 패널이 3+1로 배치되던 문제를 2×2로 수정했다. 도시 라벨 겹침, 편집 직후 0으로 보이는 프레임, 영어 금액 축약 정밀도, 큰 표의 직렬화 비용과 가상 자료 출력 경고를 개선했다. 숫자 수정 시 검증 상태와 승인 결과를 다시 확인하도록 했다. 카메라 분석의 대사가 비어 있을 때 프로젝트 장면 원문을 읽도록 고쳤다. 검토 테스트에서 미디어 접근 권한 처리와 실제 장면 승인 대화상자의 중복 응답을 분리한 뒤 재검증했다.
20. **부분 구현과 미구현** 사용자 정의 수식 문법 입력은 제공하지 않고 정해진 계산을 사용한다. 세밀한 축 절단·금융 보정, 이미지 막대와 로고, 반원·다중 고리와 모든 숫자 전환 효과, 임의 지도 경계 카탈로그와 시계열 지도, 지도 카메라 확대, 모든 인포그래픽 유형의 개별 전용 편집기, 완전한 행·열 변경 이력과 장기 체크포인트, 외부 대형 표 분리 저장, 무인 제작 단계 자동 실행은 남아 있다. TOP 자료는 이름의 정렬과 선택한 시점의 관측값을 사용한다.
21. **추가 환경 및 실행 검증 필요** 실제 검증 환경은 Ryzen AI 9 365, RTX 5060 Laptop이다. 요청한 Ryzen 7 9800X3D·RX 9070 XT는 별도 확인이 필요하다. 여러 제작사의 복잡한 XLSX, 자체 행정구역 지도, 실제 음성이 있는 장편과 장시간 반복 메모리 검사는 추가 자료가 필요하다. 4K는 정지 프레임만 검사했다. 차트의 SVG·시퀀스·ProRes는 43단계의 검증된 출력 경로에 연결했으며 이번 차트별 실파일 검사는 PNG와 MP4 중심이다.
22. **실행** START_BARA_STUDIO.bat → 새 프로젝트 또는 예제 열기 → Ctrl+Alt+Shift+D → 자료 선택 → 차트 및 동작 설정 → 적용 → Ctrl+S → Ctrl+M. 기존 차트는 두 번 눌러 편집한다. [12가지 사용법](USER_GUIDE_KO.md#data44)
23. **45 준비** [RankingDataset과 RankingItem](BAR_CHART_RACE.md)에 정렬 방향, 순위 기준, 동점 처리, 이전 순위, 단위와 출처를 담았다. 전체 순위 영상 제작은 이번 범위 밖이다.

## 실제 출력

전부 30fps H.264 MP4와 AAC 48kHz다. Shorts는 1080×1920, 나머지는 1920×1080이다. 작업 시간은 해당 Render_Report.json의 elapsedMs다.

| 영상 | 길이 | 디코딩 프레임 | 렌더 작업 | 파일과 근거 |
|---|---|---|---|---|
| [Data_BarChart](../test-output/Data44/Data_BarChart/Exports/Data_BarChart.mp4) | 10초 | 300 | 20.402초 | [편집 파일](../test-output/Data44/Data_BarChart/Data_BarChart.barastudio) · [검사](../test-output/Data44/Data_BarChart/Reports/Data_Checks.json) · [끝 장면](../test-output/Data44/Data_BarChart/Reports/Frame_299.png) |
| [Data_LineChart](../test-output/Data44/Data_LineChart/Exports/Data_LineChart.mp4) | 10초 | 300 | 19.577초 | [편집 파일](../test-output/Data44/Data_LineChart/Data_LineChart.barastudio) · [검사](../test-output/Data44/Data_LineChart/Reports/Data_Checks.json) · [끝 장면](../test-output/Data44/Data_LineChart/Reports/Frame_299.png) |
| [Data_DonutChart](../test-output/Data44/Data_DonutChart/Exports/Data_DonutChart.mp4) | 10초 | 300 | 16.683초 | [편집 파일](../test-output/Data44/Data_DonutChart/Data_DonutChart.barastudio) · [검사](../test-output/Data44/Data_DonutChart/Reports/Data_Checks.json) · [끝 장면](../test-output/Data44/Data_DonutChart/Reports/Frame_299.png) |
| [Data_NumberCounter](../test-output/Data44/Data_NumberCounter/Exports/Data_NumberCounter.mp4) | 10초 | 300 | 18.203초 | [편집 파일](../test-output/Data44/Data_NumberCounter/Data_NumberCounter.barastudio) · [검사](../test-output/Data44/Data_NumberCounter/Reports/Data_Checks.json) · [끝 장면](../test-output/Data44/Data_NumberCounter/Reports/Frame_299.png) |
| [Data_BarChartRace](../test-output/Data44/Data_BarChartRace/Exports/Data_BarChartRace.mp4) | 300초 | 9,000 | 132.505초 | [편집 파일](../test-output/Data44/Data_BarChartRace/Data_BarChartRace.barastudio) · [검사](../test-output/Data44/Data_BarChartRace/Reports/Data_Checks.json) · [끝 장면](../test-output/Data44/Data_BarChartRace/Reports/Frame_8999.png) |
| [Data_FinancialChart](../test-output/Data44/Data_FinancialChart/Exports/Data_FinancialChart.mp4) | 180초 | 5,400 | 96.478초 | [편집 파일](../test-output/Data44/Data_FinancialChart/Data_FinancialChart.barastudio) · [검사](../test-output/Data44/Data_FinancialChart/Reports/Data_Checks.json) · [끝 장면](../test-output/Data44/Data_FinancialChart/Reports/Frame_5399.png) |
| [Data_MapVisualization](../test-output/Data44/Data_MapVisualization/Exports/Data_MapVisualization.mp4) | 10초 | 300 | 22.203초 | [편집 파일](../test-output/Data44/Data_MapVisualization/Data_MapVisualization.barastudio) · [검사](../test-output/Data44/Data_MapVisualization/Reports/Data_Checks.json) · [끝 장면](../test-output/Data44/Data_MapVisualization/Reports/Frame_299.png) |
| [Data_Infographic](../test-output/Data44/Data_Infographic/Exports/Data_Infographic.mp4) | 10초 | 300 | 24.584초 | [편집 파일](../test-output/Data44/Data_Infographic/Data_Infographic.barastudio) · [검사](../test-output/Data44/Data_Infographic/Reports/Data_Checks.json) · [끝 장면](../test-output/Data44/Data_Infographic/Reports/Frame_299.png) |
| [Data_Shorts](../test-output/Data44/Data_Shorts/Exports/Data_Shorts.mp4) | 60초 | 1,800 | 38.765초 | [편집 파일](../test-output/Data44/Data_Shorts/Data_Shorts.barastudio) · [검사](../test-output/Data44/Data_Shorts/Reports/Data_Checks.json) · [끝 장면](../test-output/Data44/Data_Shorts/Reports/Frame_1799.png) |
| [Data_Career 10개 직업](../test-output/Data44_Top10/Data_Career/Exports/Data_Career.mp4) | 900초 | 27,000 | 309.257초 | [편집 파일](../test-output/Data44_Top10/Data_Career/Data_Career.barastudio) · [검사](../test-output/Data44_Top10/Data_Career/Reports/Data_Checks.json) · [끝 장면](../test-output/Data44_Top10/Data_Career/Reports/Frame_26999.png) |
| [Data_Industry](../test-output/Data44/Data_Industry/Exports/Data_Industry.mp4) | 1200초 | 36,000 | 630.709초 | [편집 파일](../test-output/Data44/Data_Industry/Data_Industry.barastudio) · [검사](../test-output/Data44/Data_Industry/Reports/Data_Checks.json) · [끝 장면](../test-output/Data44/Data_Industry/Reports/Frame_35999.png) |
| [Data_Career 5개 직업 비교본](../test-output/Data44/Data_Career/Exports/Data_Career.mp4) | 900초 | 27,000 | 404.423초 | [편집 파일](../test-output/Data44/Data_Career/Data_Career.barastudio) · [검사](../test-output/Data44/Data_Career/Reports/Data_Checks.json) · [끝 장면](../test-output/Data44/Data_Career/Reports/Frame_26999.png) |

[투명 PNG](../test-output/Data44/Data_Transparent.png) · [예제 CSV](../test-output/Data44/Sample_Dataset.csv) · [예제 XLSX](../test-output/Data44/Sample_Dataset.xlsx) · [예제 프로젝트](../test-output/Data44/Sample_Data_Project.barastudio)

## 표 처리 실측

2열 CSV 시험의 시간은 밀리초 단위다. 1920×1080에서 서로 다른 세 프레임을 그리고 마지막 장을 PNG로 인코딩했다. 프로젝트 열에는 컴파일, 직렬화와 재파싱을 포함한다. [측정 JSON](../test-output/Data44/Performance.json)

| 행 | 해석 및 스키마 | 검사 | 이동평균 | 세 프레임 및 PNG | 프로젝트 | RSS 표본 최대 |
|---|---|---|---|---|---|---|
| 100 | 3.5 | 2.0 | 0.4 | 88.3 | 16.9 | 198 MiB |
| 1,000 | 1.7 | 2.0 | 0.5 | 62.1 | 14.2 | 218 MiB |
| 10,000 | 9.9 | 14.0 | 1.9 | 115.7 | 106.5 | 261 MiB |
| 100,000 | 137.8 | 170.2 | 31.2 | 341.9 | 998.2 | 483 MiB |

최종 수치는 문서 복원 단계의 차트 재검사를 포함한다. 측정은 같은 프로세스에서 작은 표부터 차례로 진행했다. 대형 프로젝트에서는 편집할 때마다 재검사와 사본 생성 비용이 더 들 수 있다.

## 신규 파일 55개

- src/main/services/data.ts
- src/main/services/sheet.ts
- src/shared/visualization/bars.ts
- src/shared/visualization/catalog.ts
- src/shared/visualization/compiler.ts
- src/shared/visualization/director.ts
- src/shared/visualization/files.ts
- src/shared/visualization/import.ts
- src/shared/visualization/map.ts
- src/shared/visualization/model.ts
- src/shared/visualization/other.ts
- src/shared/visualization/plot.ts
- src/shared/visualization/race.ts
- src/shared/visualization/radial.ts
- src/shared/visualization/render.ts
- src/shared/visualization/trend.ts
- src/shared/visualization/validation.ts
- src/shared/visualization/values.ts
- src/shared/visualization/workbook.ts
- src/renderer/src/visualization/Grid.tsx
- src/renderer/src/visualization/Input.tsx
- src/renderer/src/visualization/Inspector.tsx
- src/renderer/src/visualization/labels.ts
- src/renderer/src/visualization/Library.tsx
- src/renderer/src/visualization/parse.worker.ts
- src/renderer/src/visualization/session.ts
- src/renderer/src/visualization/Stage.tsx
- src/renderer/src/visualization/workspace.css
- src/renderer/src/visualization/Workspace.tsx
- docs/BAR_CHART_RACE.md
- docs/CHART_ANIMATION.md
- docs/CHART_ENGINE.md
- docs/DATASET_MODEL.md
- docs/DATA_CALCULATION.md
- docs/DATA_IMPORT.md
- docs/DATA_RENDERING.md
- docs/DATA_SOURCE_MANAGEMENT.md
- docs/DATA_STORYTELLING.md
- docs/DATA_TEMPLATES.md
- docs/DATA_TEST_REPORT.md
- docs/DATA_VALIDATION.md
- docs/DATA_VISUALIZATION_ENGINE.md
- docs/FINANCIAL_CHART.md
- docs/INFOGRAPHIC_ENGINE.md
- docs/MAP_VISUALIZATION.md
- docs/SPREADSHEET_EDITOR.md
- tests/dataBars.test.ts
- tests/dataRender.test.ts
- tests/dataScale.test.ts
- tests/dataVerify.test.ts
- tests/e2e/data.spec.ts
- tests/e2e/dataPixels.spec.ts
- tests/e2e/dataReview.spec.ts
- tests/fixtures/data44.ts
- tests/unit/visualization.test.ts

## 수정 파일 20개

- src/main/index.ts
- src/preload/index.ts
- src/shared/bridge.ts
- src/main/render/plan.ts
- src/main/services/files.ts
- src/main/storyboard/files.ts
- src/renderer/src/App.tsx
- src/shared/graphics/layout.ts
- src/shared/graphics/model.ts
- src/shared/graphics/render.ts
- src/shared/titles/renderer.ts
- src/renderer/src/graphics/Workspace.tsx
- src/renderer/src/components/engine/Common.tsx
- src/renderer/src/components/timeline/Tracks.tsx
- docs/DEVELOPMENT_LOG.md
- docs/ROADMAP.md
- docs/SHORTCUTS.md
- docs/USER_GUIDE_KO.md
- tests/examplePipeline.ts
- README.md
