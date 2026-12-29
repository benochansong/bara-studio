# PRODUCTION REQUEST · 47

VideoProductionRequest는 shared/oneclick/model.ts의 strictObject다. 요청마다 UUID, 결과 프로젝트 UUID, sourceId, 생성 시각, 입력 유형, 원문과 대본, 자료 ID, 목표 시간과 허용 오차, 출력 크기·FPS·품질, 내레이션·자막·음악 설정, 스타일과 자동화 선택, 승인 여부를 가진다. localOnly는 true만 허용한다. 프로젝트와 요청의 schemaVersion은 각각 1이다.

기존 .barastudio 파일에 ai.production.creator가 없으면 기존 검사를 사용한다. 새 파일은 creator.request, scenes, sourceRevision, revision, reviewed, elapsed와 skips를 기록한다. 구 버전의 strictObject는 새 필드를 거부할 수 있어 새 출력은 별도 폴더에 둔다. 기존 저장 파일의 일괄 변환은 필요 없다. 초안이나 표에 비밀번호와 인증 문자열을 넣지 않는다.

표와 문서 입력은 데이터로만 다룬다. 요청 본문은 16만 자, CSV는 100만 자 이내, 일반 제작은 1,000문장 이내로 제한한다. 전역 프로젝트 저장 한도 16MiB가 더 먼저 적용될 수 있다. 정수 시간은 장면별 계산 후 나머지 프레임을 분배한다. 23.976, 29.97, 59.94는 각각 24000/1001, 30000/1001, 60000/1001을 사용한다.
