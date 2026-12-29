# 57 · ENGINE 통합 시험 결과

1. **구조** Electron 격리·preload와 Main 파일 처리, React 프로젝트 편집·복구 및 FFmpeg 출력을 재사용했다. 시작 당시 Git main에 로컬 커밋이 없어 작업 직전 파일 시각과 대조했다.
2. **실제 접근** Windows 설치본 5.4.0과 개발 배포본 6.0.0-rc.1을 확인했다.
3. **형식** bara-project v2와 bara-scene v1~3의 지원 범위는 [입력 안내](SCENE_IMPORT.md)에 있다.
4. **연결** [실행 파일 검증과 로컬 파일 교환](BARA_ENGINE_INTEGRATION.md)을 지원한다.
5. **규격** [BARA Scene Exchange v1](BARA_SCENE_EXCHANGE.md)에 스키마와 독립 장면을 제공한다.
6. **신규 파일** 아래 목록에 코드·문서·테스트를 기록했다. 생성 미디어와 빌드 캐시는 제외했다.
7. **수정 파일** 아래 목록에 기존 파일 변경을 기록했다.
8. **가져오기** [실제 촬영 장면](../reports/screenshots/Scene57/Native.png)과 [모델](../reports/screenshots/Scene57/GLB.png)을 가져와 PNG를 타임라인에 삽입했다.
9. **형식 범위** 지원 JSON, glTF 2.0·GLB 일부, 번호 이미지 및 MOV·WebM·MP4다.
10. **Scene Clip** 불변 렌더를 기존 클립으로 편집하고 sceneLibrary에 원본과 편집을 연결했다. 타임라인에서 실시간 3D를 계산하지 않는다.
11. **미리보기** [3D 스튜디오](3D_STUDIO.md)에서 A 건축, B 낙하, C 기어, D 가상 궤도, E 산업 교육, F 인스턴스를 재생·전환·PNG 출력했다. [6개 장면 화면](../reports/screenshots/Scene57)은 STUDIO용 로컬 예제다.
12. **카메라** 첫 촬영 시퀀스 위치와 회전, FOV 및 컷을 읽었다.
13. **경로** [경로 편집](CAMERA_PATH_EDITOR.md)과 30개 프리셋의 계산을 시험했다.
14. **다중 카메라** [멀티뷰와 전환](MULTI_CAMERA.md)을 지원한다. 9개 촬영 구간을 출력했다.
15. **물리** ENGINE 초기 자세를 읽는다. 실제 Rapier 재계산은 제공하지 않는다.
16. **캐시** [60Hz 교육용 낙하 샘플](SIMULATION_CACHE.md)의 재탐색, 손상, 느린 재생, 정지와 역방향 시간을 검사했다.
17. **애니메이션** [변환·모션 지원](3D_ANIMATION.md)과 기어 회전을 확인했다.
18. **추적** 29초와 39초에서 한영 표기·부품 투영을 확인했다.
19. **패스** [정적 PNG 합성](RENDER_PASSES.md)이며 실제 마스크 픽셀 검사에 통과했다.
20. **CANVAS** PNG 표면 선택과 프레임 전달을 연결했다. 기존 연결 변경·잠금·재지정 회귀 시험을 통과했다. 3D 텍스처 양방향 자동 동기화는 지원하지 않는다.
21. **Director** [촬영 목록 제안](CINEMATIC_CAMERA.md)은 기존 프로젝트 문맥과 로컬 규칙을 이용한다.
22. **갱신** [장면 변경](SCENE_LINKING.md)에서 F의 새 revision, 실행 취소·다시 실행 및 재열기를 확인했다.
23. **복구** 실제 테스트 앱 중단 후 [33프레임 재사용](3D_RENDERING.md), 일반 자동 저장·복구와 프로젝트 델타를 검사했다.
24. **영상** [실제 출력](../test-output/Studio57-FKKpUO/Exports/Kinetic.mp4)은 33,352,541바이트다. 1920×1080 H.264 30fps 1,800장, AAC 스테레오 48kHz, 양쪽 모두 60초다. [10장](../reports/screenshots/Scene57/Frames)에서 입체 타이틀, 항공·추적, 낙하와 부품, 전환 및 엔딩을 확인했다. 마지막에 배경의 도입 타이틀도 작게 보인다. 첫 장을 640×360으로 비교한 모니터와 최종 RGB 평균 절대 오차는 1.874/255다. 비음악 신호의 0.02 임계값 검출은 6회 모두 +6.21ms였다.
25. **측정** [CPU·GPU와 처리량](3D_PERFORMANCE.md)에 방법과 수치를 기록했다.
26. **자원** 닫고 226MiB가 줄었으나 시작 수준까지 회수되지는 않았다.
27. **자동화** 기존 62개 파일 3,111개 통과, 1개 건너뜀. 신규 51개 통과. 실제 ENGINE 저장, 60초 출력, 선별 UI 6개 통과. 양 언어 5,093키씩 오류 0건. 전체 E2E 전수 실행은 하지 않았다.
28. **빌드** TypeScript, ESLint, i18n 검사·보고서, 프로덕션 빌드에 성공했다.
29. **실제 ENGINE** RC1에서 복제한 예제를 열고 다른 이름으로 저장한 결과를 STUDIO에서 해석했다. 대화상자만 자동화했다. 60초 예제는 자체 장면과 내부 WebGL 렌더러를 사용했다.
30. **추가 개발** [ENGINE 요청안](BARA_ENGINE_REQUIRED_CHANGES.md)에 라이브 연결, 외부 렌더와 캐시를 정리했다.
31. **한계** 네이티브 장면 완전 재현, 실시간 연결, 외부 렌더 API, 다중 작업 큐, 자동 LOD와 고급 패스는 미제공이다. 물리 장치 분리, 디스크 소진, GPU 강제 오류, 렌더 중 ENGINE 종료나 원본 변경 등 모든 장애 조합은 재현하지 않았다.
32. **다음 단계** [의존성과 호환성](ENGINE_COMPATIBILITY.md)을 정리했다. 설치본 검증은 58 단계로 분리한다.

