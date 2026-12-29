# 시뮬레이션 캐시

rigid와 transform은 대상별 로컬 position, 선택 rotation·scale 샘플을 오름차순으로 기록한다. 첫 프레임은 0이며 complete는 true다. sourceRevision 일치가 필요하다. 체크섬은 파싱한 samples를 JSON.stringify한 UTF-8의 SHA-256이다. 각 항목은 frame, position, rotation, scale 순서로 작성하고 없는 속성은 생략한다.

장면 프레임에 캐시 FPS / 장면 FPS를 곱한다. 이진 탐색과 벡터 선형 보간, 쿼터니언 구면 보간을 사용한다. 경계 밖에서는 끝값을 쓴다. 속도, 역방향, 정지를 장면 시간에 적용한다. 손상은 가져오기 오류로 표시한다. ENGINE 강체를 다시 계산하지 않는다. 천체와 낙하 예제는 교육용이며 실제 공학 검증에 사용할 수 없다.
