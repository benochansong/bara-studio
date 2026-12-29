# BARA 애플리케이션 통합 계층

56단계의 기본 경계는 로컬 파일이다. 앱이 없거나 등록을 끊어도 STUDIO 시작, 저장, 미디어 보존본 편집과 렌더링을 계속할 수 있다. 별도 프로그램을 설치하거나 계정을 등록하지 않는다.

## 코드 지도

- src/main/exchange/app.ts의 ApplicationAdapter는 설치본 검사와 파일 열기를 분리한다. CanvasAdapter만 구현했다. 실행 경로와 설치본 식별값은 사용자 프로필에 기록하며 프로젝트로 배포하지 않는다.
- src/shared/exchange/model.ts는 버전, 에셋 연결, 교환 선언과 IPC 요청 스키마를 정의한다. 프로젝트 v1에 선택 필드 canvasLinks를 추가했다. 이전 문서는 빈 연결로 읽는다. 이전 빌드에서 새 문서를 다시 저장할 경우 확장 메타데이터 보존을 보장하지 않는다. 
- src/main/exchange/service.ts의 Exchange는 창별로 요청을 직렬화하고 기존 미디어 세션 세대를 검사한다. Main이 파일 대화상자, 이미지 읽기와 쓰기, 파일 감시, 외부 프로세스 시작을 담당한다. Preload는 exchange와 onExchange만 추가했다. Renderer가 임의 경로나 셸 명령을 보내 실행할 수 없다.
- safe, native, decode가 형식과 무결성을 확인한다. watch는 소스 변경을 알리고 package는 재사용 가능한 사본을 만든다. 기존 미디어 권한과 렌더 검사도 통과해야 한다.
- src/renderer/src/exchange는 설정, 가져오기, 비교, 재연결과 사용자 선택을 처리한다. src/shared/exchange/timeline.ts가 편집 계획을 새 Project 값으로 구성하고 기존 이력, 자동 저장, 저널과 연결한다. profiles.ts는 사용자가 지정한 브랜드와 캐릭터에만 적용한다.

새 프로그램에는 별도 어댑터, 독립된 사용자 동의, 입력 검증기와 호환성 시험을 추가한다. 공통 포맷과 PNG 교환만 재사용하고 직접 통신은 양쪽 지원을 확인한 뒤 열어야 한다. BARA ENGINE 구현은 포함하지 않는다.

[설치와 이용](BARA_CANVAS_INTEGRATION.md) · [공통 규격](BARA_ASSET_MANIFEST.md) · [현행 호환성](CANVAS_COMPATIBILITY.md) · [검증](CANVAS_INTEGRATION_TEST_REPORT.md)
