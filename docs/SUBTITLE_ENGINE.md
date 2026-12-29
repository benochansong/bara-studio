# 자막 엔진과 프로젝트 호환성

시퀀스의 선택 필드 `captions`에 버전 1 Book을 둔다. 구형 프로젝트는 첫 편집 전까지 기본 S1만 메모리에 보인다. 기존 V4 타이틀은 바꾸지 않는다. 64개 이하의 트랙에 고유한 ID와 언어·표시·출력·잠금·안전 영역을 둔다. 트랙별 최대 50,000행이며 프로젝트와 기록의 공통 용량 제한이 먼저 적용될 수 있다. 화자, 강조 사전, 영상 출력 방식, 이중 언어 배치는 시퀀스에서 공유한다.

| 위치 | 역할 |
|---|---|
| src/shared/subtitles/model.ts | Zod 모델, 트랙 기본값, 시작 프레임 이진 탐색과 누적 종료 프레임 인덱스 |
| timing.ts, edit.ts | 원본 시각, 분할, 병합, 잠금, 이동과 연결 동기화 |
| segment.ts, plan.ts | 글자 폭 측정과 생성 계획 작성, 검증, 미리보기, 적용 |
| styles.ts, renderer.ts | 프리셋과 화자 및 개별 스타일 해석, 활성 구간을 런타임 타이틀로 변환 |
| keywords.ts, search.ts, quality.ts | 사전 매칭, 변경 후보, 검사와 읽기 속도 |
| formats.ts, speech.ts, wave.ts | 파일 변환, 제공자 계약, 파형 요청과 무음 |
| src/renderer/src/subtitles | 작업 화면, 선택, 작업자, 시간축, 목록, 생성, 디자인과 검사 |
| src/main/services/subtitles.ts | 파일 대화상자 및 제한된 로컬 FFmpeg 호출 |
| src/main/render/captions.ts | 외부 파일과 선택 자막 스트림 준비 |

Cue에 시작·끝 프레임, 본문, UTF-16 범위별 스타일, 화자, 원본과 연결 참조, 검토 상태, 단어별 절대 초를 둔다. 편집은 불변 객체로 검증 후 기존 프로젝트 히스토리에 넣는다. 같은 트랙의 신규 충돌은 적용 전에 차단한다. 트랙의 겹침 허용과 잠금이 우선한다. 저장 시 자막이 있으면 JSON을 압축 표기한다. 읽을 때 잘못된 자막 묶음을 rejectedCaptions로 격리한다. 이 경우 원본 프로젝트를 보존하고 다른 이름으로 저장해 복구를 진행한다.

미리보기와 내보내기 모두 CaptionIndex에서 활성 행만 얻고 TitleRenderer와 글자 배치를 공유한다. 트랙 배열별 인덱스는 WeakMap으로 관리하며 렌더러당 최근 128개 타이틀만 둔다. 카메라와 전환 합성 뒤에 자막을 그린다. 스크러빙 때 상태를 누적하지 않는다. 프로그램 화면은 표시·단독·활성 플래그를 따르고 출력은 트랙의 출력 선택을 따르므로 두 구성이 다르면 결과도 달라진다.

자동 생성은 현재 프로젝트 ID, 시퀀스 ID, revision과 대상 트랙을 캡처한다. createSubtitlePlan과 serializeSubtitlePlan으로 생성하고 validateSubtitlePlan과 previewSubtitlePlan에서 원본에 쓰지 않고 합친 결과를 확인한다. 적용 함수도 같은 검증을 거친다. 취소 시 폐기하며 regenerateSubtitlePlan은 기존 생성 행으로 계획을 다시 만든다. 대본의 분할 설정 자체를 바꿀 때는 원문으로 새 계획을 생성한다. 자료 형식은 [파일](SUBTITLE_FORMATS.md), 작업 절차는 [편집기](SUBTITLE_EDITOR.md)를 참고한다.
