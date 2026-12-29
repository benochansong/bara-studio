# 저장 위치

- 설치 폴더의 resources/app.asar에는 패키지 메타데이터와 Main·preload·renderer·워커가 들어간다. app.asar.unpacked에는 네이티브 모듈이 있다.
- process.resourcesPath 기준 ffmpeg/win32-x64, help, licenses, samples/BaraScene, python/speech와 icon.ico를 사용한다.
- app.getPath('userData') 하위에 설정, 연결 지문, 최근 프로젝트, 캐시, Recovery, Recognition, Narration 등이 남는다. 기존 설정과 프로젝트 v1은 그대로 읽는다. 해상도 선택값이 없으면 1920이다.
- 프로젝트와 미디어는 사용자 폴더에 보관한다. 최초 기본값은 문서의 BARA STUDIO다. 작업을 옮길 때 프로젝트와 Media·Exports·관련 원본을 함께 보존한다.
