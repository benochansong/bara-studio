# 44 · 데이터 시각화

Ctrl+Alt+Shift+D로 데이터 작업 공간을 연다. 기존 음악·영상, 제목, 자막, 그래픽과 같은 시퀀스에 데이터 그래픽을 놓을 수 있다. 첫 실행은 기존 언어 설정을 따른다.

| 구성 | 구현 |
|---|---|
| Main | services/data.ts에서 파일 선택, 제한, 읽기 및 저장을 담당한다. preload는 승인된 창의 studio:data 한 경로만 노출한다. |
| 해석 | renderer/src/visualization/parse.worker.ts에서 전송받은 바이트를 해석한다. [가져오기](DATA_IMPORT.md) |
| 표 | shared/visualization의 model, values, validation에서 자료형, 계산과 검증을 처리한다. [표](SPREADSHEET_EDITOR.md) · [모델](DATASET_MODEL.md) |
| 분석 | director에서 로컬 규칙과 대사 타이밍을 연결한다. [제안](DATA_STORYTELLING.md) |
| 차트 | catalog, plot, trend, radial, bars, race, map, other로 분리했다. [차트](CHART_ENGINE.md) |
| 적용 | compiler가 43단계의 레이어·브랜드·바인딩을 사용해 승인 계획을 만든다. compileGraphics가 사본을 검증한 뒤 기존 편집 이력에 한 번 적용한다. |
| 합성 | graphics/render에서 레이어 좌표계를 적용하고 drawChart를 호출한다. [렌더링](DATA_RENDERING.md) |

새 의존성은 없다. 별도의 네트워크 접속이나 유료 API 호출 없이 실행한다. [한국어 사용법](USER_GUIDE_KO.md#data44) · [실행 결과와 미구현 항목](DATA_TEST_REPORT.md)
