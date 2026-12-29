# BARA Scene Exchange v1

[입력 스키마](examples/BaraScene/schema.json)와 [단일 파일 예제](examples/BaraScene/manifest.json). src/shared/scene3d/model.ts에서 생성하며 Zod와 Main 검증이 최종 기준이다. STUDIO 교환 포맷이다. ENGINE 네이티브 파일은 [별도 경로](SCENE_IMPORT.md)로 해석한다.

- manifest.json에 제작 앱, 버전, 프로젝트·장면 ID, revision, UTC 시각, 해상도, sRGB, 축, 단위, 환경을 기록한다. 0부터 endFrame 직전까지 재생한다. 초 길이는 endFrame × frameRateDenominator ÷ frameRateNumerator이다.
- entities는 로컬 변환과 부모 ID, 표면 색상·거칠기·금속성·발광·투명도 및 선택적 인스턴스 위치를 가진다. Y 또는 Z 위쪽, 좌·우수, unitScale은 1단위당 미터다. 오일러 XYZ 도와 쿼터니언 xyzw를 구분한다. cameras, shots, animations, simulationCaches, annotations는 같은 ID 공간을 참조한다.
- models, textures, renderPasses 및 dependencies는 manifest 기준 상대 경로를 쓴다. 예를 들어 scene/main.glb, textures/body.png, passes/matte.png다. checksums에는 읽는 모든 외부 파일에 대한 SHA-256 소문자 64자를 넣는다. 외부 glTF 내부 참조도 해당한다. 절대 경로, 상위 탐색, 네트워크, 링크 경로는 거부한다.
- JSON Schema 외에도 ID 중복과 순환, 시간 순서, 대상, FPS, 쿼터니언, 해시, 크기와 인스턴스 합계를 검사한다. v1에는 동영상 패스, 실행 코드나 압축 해제가 없다. 새 필드는 버전 협의 후 추가한다.
