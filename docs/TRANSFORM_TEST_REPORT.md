# 11 · 변형 편집과 실제 출력 검증

## 구현과 수정 (1–5)

정적 변형 속성, 숫자와 직접 조작, 선택과 가이드, 그룹, 복사와 선택 적용, 초기화, 프리셋을 구현했다. 기존 평면 변형 구조는 유지했다. 화면 조작에서 전역 SVG 설정이 입력을 가로막는 문제와 시험용 이미지 축소 크기 오류를 고쳤다. 예제에서 보조 영상과 장식 경계가 맞도록 원본 시험 그래픽을 고쳐 다시 출력했다.

주요 변경은 src/shared/geometry.ts, transformTools.ts, handles.ts, src/renderer/src/transform, preview/render.ts, preview/engine.ts, src/main/render/graph.ts와 양 언어 문자열이다. 앱 의존성 추가 없음. 시험용 그림은 로컬 .tools/graphics의 @napi-rs/canvas로 생성했다.

## 계산, 조작과 저장 (6–14)

[변형 엔진](TRANSFORM_SYSTEM.md)에서 공통 [행렬](TRANSFORM_MATRIX.md)을 사용한다. 기본 맞춤은 시퀀스와 원본의 가로 및 세로 비 중 작은 값이다. 표시 위치는 화면 중앙 + 맞춤 기준점 + 이동량이다. 기준점 이동 시 기존 화면상의 새 피벗 위치를 구해 이동량을 보정한다. 부호 있는 배율과 시계 방향 회전, 원본 퍼센트 자르기를 적용한다. [기준점](ANCHOR_POINT.md) · [자르기](CROP_SYSTEM.md)

[직접 조작](CANVAS_MANIPULATION.md)은 모니터 좌표를 역변환하고 투명 이미지의 픽셀을 검사한다. 그룹 이동과 균등 확대, 중심 회전, 정렬, 균등 배치 및 개별 적용을 지원한다. 자르기와 기준점 직접 편집은 단일 대상이다. 그룹 전단은 제공하지 않는다. 드래그 한 번은 기록 한 건이다. 값 변경, 취소, 다시 실행, Esc 취소, 선택 속성 붙여넣기, 실제 복제본 저장과 재열기를 Electron으로 시험했다.

## 출력 비교 (15–17)

[시험 프로젝트](../test-output/BARA_STUDIO_TRANSFORM_TEST/BARA_STUDIO_TRANSFORM_TEST.barastudio) · [60초 MP4](../test-output/BARA_STUDIO_TRANSFORM_TEST/Exports/BARA_STUDIO_TRANSFORM_TEST.mp4) · [4K 발췌](../test-output/BARA_STUDIO_TRANSFORM_TEST/Exports/BARA_STUDIO_TRANSFORM_TEST_4K.mp4)

20개 미디어와 38개 클립을 조합했다. 1920×1080 30fps 1,800프레임 H.264 AAC 출력은 29,959,603바이트, CPU 27.811초다. 16–18초 구간을 3840×2160 60프레임으로도 출력했다.

[10개 장면 비교](../verification/transform/comparison.png)에서 미리보기와 디코드한 파일을 480×270으로 맞추어 RGB 채널 평균 절대 오차를 계산했다. 255 기준 2.02–3.38이다. 510프레임의 4K 축소 결과는 2.19다. 카드 장면 360, 510, 810, 960프레임에서 채도 기준 외곽 차이는 최대 1 축소 픽셀이다. 다른 장면에서 색상 임계값으로 추출한 외곽 차이가 최대 45픽셀로 나타나 복합 장면의 위치 검증값으로 쓰지 않았다. [원자료](../verification/transform/comparison.json)

## 성능과 회귀 (18–20)

행렬 50,000번 50.21ms, 그룹 50개 항목 1,000번 95.36ms였다. 포인터 입력부터 SVG 변경까지 9회 2.3–3.1ms이며 디스플레이 출력 지연은 제외했다. [부하 시험](../verification/transform/load.json)은 4K 소스를 포함한 정지 영상 5개와 이미지 10개에서 키보드 이동 25회에 자동화 왕복 포함 2.34초, 렌더러 작업 집합 345,124KiB, GPU 프로세스 1,667,388KiB였다. 전용 그래픽 메모리 측정값은 아니다.

dev 실행, 타입, 린트, 빌드 성공. 단위 시험 505건 통과(변형 81건 포함), Intel QSV 환경 의존 1건 건너뜀. 렌더링 별도 11건, 전체 Electron 25건과 추가 레이어 부하 1건 통과. 이전 미디어, 저장, 타임라인, 기록, 재생과 출력 시험이 포함된다.

## 한계와 다음 단계 (21–23)

투명 패딩은 정렬 외곽에 포함되고 영상의 픽셀 알파 선택은 지원하지 않는다. 모든 DPI와 디코더, 회전 메타데이터 조합, 하드웨어, 장시간 4K 다층 실시간 성능은 검증하지 않았다. 11단계는 정적 속성까지다. evaluateTransform과 matrixAtFrame에서 프레임을 받아 같은 위치 계산을 재사용할 수 있다.
