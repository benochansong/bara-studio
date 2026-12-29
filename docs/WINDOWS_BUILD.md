# Windows x64 로컬 빌드

Windows 11 x64, Node 24.24.0 및 npm, package-lock, Electron 45.8.2 조합을 사용했다. 개발용 NSIS 3 makensis.exe 절대 경로를 BARA_MAKENSIS에 지정한다. 이 PC에서는 기존 electron-builder NSIS 3.0.4.1 캐시도 탐색한다. [검증된 도구](FFMPEG_DISTRIBUTION.md)를 준비한다. 깨끗한 별도 작업 사본에서 scripts/windows/build.ps1을 실행하면 npm ci부터 설치본 검사까지 수행한다. 현재 작업 중인 의존성을 바꾸고 싶지 않다면 아래 개별 명령을 사용한다.

1. npm run typecheck, npm run lint, npm run i18n:check, npm test -- --maxWorkers=3 --testTimeout=180000
2. npm run package:win 다음 npm run verify:package
3. npm run dist:win 다음 npm run dist:zip
4. npm run verify:installer
5. 로컬 시험 자산이 있는 QA PC에서 npm run test:packaged, npm run release:check

마지막 검사는 로컬 파일과 영상만 확인한다. 출시 승인을 뜻하지 않는다. 외부 게시 단계는 없다. [패키징](PACKAGING.md)과 [시험 기록](PACKAGING_TEST_REPORT.md)을 참고한다.
