# Windows 한글 입력

compositionstart와 compositionupdate에서 조합 상태를 추적하고 compositionend 또는 포커스 이탈 때 해제한다. 캡처 단계에서 isComposing, 키 코드 229, 조합 중 키 이벤트의 단축키 전달을 막고 IME의 기본 동작은 유지한다. 조합 중 표시 언어 변경은 종료 시점까지 보류한다. 대화상자와 자막의 편집값은 UI 언어로 다시 초기화하지 않는다.

한글이 끊기면 입력창을 다시 선택하고 Windows 한국어 입력 모드와 설치 글꼴을 확인한다. Enter는 조합을 확정한 후 사용한다. 프로젝트 이름과 자막의 합성 이벤트, 편집기 Undo·Redo를 자동화했다. 하드웨어 IME, 클립보드와 전체 입력창별 수동 시험은 별도이다. 인터페이스는 Pretendard, Noto Sans KR, 맑은 고딕과 Segoe UI 등 설치된 글꼴을 사용한다. 영상의 자막·제목에는 별도 글꼴을 지정한다.
