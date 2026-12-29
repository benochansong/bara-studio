# 42 · 카메라 프리셋과 스타일

표의 순번은 1부터 시작하고 저장된 route는 0부터 시작한다. 기존 13단계의 프리셋 식별자는 그대로다. 레거시 프리셋과 겹치는 동작을 새 라이브러리 안에 중복 등록하지 않았다. 50개 경로의 서로 다른 시간별 변환을 단위 테스트로 확인했다. 프리셋 카드는 경로 개요이고 정확한 움직임은 재생으로 확인한다.

| 번호 | 분류 | 이름 | 한국어 | 이징 |
|---:|---|---|---|---|
| 1 | 기본 | Static | 고정 | Linear |
| 2 | 기본 | Slow Zoom In | 느린 확대 | Linear |
| 3 | 기본 | Slow Zoom Out | 느린 축소 | Sine |
| 4 | 기본 | Smooth Push In | 부드러운 전진 | Smootherstep |
| 5 | 기본 | Smooth Pull Out | 부드러운 후퇴 | Smoothstep |
| 6 | 기본 | Pan Left | 왼쪽 팬 | Sine |
| 7 | 기본 | Pan Right | 오른쪽 팬 | Linear |
| 8 | 기본 | Tilt Up | 위로 틸트 | Smoothstep |
| 9 | 기본 | Tilt Down | 아래로 틸트 | Ease In Out |
| 10 | 기본 | Diagonal Move | 대각선 이동 | Sine |
| 11 | 시네마틱 | Cinematic Push In | 시네마틱 전진 | Cubic |
| 12 | 시네마틱 | Cinematic Pull Back | 시네마틱 후퇴 | Quintic |
| 13 | 시네마틱 | Emotional Close Up | 감성 클로즈업 | Bezier |
| 14 | 시네마틱 | Dramatic Reveal | 극적 공개 | Ease Out |
| 15 | 시네마틱 | Slow Discovery | 느린 탐색 | Sine |
| 16 | 시네마틱 | Wide Establishing | 넓은 전경 | Ease Out |
| 17 | 시네마틱 | Detail Focus | 세부 초점 | Cubic |
| 18 | 시네마틱 | Hero Focus | 주인공 강조 | Spring |
| 19 | 시네마틱 | Suspense Zoom | 긴장 확대 | Ease In |
| 20 | 시네마틱 | Final Scene Pull Out | 마지막 장면 후퇴 | Sine |
| 21 | 다큐멘터리 | Documentary Pan | 다큐멘터리 팬 | Smoothstep |
| 22 | 다큐멘터리 | Historical Photo Motion | 역사 사진 이동 | Sine |
| 23 | 다큐멘터리 | Archival Image Zoom | 기록 사진 확대 | Ease Out |
| 24 | 다큐멘터리 | Map Exploration | 지도 탐색 | Smoothstep |
| 25 | 다큐멘터리 | Investigation Focus | 조사 초점 | Bezier |
| 26 | 다큐멘터리 | Evidence Highlight | 근거 강조 | Spring |
| 27 | 다큐멘터리 | Expert Interview | 전문가 인터뷰 | Smootherstep |
| 28 | 다큐멘터리 | Environmental Reveal | 주변 환경 공개 | Linear |
| 29 | 다큐멘터리 | Technical Detail | 기술 세부 | Ease In Out |
| 30 | 다큐멘터리 | News Report Motion | 뉴스 보도 | Linear |
| 31 | 역동적 | Fast Push In | 빠른 전진 | Ease Out |
| 32 | 역동적 | Snap Zoom | 스냅 줌 | Spring |
| 33 | 역동적 | Impact Zoom | 충격 확대 | Cubic |
| 34 | 역동적 | Whip Pan | 휘핑 팬 | Quintic |
| 35 | 역동적 | Controlled Shake | 제어된 흔들림 | Sine |
| 36 | 역동적 | Handheld Simulation | 핸드헬드 | Sine |
| 37 | 역동적 | Tracking Follow | 피사체 따라가기 | Linear |
| 38 | 역동적 | Dynamic Reframe | 역동적 재구도 | Spring |
| 39 | 역동적 | Direction Change | 방향 전환 | Sine |
| 40 | 역동적 | Speed Ramp Motion | 속도 변화 | Bezier |
| 41 | 감성 | Calm Breathing | 차분한 호흡 | Sine |
| 42 | 감성 | Hopeful Rise | 희망의 상승 | Sine |
| 43 | 감성 | Lonely Pull Back | 고독한 후퇴 | Linear |
| 44 | 감성 | Inspirational Push | 영감의 전진 | Smoothstep |
| 45 | 감성 | Reflective Drift | 사색의 이동 | Sine |
| 46 | 감성 | Warm Memory | 따뜻한 기억 | Ease Out |
| 47 | 감성 | Tension Build | 긴장 고조 | Ease In |
| 48 | 감성 | Emotional Release | 감정의 해소 | Smoothstep |
| 49 | 감성 | Quiet Ending | 고요한 마무리 | Smootherstep |
| 50 | 감성 | Dreamlike Float | 꿈처럼 부유 | Sine |

## 스타일

선호 경로, 강도, 정지 비율, 속도, 구도와 최대 확대 배율의 조합이다. 추적·시차의 별도 추천값은 사용자가 정한다.

- Cinematic Documentary · 시네마틱 다큐
- Economic Analysis · 경제 분석
- Technology Documentary · 기술 다큐
- Industrial Documentary · 산업 다큐
- Career Information · 직업 정보
- Educational Lecture · 교육 강의
- Motivational Story · 동기 부여
- Emotional Essay · 감성 에세이
- Historical Documentary · 역사 다큐
- News Analysis · 뉴스 분석
- TOP Ranking · 순위
- Science Explanation · 과학 해설
- Travel Documentary · 여행 다큐
- Product Review · 제품 리뷰
- YouTube Shorts · 유튜브 쇼츠

프리셋과 사용자 스타일은 2D·2.5D 동작이다. 촬영 시점의 공간 회전, 실제 렌즈 이동과 가려진 공간 복원은 재현하지 않는다.
