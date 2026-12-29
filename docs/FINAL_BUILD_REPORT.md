# BARA STUDIO · 60단계 빌드 및 재현 보고

## 빌드 식별

- 표시 버전 0.10.0-alpha.0 · Windows x64 · Electron 45.8.2 · 빌드 20261229014716 · 2026-12-29T01:47:16.034Z
- 소스 SHA-256 `c17821a1db091de86ec64bae59bf775c437494f70d4882be9a8a6af0f1675282`
- 설치 리소스 app.asar SHA-256 `843ce2af6cc19fbf9b6642db02a0aaab920594c6f8ca9e7a11a30837af23b13f`
- 버전 기준은 package.json이다. package-lock.json과 앱, 설치기, 정보 창, 시작 화면을 대조한다. 파일의 숫자 버전은 0.10.0.0이다. 프로젝트의 schemaVersion은 독립적인 1이다.
- HEAD가 없는 로컬 main 작업 폴더다. 커밋·태그·원격 게시를 만들지 않았다. scripts/qa/revision.mjs가 소스, 테스트, 스크립트, 패키지 및 잠금 파일, 번들 설명서와 예제의 선택된 파일 이름과 바이트를 정렬해 계산한다. 동기화 폴더에서 열거 결과가 바뀌는 것을 막기 위해 각 항목의 실제 파일 종류를 lstat으로 확인하고 링크는 거부한다. FFmpeg 바이너리와 ZIP 등 배포물은 별도 해시를 사용한다.
- Windows 실행 파일만 복사하면 열리지 않는다. win-unpacked 폴더 전체가 필요하다. win-unpacked 실측은 파일 합계 626,180,997바이트다. ZIP은 Windows 사용자 프로필에 설정을 저장한다.

## 파일

아래 경로는 저장소 루트를 기준으로 한다. 버전별 로컬 폴더에는 아래 설치기와 ZIP, Documents, Release-Notes, Licenses, Manifest, Checksums가 있다. 내부용 절대 경로는 release/Internal-Reports/ARTIFACTS.json에 분리한다.

|상대 경로|바이트|서명|SHA-256|
|---|---:|---|---|
|`release/win-unpacked/BARA STUDIO.exe`|250922496|Unsigned|`3fc70525aa24ffe91323b6e787158f0aabf7737b2fde45715824c05a96c02a29`|
|`release/BARA-STUDIO-0.10.0-alpha.0/Installer/BARA-STUDIO-Setup-0.10.0-alpha.0-x64.exe`|271468874|Unsigned|`32276be7f734ab4cf33614faca23eb10435fd50a0f0c23dab6a3c486abb54be6`|
|`release/BARA-STUDIO-0.10.0-alpha.0/ZIP Package/BARA-STUDIO-0.10.0-alpha.0-win-x64.zip`|279184887|N/A|`0869c9e0d5e94a3100feeb797a8d62a39ad6867700c920031385d16383c54cc9`|

인증서를 구성하지 않았다. 원격 업데이트와 외부 게시 기능은 꺼져 있다. 로컬 체크섬은 파일 내용의 일치를 검사하며 배포자 신원은 인증하지 않는다.

## 재현 환경과 순서

1. 이 PC의 Node 24.24.0과 npm을 사용했다. 개발 환경에서는 npm ci 후 npm run dev를 사용한다. Windows x64 Electron, 프로젝트에 지정한 FFmpeg 및 FFprobe, NSIS 3과 7-Zip이 필요하다. 외부 계정은 사용하지 않는다. 시험 데이터와 프로그램 의존성은 [59단계 재현 문서](qa/REPRODUCTION.md)를 확인한다.
2. 여섯 기본 예제와 커버는 resources/examples와 src/renderer/src/desktop/covers에 있다. 예제 제작 과정은 tests/samples60.test.ts다. 개발용 그래픽·기어·신호 원본이 필요하다. 변경했다면 내용과 권리, 출력 화상을 검토한 다음 build/examples.json의 승인 파일 해시를 갱신한다. 사용자 파일을 이 위치로 복사하지 않는다.
3. 홈 UI 캡처는 home60.spec.ts로 만든다. 설명서 원본이 바뀌면 scripts/windows/manual.py를 ReportLab, pypdf, 맑은 고딕이 설치된 Windows에서 실행한다. 두 PDF의 텍스트, 목차와 페이지 링크를 다시 확인한다.
4. npm run release:prepare로 버전 동기화와 번들 원본을 확인한다. npm run release:build가 package:win, verify:package, dist:win, dist:zip, verify:installer를 순서대로 실행한다. 이전 앱 폴더는 도구 캐시로 보존한다. 새 빌드의 날짜와 ASAR가 바뀌면 다시 시험한다.
5. 시험 전용 HKCU 키가 비었을 때만 node scripts/windows/lifecycle.mjs fresh를 사용한다. release/reports/LIFECYCLE.json의 installed 경로를 BARA58_EXE에 넣어 npm run test:packaged를 실행한다. BARA60_ISOLATED=1로 Playwright production60.spec.ts를 실행한다. 실제 앱에서 편집·저장하고 대기열을 통해 출력한다.
6. lifecycle.mjs repair 후 BARA58_ISOLATED=1로 installed58.spec.ts를 실행한다. remove, reinstall을 차례로 실행하고 BARA60_ISOLATED=1로 reinstalled60.spec.ts를 실행한 뒤 remove로 종료한다. 각 시험은 단일 작업자와 분리된 프로필을 사용한다. 재설치 전에는 이전 설치 프로그램과 같은 해시인지 확인한다.
7. npm run release:check와 npm run qa:all을 실행한다. 단위 시험 전체와 지정한 실제 화면, 통합, 출력, 복구 시험의 세부 명령은 qa-results/reports/QA_SUMMARY.json에 있다. 모든 선택형 Playwright 시나리오를 한꺼번에 실행한 기록과 구별한다. 동일 그룹 재실행 시 로그와 원래 실패 사유를 보존한 뒤 npm run qa:report로 다시 집계한다.
8. npm run release:local은 같은 소스와 설치본에서 통과한 증거를 확인하고 새 버전별 폴더에 복사한 파일과 체크섬을 대조한다. npm run release:verify로 독립 검사하고 npm run release:report로 내부 목록을 갱신한다. 버전 폴더가 이미 있으면 기존 파일을 덮어쓰지 않는다. 재검증 시에는 release:verify를 사용한다.

소스 변경으로 무효가 된 이전 결과와 내부 경로가 포함된 테스트 로그는 외부 패키지에서 제외한다. 새 버전의 정식 승인을 위해서는 [출시 조건](RELEASE_READINESS.md)에 남은 검사를 통과하고 해당 버전으로 다시 빌드해야 한다.
