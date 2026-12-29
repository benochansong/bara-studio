# 프로덕션 빌드

npm run dev는 개발 서버, npm run build는 전체 정적 출력이다. build:electron은 Main과 Preload를, build:renderer는 UI를 빌드한다. 개발 URL은 패키지에서 허용하지 않는다. file URL, renderer CSP, 격리한 preload, sandbox, 권한·탐색 제한을 유지한다.

앱은 패키지에서 프로필별 단일 인스턴스다. 실행 인자에서 로컬 .barastudio 하나만 후보로 받고 같은 파일이면 창을 복원한다. 다른 파일은 기존 저장 확인과 스키마 검사를 통과해야 한다. 한 프로필에 한 편집 창이며 여러 창 동시 편집은 제공하지 않는다.

--safe-mode, --disable-hardware-acceleration, --disable-extensions, --diagnostics, --recovery와 --help-studio를 처리한다. 임의 작업 인자를 명령에 전달하지 않는다. 안전 모드는 Electron 하드웨어 가속을 중지한다. 별도 FFmpeg 인코더는 출력 설정에서 CPU를 선택한다.
