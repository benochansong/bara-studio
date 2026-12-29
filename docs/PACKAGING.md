# 패키징 구조

Electron 런타임 복사, resedit 기반 Windows 리소스 변경, @electron/asar, 로컬 NSIS와 7zip-bin을 조합했다. 앱 ID는 com.bara.studio다. 사용자 폴더 보호를 위해 설치와 삭제 목록을 별도로 생성한다. 자동 게시나 추가 모델 다운로드는 없다.

scripts/windows/package.mjs는 Electron 실행물, out, 운영 의존성과 고지를 선별한다. React·Three·PDF 모듈은 렌더러 청크로 번들되고 Main에서 필요한 패키지는 ASAR에 들어간다. out 이외의 개발 코드, 워커 주석의 빌드 경로, 테스트 원본, 지도 파일과 인증서는 제외한다. ISO 언어 팩은 en-US와 ko를 보존한다. 생성물은 release, 중간 빌드와 이전 빌드는 .tools/win58 아래에 둔다.

[자동화 명령](WINDOWS_BUILD.md) · [리소스](RESOURCE_PATHS.md) · [네이티브 의존성](NATIVE_DEPENDENCIES.md) · [무결성](CODE_SIGNING.md).
