# 개발 PC에서 미디어 엔진 설치하기

이 작업 폴더에는 검증한 프로그램이 이미 있다. 새 Windows x64 환경이라면 프로젝트 루트에서 PowerShell로 scripts/install-engine.ps1을 실행한다. 설치 스크립트는 고정 SHA-256과 일치하는 압축 파일에서 실행 파일과 LICENSE만 꺼낸다. 릴리스가 바뀌면 자동으로 실행하지 않는다. [배포 이력](FFMPEG_LICENSE.md)을 확인하고 다시 검토한다.

개발 시 resources/ffmpeg/win32-x64, 패키징 시 process.resourcesPath 아래 ffmpeg/win32-x64를 먼저 찾는다. 사용자 지정 도구와 Program Files/ffmpeg/bin도 확인한다. 사용자 지정 경로는 환경설정 → 미디어 엔진에서 파일별로 선택한다. Windows x64 실행 파일 형식과 이름, 경로를 검사한 후 명시적으로 허용한 해시만 다시 사용한다. 실제 실행 전 신뢰할 출처인지 확인한다. 버전과 인코더 이름이 보이더라도 호환성은 출력 시험으로 판단한다. 그 외 시스템 경로에서는 동봉본과 같은 해시만 허용한다. 시스템 PATH 변경은 없다.

개발 환경은 electron-vite build 후에도 프로젝트 루트에 도구를 유지한다. 패키징 때에는 승인한 플랫폼의 파일만 ASAR 외부 extraResources로 복사한다. 다른 OS나 ARM 실행 파일, 긴 경로 정책, 설치 프로그램은 검증하지 않았다. 바이너리가 없으면 편집기는 기존 Chromium 경로를 사용하며 미디어 처리가 제한된다.
