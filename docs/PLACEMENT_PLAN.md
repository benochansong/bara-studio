# Placement Plan

timeline/placement.ts의 createPlacementPlan(project, request)는 UI 없는 읽기 전용 계산이다. request는 mode 및 move 또는 media 배열을 가진다. 각 Placement에는 프로젝트와 자산 ID 배열, 시작 프레임, 비디오 및 오디오 대상, 스트림 모드, 이미지 초, 선택적 Source 범위를 넣는다. 여러 필드에 임의 파일 경로를 받지 않는다. 결과의 placements, start, end, targets, extra, affected, warning, error를 검토한다.

예를 들어 사진과 내레이션을 0프레임에, 영상을 60에, 다음 사진과 효과음을 210에 두는 다섯 입력을 하나의 media 배열로 전달한다. tests/unit/placement.test.ts에 실행 예가 있다. applyCommand(project, { type: 'placement', plan })이 applyPlacementPlan을 다시 실행하고 스키마를 검사한다. 파괴적 덮어쓰기 또는 트랙 추가는 confirmed가 필요하다. 편집 전후 불변 프로젝트와 명령을 반환한다. 자동 생성 모델과 외부 서비스 호출은 없다.
