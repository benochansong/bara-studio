# PRODUCTION ARCHITECTURE · 47

#40의 production v1 안에 선택형 creator를 추가했다. 기존 20단계의 parents, assess, snapshot, outputKey, checkpoints와 #10의 RenderPlan 및 Queue를 그대로 사용한다. 원클릭 대기열은 여러 요청을 직렬로 전달하며 인코더 스케줄러를 다시 구현하지 않는다.

- renderer/src/oneclick/session.ts는 폼, 채널, 검토, 재시작을 관리한다. runner.ts는 공개된 preload API로만 로컬 음성과 출력 작업을 요청한다.
- shared/oneclick/assemble.ts는 #34의 문장과 #36의 보드, #37의 시각 문안, 음성을 준비한다. tracks.ts는 실제 클립과 자막을 생성하고 layers.ts는 #43·44의 편집 가능 그래픽을 만든다.
- rank.ts는 #45의 순위 계산과 대본 및 편집 시퀀스 생성을 호출한다. post.ts는 #46을 적용하고 기존 편집 프로젝트에는 변경 제안만 보존한다.
- Main의 Creator는 신뢰된 이벤트와 zod action을 확인한다. 파일은 현재 프로젝트 폴더나 네이티브 선택 폴더에만 새 하위 폴더를 만든다. 인코더 대상 경로는 Main에서 구성한다. Renderer는 경로 인수를 지정할 수 없다.
- 권한은 기존 MediaSession이 관리한다. 기존 원본을 바꾸지 않는다. 저장은 atomic, encode, decode와 rebase를 이용한다. 공개 API 키나 인증 필드를 요청 스키마에 두지 않는다.
