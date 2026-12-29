# 편집 계획과 호환성

기존 프로젝트 버전 1의 시퀀스에 rhythm 필드를 선택적으로 추가했다. 기존 파일은 변환하지 않고 그대로 읽는다. profiles와 checkpoint는 version 1이다. 구버전에서 다시 저장하면 인식하지 못한 검토 정보가 제거될 수 있으므로 사본을 유지한다. 적용 결과는 일반 클립, 트랙, 마커, transition, remap, camera로 보존된다.

src/shared/rhythm/model.ts의 Zod 스키마가 프레임 정수, 점수 범위, 전환 번호, 구간, 프로필 수를 제한한다. EditingContext는 분석 중 생성하며 이미지나 PCM은 프로젝트에 포함하지 않는다. EditingPlan은 시퀀스와 원본 revision, 설정, 마커, 결정 및 경고를 가진다. EditingDecision의 target과 other는 대상 ID이며 at/to 단위는 프레임이다. 전환의 to는 at에 길이를 더한 값으로 실제 시작과 종료는 중심 정렬과 핸들에 따라 결정된다. delta는 전체 시퀀스 길이 변화다. 적용 후 final 및 applied로 결과를 식별한다.

검토 원본은 별도 저장한 프로젝트나 실행 취소 이력에 남는다. 체크포인트 한 개가 전체 프로젝트 백업을 대신하지 않는다.