## 신규 파일 49개

- src/main/scene3d/gltf.ts
- src/main/scene3d/read.ts
- src/main/scene3d/renders.ts
- src/main/scene3d/service.ts
- src/shared/scene3d/ipc.ts
- src/shared/scene3d/model.ts
- src/shared/scene3d/motion.ts
- src/shared/scene3d/revision.ts
- src/shared/scene3d/timeline.ts
- src/renderer/src/scene3d/controller.ts
- src/renderer/src/scene3d/Desk.tsx
- src/renderer/src/scene3d/director.ts
- src/renderer/src/scene3d/graphics.ts
- src/renderer/src/scene3d/Inspector.tsx
- src/renderer/src/scene3d/Output.tsx
- src/renderer/src/scene3d/render.ts
- src/renderer/src/scene3d/Shots.tsx
- src/renderer/src/scene3d/stage.ts
- src/renderer/src/scene3d/state.ts
- src/renderer/src/scene3d/studio.css
- src/renderer/src/scene3d/Studio.tsx
- src/renderer/src/scene3d/textures.ts
- src/renderer/src/scene3d/world.ts
- src/renderer/src/i18n/locales/en-US/scene3d.json
- src/renderer/src/i18n/locales/ko-KR/scene3d.json
- docs/3D_ANIMATION.md
- docs/3D_PERFORMANCE.md
- docs/3D_RENDERING.md
- docs/3D_STUDIO.md
- docs/BARA_ENGINE_INTEGRATION.md
- docs/BARA_ENGINE_REQUIRED_CHANGES.md
- docs/BARA_SCENE_EXCHANGE.md
- docs/CINEMATIC_CAMERA.md
- docs/ENGINE_COMPATIBILITY.md
- docs/ENGINE_INTEGRATION_TEST_REPORT.md
- docs/MULTI_CAMERA.md
- docs/RENDER_PASSES.md
- docs/SCENE_IMPORT.md
- docs/SCENE_LINKING.md
- docs/SIMULATION_CACHE.md
- docs/examples/BaraScene/manifest.json
- docs/examples/BaraScene/schema.json
- tests/fixture57.ts
- tests/samples57.ts
- tests/e2e/exports57.spec.ts
- tests/e2e/native57.spec.ts
- tests/e2e/performance57.spec.ts
- tests/e2e/scene57.spec.ts
- tests/unit/scene57.test.ts

## 수정 파일 23개

- src/main/index.ts
- src/preload/index.ts
- src/shared/bridge.ts
- src/shared/project.ts
- src/main/exchange/app.ts
- src/main/media/session.ts
- src/renderer/src/App.tsx
- src/renderer/src/exchange/panel.css
- src/renderer/src/exchange/Panel.tsx
- src/renderer/src/features/commands.ts
- src/renderer/src/i18n/index.ts
- src/renderer/src/components/media/Browser.tsx
- docs/CAMERA_PATH_EDITOR.md
- docs/DEVELOPMENT_LOG.md
- docs/ROADMAP.md
- docs/SHORTCUTS.md
- docs/USER_GUIDE_EN.md
- docs/USER_GUIDE_KO.md
- scripts/i18n55.mjs
- README.md
- package.json
- package-lock.json
- THIRD_PARTY_NOTICES.md
