# BARA ENGINE과 STUDIO

Windows 설정의 BARA Applications에서 ENGINE 자동 탐색이나 수동 exe 선택을 실행한다. CANVAS와 공유하는 Main 어댑터가 제품, 버전, 엔트리, 번들 지문을 확인한다. 사용자가 수락한 실행 파일만 시작한다. 지문 확인은 신뢰할 수 있는 배포자의 서명을 보장하지 않는다. ENGINE에서 파일을 열고 별도 사본을 저장한다. STUDIO에서 프로젝트를 먼저 저장하고 Ctrl+Alt+3으로 가져온다.

- [확인한 버전과 배포](ENGINE_COMPATIBILITY.md) · [입력 범위](SCENE_IMPORT.md) · [원본과 버전](SCENE_LINKING.md)
- [작업 공간](3D_STUDIO.md) · [촬영](CINEMATIC_CAMERA.md) · [렌더](3D_RENDERING.md)
- [교환 규격](BARA_SCENE_EXCHANGE.md) · [ENGINE 제안](BARA_ENGINE_REQUIRED_CHANGES.md) · [실측 보고서](ENGINE_INTEGRATION_TEST_REPORT.md)

IPC는 격리된 preload로 한정한다. 요청은 Main에서 스키마와 미디어 세션을 확인한다. 경로는 선택 대화상자, 이미 승인된 핸들 또는 프로젝트 내부 경로로 결정한다. 로딩은 정적 데이터만 사용한다. 프로젝트 스크립트 실행, 서버 연결, 원격 파일 요청, 앱 자동 설치는 제공하지 않는다.
