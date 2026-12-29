# 12 · 애니메이션 엔진

공통 평가 함수는 src/shared/animation/evaluate.ts에 있다. TimelineClip의 기본 transform과 선택 사항인 animation을 받아 특정 시점의 변형을 만든다. 시퀀스 시간은 프로젝트 프레임 단위다. 클립 시작 시간을 빼면 로컬 프레임이다. 원본 FPS, 정지 프레임, 재생 속도는 미디어 디코딩 시간에만 영향을 준다.

- [저장 단위와 검증](ANIMATION_CHANNELS.md) · [편집](KEYFRAME_SYSTEM.md) · [보간](INTERPOLATION.md)
- [시간 곡선](EASING_SYSTEM.md) · [베지어](BEZIER_CURVES.md) · [그래프](GRAPH_EDITOR.md) · [이동 경로](MOTION_PATH.md)
- [프리셋과 계획](ANIMATION_PRESETS.md) · [출력](ANIMATION_RENDERING.md) · [검증](ANIMATION_TEST_REPORT.md)

미리보기는 기존 SequenceProvider와 PreviewEngine이 활성 레이어를 찾은 뒤 pictures에서 평가한다. 드래그 미리보기에는 저장 전 값만 주입한다. 확정 시 publish가 변경된 트랙과 클립만 교체한다. 시간 이동은 읽기 경로만 사용한다. Inspector와 도구는 program의 시간에 맞춰 표시한다.

시간 탐색은 채널별 이진 검색과 최근 구간 캐시를 쓴다. 같은 제어점에서 계산한 마지막 진행률을 재사용한다. 참조 캐시는 불변 데이터에만 사용한다. 그래프는 보이는 시간의 키를 우선 추출한다. 이동 경로는 채널 변경 시 재계산한다. 미리보기의 정적 행렬은 변형 참조와 크기를 기준으로 재사용한다. 미리보기 레이어 한도는 64개다. 출력 한도는 [별도](ANIMATION_RENDERING.md)다.
