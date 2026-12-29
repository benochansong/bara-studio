# 타임라인 명령

timeline/commands.ts의 applyCommand(project, command)는 이전 프로젝트와 입력을 보존하고 변경 후보를 만든다. 잠금, 미디어 종류, 소스 구간, 동일 트랙 충돌과 참조를 확인한 후 프로젝트 스키마를 검사한다. timeline/actions.ts에서 성공한 변경만 한 번에 적용하고 revision과 dirty를 갱신한다. UI 전환과 선택은 별도다. 08부터 [프로젝트 편집 기록](HISTORY_SYSTEM.md)에 검증된 결과를 등록한다.

매체 등록은 MediaDragPayload의 projectId와 assetIds, 목표 트랙 ID, 시작 프레임, 포함할 종류와 선택 시간을 받는다. 클립 길이는 초를 시퀀스 FPS로 환산해 가장 가까운 정수로 정하고 최소 1프레임으로 한다. 활성 범위는 [startFrame, startFrame + durationFrames)다. 미디어 파일을 변경하지 않는다.

두 트랙에서 동시에 실행해야 하는 작업은 전체 검증을 마친 후 반영한다. 삭제한 트랙과 연결된 반대쪽 클립은 연결 ID를 제거한다. 반대쪽이 잠겼으면 삭제를 거부한다. 시퀀스 복제는 그룹별로 ID를 다시 매핑한다.

placement 명령은 [배치 계획](PLACEMENT_PLAN.md) 하나로 등록, 이동, 복제, 삽입 및 덮어쓰기를 실행한다. link 명령은 그룹을 부여하거나 해제한다. 원자적 변경 전후 상태는 applyCommand의 반환값으로 얻는다. 기록은 열려 있는 세션에서만 유지한다.

07의 edit 명령은 분할, 경계 조절, 삭제, 빈 공간 정리, 구간 편집, 속도와 정지를 포함한다. Edit 입력과 시퀀스 ID를 전달하며 변경이 없는 경우 이전 프로젝트를 반환한다. [명령과 검토](EDIT_TRANSACTIONS.md)
