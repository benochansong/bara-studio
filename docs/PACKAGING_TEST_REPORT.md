# 58 · Windows 시험판 결과

1. **분석** 기존 electron-vite·TypeScript·React, Main의 외부 도구 검증, 별도 사용자 프로필을 확인했다. 로컬 Git main에 커밋이 없어 단계 시작 전 파일 목록과 비교했다.
2. **패키징** [ASAR·resedit·NSIS·7-Zip](PACKAGING.md)으로 구성했다. 이미 설치된 NSIS 캐시를 활용했다.
3. **Electron** 45.8.2, Node 24.24.0 빌드 환경이다.
4. **대상** Windows 11 x64, Ryzen AI 9 365로 시험했다. Windows 10과 ARM64, 다른 하드웨어의 최소 사양은 미확정이다.
5. **신규 파일** 하단 목록을 참조한다. 빌드 캐시와 리포트 출력은 별도다.
6. **수정 파일** 하단 목록에 기록했다.
7. **프로덕션** 타입·린트·양 언어 5,093개 키·빌드 성공. 64개 단위 파일 첫 실행에서 3,172개 성공, 1개 건너뜀, 단축키 1개 실패 후 수정했다. 관련 두 파일 재실행 107개 성공. [빌드 명령](WINDOWS_BUILD.md)을 참고한다.
8. **실행 폴더** [BARA STUDIO.exe](../release/win-unpacked/BARA STUDIO.exe)를 독립 실행했다.
9. **설치기** [실제 NSIS 파일](../release/installers/BARA-STUDIO-Setup-0.10.0-alpha.0-x64.exe)을 생성하고 실행했다.
10. **압축본** [ZIP](../release/packages/BARA-STUDIO-0.10.0-alpha.0-win-x64.zip)의 전체 압축 검사와 ASAR 비교가 성공했다.
11. **경로** 이 시험의 공통 루트는 저장소의 `release/` 폴더다. [산출물 경로와 해시](../release/reports/BUILD_MANIFEST.json)는 루트 기준이다.
12. **용량** EXE 250,922,496, 설치기 242,487,507, ZIP 248,581,321, 실행 폴더 595,094,907, 시험 설치 직후 사용자 표식 포함 595,181,722바이트다.
13. **아이콘** 기존 UI의 B 심볼에서 9크기 ICO와 PNG 3종을 생성했다. EXE·설치기·제거기·창과 연결에 적용했다. 실제 작업 표시줄 픽셀은 미검사다.
14. **바로가기** 시험 위치의 Desktop 및 Menu 링크 대상이 설치 EXE와 일치했다. 실제 바탕화면에는 생성하지 않았다.
15. **프로젝트 연결** 시험용 OpenWith 명령 등록 및 인자 재시작으로 한글 프로젝트를 읽었다. 실제 Windows 기본 앱과 탐색기 더블클릭은 바꾸거나 시험하지 않았다.
16. **언어** 영어 1033 신규 설치와 한국어 1042 복구 설치를 무인 실행했다. [한국어 화면](../reports/screenshots/Windows58/한국어.png)을 확인했다. 대화형 설치 전체 클릭 시험은 남았다.
17. **FFmpeg** Gyan 9.1 x64와 FFprobe를 ASAR 밖에 복사하고 두 해시·버전·인코더와 한글 경로 시험을 통과했다.
18. **GPU** [실제 15프레임](../release/reports/MEDIA_TEST.json)에서 AMF·NVENC H.264, HEVC, AV1와 CPU libx264가 성공했다. Intel QSV는 초기화 실패했다. RX 9070 XT 미측정이다.
19. **네이티브** [검사](../release/reports/PACKAGE_VALIDATION.json)에서 Canvas win32-x64-msvc 1개를 확인했고 실제 그래픽 출력에 사용했다.
20. **AI** 제공자 UI와 연결 코드는 포함한다. 외부 런타임, 계정, 키, 모델은 설치하지 않는다. 설치본에서 선택 런타임 전체 연결은 미확인이다.
21. **CANVAS** [설치본 설정](../reports/screenshots/Windows58/Connected.png)에서 수동 위치 확인 및 파일 교환 검사를 통과했다.
22. **ENGINE** 실배포본 6 RC1을 선택하고 지문 확인에 성공했다. 라이브 제어는 지원하지 않는다.
23. **첫 실행** 언어, 프로젝트 폴더 선택, 시스템·코덱 확인, 영상 기본값, 앱 연결과 건너뛰기를 제공한다. 출력 경로는 내보낼 때 고른다. 캐시·복구는 위치를 안내한다.
24. **복구** 기존 저널 구조를 유지했다. 한국어 안전 모드 재실행에 성공했다. 새 설치본의 모든 강제 종료 조합은 미검증이다.
25. **업그레이드** 같은 버전 복구 설치에 10.33초가 걸렸다. 다른 버전에서의 이전은 추가 시험이 필요하다.
26. **제거** [설치·복구·제거 기록](../release/reports/LIFECYCLE.json)에서 설치 EXE와 링크·등록 키 제거를 확인했다.
27. **보존** 시험 폴더에 따로 둔 파일과 프로필 표식, 외부 프로젝트 및 출력물이 남았다.
28. **서명** EXE 및 설치기 모두 Unsigned다. SmartScreen 평판은 미측정이다.
29. **라이선스** [목록](THIRD_PARTY_LICENSES.md)과 고지를 포함했다. 공개 재배포 승인은 미완료다.
30. **체크섬** [SHA256SUMS](../release/checksums/SHA256SUMS.txt) 기록 및 release:check 통과.
31. **설치 시험** Windows 실제 NSIS /ISOLATEDTEST, 한글·공백 경로, 격리된 등록 키로 수행했다. 디스크 공간 조회 오류를 고치고 다시 통과했다.
32. **60초 영상** [설치본 출력](../test-output/Package58-Iqf4Eg/Exports/Windows 편집.mp4) 21,807,812바이트. 1080p H.264 30fps 1,800장 전부 디코딩, AAC 48kHz 2채널 60초. 6개 동기 신호가 각각 +6.21ms에서 검출됐다. 새 프로젝트와 실제 미디어 가져오기를 시험한 후 별도 준비한 편집 프로젝트에 연결 그래픽을 추가·저장·재개했다. [프레임](../reports/screenshots/Windows58)에서 차트 위 겹침을 줄였고 일부 하단 표기와 영문 자막 간격이 좁다.
33. **성능** [측정](../release/reports/PACKAGED_TEST.json)에서 최초 창 8.657초, 준비 9.421초, 미디어 목록 확인 14.198초, 초기 작업 집합 596MiB. 재실행 1.771초, 프로젝트 포함 2.086초, 렌더 79.616초, 종료 0.388초다.
34. **제한** 프로필별 한 창만 지원한다. 관리자 설치, 라이브 업데이트와 외부 릴리스는 제공하지 않는다. 설치본은 3D manifest와 기존 편집 타이틀 예제를 포함한다. 설치형 예제 4종은 추가 작업이다.
35. **추가 검증** 깨끗한 VM, 실제 사용자 셸과 시작 메뉴, 사용자 이름·다른 드라이브, 장시간 및 다중 버전 시험이 남았다.
36. **차단 사항** [체크리스트](RELEASE_CHECKLIST.md)에 배포 신뢰성·고지·환경 문제를 기록했다.
37. **다음 단계** 로컬 알파 시험판이다. 공개 출시와 버전 승격은 보류한다.

