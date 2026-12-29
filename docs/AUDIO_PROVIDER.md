# AudioProvider 연결 구조

공급원 계약은 `src/shared/library/ipc.ts`, 로컬 구현은 `src/main/library/service.ts`에 있습니다. 단일 서비스가 Local, Folder, Project, Generated 네 종류를 처리합니다. 파일 형식별로 별도 재생기나 타임라인을 만들지 않습니다.

| 호출 | 경계 |
| --- | --- |
| getCapabilities | 활성 공급원 목록 |
| checkAvailability | 허가된 항목과 실제 파일 확인 |
| searchAudio | 로컬 항목 인덱스 텍스트 일치. 화면의 복합 검색은 별도 SearchIndex 사용 |
| getAudioMetadata | 항목 ID 조회 또는 열려 있는 프로젝트 미디어에서 읽기 |
| getPreview | 시작 시각과 길이로 실제 스테레오 PCM 디코딩 |
| getLicenseInformation | 기록된 권한과 증빙 참조 |
| importAuthorizedAudio | 허가된 파일만 기존 MediaSession에 연결하거나 선택적으로 복사 |
| cancel, getProgress | 취소 신호와 진행 상태 |

Renderer는 preload의 `studio.library`와 `onLibrary`를 사용합니다. Main의 신뢰된 창에서 요청 형태와 항목 ID를 검사합니다. 파일 추가·재연결·증빙과 내보내기 경로는 운영체제 대화상자를 사용합니다. 프로젝트 변경 시 오래된 비동기 응답이 새 시퀀스에 적용되지 않게 검사합니다.

미리듣기는 48 kHz PCM을 처음 1초, 뒤에는 최대 6초 단위로 읽고 Web Audio에서 예약합니다. 짧은 구간은 메모리 캐시를 사용합니다. 배치 검토는 본편의 시퀀스 재생기와 믹서를 사용합니다.

향후 원격 서비스 연결에는 공식 API, 인증 및 미리듣기와 프로젝트 반입 범위의 독립적인 확인이 필요합니다. 연결하면 공급원별 ID와 버전, 원출처 및 권한 필드를 보존해야 합니다. 현재 인터넷 검색, 다운로드, 결제와 로그인을 수행하는 공급원은 없습니다.
