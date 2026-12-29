# 타임라인 첫 사용

1. Edit에서 Ctrl+I로 파일을 가져온다. 타임라인 탭의 +를 누르거나 기본 시퀀스를 사용한다. [시퀀스 관리](SEQUENCE_MANAGEMENT.md)
2. 트랙 머리글에서 V1과 A1처럼 파란 번호를 확인한다. 번호를 누르면 영상과 음성 대상이 각각 정해진다. [트랙 관리](TRACK_MANAGEMENT.md)
3. 파일을 두 번 클릭한다. 필요한 부분의 시작에서 I, 마지막 프레임에서 O를 누른다. 모니터의 목록 추가 아이콘을 누르고 배치 위치와 사용 트랙을 지정한다. [클립 등록과 선택](TIMELINE_CLIPS.md)
4. 타임라인의 시간 눈금을 누르거나 빨간 재생 헤드를 끈다. Space로 재생하고 타임코드 숫자를 클릭해 원하는 프레임으로 이동한다. Program의 화면과 같은 프레임이다. 영상은 아래부터 위로 합성되고 소리는 활성 트랙별로 재생된다.
5. 마커와 작업 영역을 설정하고 Ctrl+S로 저장한다. M은 타임라인에서 마커 편집 창을 열고 모니터에서 음소거를 전환한다. [단축키](SHORTCUTS.md)

## 탐색

Ctrl+휠은 포인터 위치, +와 -는 재생 헤드 또는 중앙을 기준으로 확대한다. Shift+Z는 전체 구간을 맞춘다. Shift+휠로 가로 이동한다. 일반 휠은 세로 이동이다. 타임라인 설정에서 자동 따라가기, 페이지 이동 또는 끄기를 선택한다.

눈금의 마커를 한 번 누르면 이동하고 두 번 누르면 이름, 색상, 메모와 길이를 편집한다. 목록에서 이동하거나 삭제한다. 작업 영역 버튼에서 첫 프레임과 마지막 프레임을 지정한다. 한 번 재생, 반복, 구간 확대와 해제를 지원한다. 빈 시퀀스에는 작업 영역을 만들 수 없다. 원본 선택 구간과 독립적으로 저장한다.

[내부 명령](TIMELINE_COMMANDS.md) · [스냅](TIMELINE_SNAPPING.md) · [성능과 한계](TIMELINE_PERFORMANCE.md) · [저장 형식](PROJECT_FORMAT.md)

## 드래그 편집

[드래그 안내](DRAG_AND_DROP.md), [배치](TIMELINE_PLACEMENT.md), [충돌](COLLISION_DETECTION.md), [삽입과 덮어쓰기](INSERT_OVERWRITE_EDITING.md)를 참고한다. 가상 스크롤의 너비는 드래그 동안 오른쪽으로 늘어나며 픽셀당 프레임 수를 바꾸지 않는다.

## 07 편집

[클립 편집 입문](CLIP_EDITING.md) · [분할](RAZOR_TOOL.md) · [정밀 트림](PRECISION_TRIMMING.md) · [리플](RIPPLE_EDITING.md) · [롤링](ROLLING_EDITING.md) · [슬립과 슬라이드](SLIP_SLIDE_EDITING.md) · [빈 공간](GAP_MANAGEMENT.md)

08에서 Ctrl+Z, Ctrl+Shift+Z와 Ctrl+Y는 프로젝트 전체 명령 순서를 따른다. 타임라인을 탐색하거나 다른 시퀀스를 보기만 하면 기록은 그대로다. [동작과 설정](UNDO_REDO.md)

## 10 · 시퀀스 출력

실제 마지막 경계, 작업 영역, 인·아웃, 선택 클립을 포함한 시간 범위 또는 직접 지정한 경계를 [렌더링 계획](RENDER_PLAN.md)에 전달한다. 출력은 한 프레임부터 가능하다.

## 12 · 키프레임 애니메이션

Ctrl+U와 클립의 다이아몬드로 [키프레임 타임라인](KEYFRAME_SYSTEM.md)을 연다. [그래프](GRAPH_EDITOR.md)와 시간축을 공유한다.
