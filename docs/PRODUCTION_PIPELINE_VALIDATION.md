# 제작 흐름 검증

[제작 목록](../test-output/Phase50/index.html) · [클립 집계](../reports/production-results.json) · [검사 목록](../reports/output-manifest.json)

모든 경로의 기준은 test-output/Phase50이다. 영상 시험에는 제품 Main의 prepare, Render Queue, FFmpeg와 실제 로컬 파일을 사용했다. 47번 장편 세 편은 내보낸 버전과 편집본의 revision을 대조하고 차단 조건과 원본 크기를 확인한 뒤 복제본을 다시 렌더했다. 생성 모델을 다시 호출하거나 자료를 재조사하지 않았다. 원본 프로젝트의 저장 바이트가 같은지 대조했다.

|사례|입력 및 검증 범위|제한|
|---|---|---|
|Smoke-YtLsFW/Offline|전자 앱에서 새 프로젝트, 기존 로컬 미디어, 한글 TXT, CSV, 48 kHz 신호, Generate Video, 12장면, 카메라 12개, 전환 7개, 차트 1개, 한영 각 12큐, 저장·재시작 및 출력 비교|번역은 준비한 영문 자막이다. 합성음은 동기 시험용이다. 실제 발화는 장편에서 검사했다.|
|BARA_CAREER_TOP10_QA|15분, 10개 순위, 한국어 음성·자막 133쌍, 정보 그래픽 133개 중 차트 55개, 각 장은 저장된 시각을 기준으로 구성|가상 직업 자료. 예시 시작 시각과 다르며 정지 이미지 간 별도 전환 객체가 없다. 그래픽 등장 동작과 구분한다.|
|TechData|20분, 서로 다른 그림 150개와 음성 150개, 전환 149개. 51·83·127번째 장면에 편집 가능한 선 그래프 추가. Sensors.json에는 로봇 힘·응답·온도의 가상 측정값이 있다.|신규 그래프는 수정본 검토가 필요하다. BARA_TECH_DOCUMENTARY_QA는 비교용 원본 구성 재출력이다.|
|BARA_BALANCED_GROWTH_QA|균형잡힌 성장 9분 22초. 79개 내레이션과 이동, 전환 58개, 그래픽 8개|기존 유화풍 그림 2장을 반복했다. 79장의 신규 생성이나 인물 일관성을 입증하지 않는다.|

장편 각 폴더의 03_Script, 04_Subtitles, 07_References, YouTube_*.txt는 원본 제작본에서 가져왔다. 가상 수치는 공개 통계로 인용하지 않는다. 내용·출처·라이선스 확인과 실제 청취 후 게시 여부를 결정해야 한다. 업로드하지 않았다.

## 재현

저장소의 기존 OneClick47, Graphics43 및 Mixer 예제와 연결된 원본이 필요하다. npm run test:smoke는 격리된 Smoke-…를 만든다. npm run test:production은 A/B/C, 추가 차트판, 파생본과 커버를 순차 확인하며 기존 출력은 보존한다. npm run test:export는 디코딩과 참조 검사를 수행한다. 이어서 node scripts/sync50.mjs와 node scripts/gallery50.mjs를 실행한다. 재렌더가 필요하면 기존 QA 폴더를 보존한 별도 작업 사본에서 실행한다.