## 신규 파일 39개

- src/main/desktop.ts
- src/shared/desktop.ts
- src/renderer/src/desktop/setup.css
- src/renderer/src/desktop/Setup.tsx
- src/renderer/src/desktop/start.ts
- docs/AUTO_UPDATE.md
- docs/CODE_SIGNING.md
- docs/FFMPEG_DISTRIBUTION.md
- docs/INSTALLATION_GUIDE_EN.md
- docs/INSTALLATION_GUIDE_KO.md
- docs/NATIVE_DEPENDENCIES.md
- docs/PACKAGING.md
- docs/PACKAGING_TEST_REPORT.md
- docs/PRODUCTION_BUILD.md
- docs/RELEASE_CHECKLIST.md
- docs/RESOURCE_PATHS.md
- docs/THIRD_PARTY_LICENSES.md
- docs/UNINSTALL_GUIDE.md
- docs/WINDOWS_BUILD.md
- docs/WINDOWS_INSTALLER.md
- tests/production58.ts
- tests/e2e/installed58.spec.ts
- tests/e2e/packaged58.spec.ts
- tests/unit/windows58.test.ts
- scripts/windows/build.ps1
- scripts/windows/check.mjs
- scripts/windows/common.mjs
- scripts/windows/distribute.mjs
- scripts/windows/icons.mjs
- scripts/windows/lifecycle.mjs
- scripts/windows/media.mjs
- scripts/windows/package.mjs
- scripts/windows/parts.mjs
- scripts/windows/verify.mjs
- build/icons/icon-1024.png
- build/icons/icon-256.png
- build/icons/icon-512.png
- build/icons/icon.ico
- build/installer/studio.nsi

## 수정 파일 18개

- src/main/index.ts
- src/preload/index.ts
- src/renderer/index.html
- src/shared/bridge.ts
- src/shared/files.ts
- src/main/recovery/service.ts
- src/renderer/src/App.tsx
- src/renderer/src/features/commands.ts
- src/renderer/src/stores/preferences.ts
- src/renderer/src/components/dialogs/ProjectForm.tsx
- docs/DEVELOPMENT_LOG.md
- docs/ROADMAP.md
- docs/USER_GUIDE_EN.md
- docs/USER_GUIDE_KO.md
- .gitignore
- README.md
- package.json
- package-lock.json
