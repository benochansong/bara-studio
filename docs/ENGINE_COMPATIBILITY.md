# ENGINE 호환성 및 배포

Windows x64 설치본 5.4.0 탐지와 로컬 6.0.0-rc.1 배포본 등록을 확인했다. 후자는 Electron 기반 편집기이며 Three 0.187, Rapier 3D와 앱 내부 IPC를 사용한다. 로컬 저장소의 docs/movie-source.bara-project.json, examples/Rock.glb, 데스크톱 열기 및 다른 이름으로 저장 동작을 기준으로 확인했다. 별도 구형 웹 개발본에는 Windows 실행 파일 검증을 적용하지 않는다.

실행 연결과 장면 해석은 독립적이다. exe가 없어도 파일을 가져올 수 있다. 유효한 파일 연결로 지원하는 기능은 [입력 범위](SCENE_IMPORT.md)에 정리했다. 원격 제어, 네이티브 앱에서 특정 경로를 직접 열기, 외부 프레임 렌더러, 라이브 물리 API는 확인하지 못했다.

배포에 Electron main/preload/renderer와 지연 로드되는 Studio 및 CSS 청크, Three MIT 고지, 플랫폼용 @napi-rs/canvas, 기존 FFmpeg·FFprobe 실행 파일과 라이선스 고지가 필요하다. FFmpeg의 실제 빌드 옵션과 코덱 재배포 조건은 배포별로 검토한다. 설치 경로 후보와 사용자가 승인한 경로를 확인하며 ENGINE, CANVAS, GPU 드라이버 및 모델은 묶지 않는다.
