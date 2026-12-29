# 전환 합성 및 내보내기

Preview provider와 RenderPlan은 같은 byClip, atCut, progress를 사용한다. 활성 구간에서만 A와 B 두 원본을 요청한다. 각 클립의 Transform, Keyframe, Camera 및 Parallax 합성을 마친 후 해당 트랙에만 전환을 적용한다. 그 위에 상위 트랙을 정상 순서로 쌓는다. 여유분은 영상에만 확장한다. 오디오의 타임스탬프, 게인, 길이와 믹스는 그대로 유지한다.

공용 Compositor는 두 입력과 결과 버퍼를 재사용한다. 이동 샘플은 WeakMap으로 별도 버퍼를 유지한다. 마스크와 광원, 디지털, 원근 효과는 CPU 픽셀 계산을 사용한다. 회전하는 두 평면의 투영을 역으로 풀고 가까운 면과 음영을 고른다. 알파가 다른 두 화면은 커버리지를 반영해 합성한다. 미리보기의 저비용 블러는 최대 4개 샘플로 제한될 수 있다. 재생이 느리면 모니터 해상도를 줄인다.

프로그램 화면은 브라우저 Canvas, 출력은 네이티브 Skia 표면과 기존 FFmpeg 큐를 쓴다. GPU 전용 셰이더는 없다. 시퀀스 크기에서 합성 후 출력 설정에 맞춰 크기와 프레임률을 변환한다. 4K 출력에서 세부 묘사가 필요하면 시퀀스도 4K로 만든다. 손상된 전환은 복구 후 출력한다.

실측값과 저장 경로는 [결과 보고서](TRANSITION_TEST_REPORT.md)에 있다.

## 테스트 재현

Windows x64 도구와 기존 10·13단계의 예제 폴더가 있는 로컬 작업본 기준이다. 샘플의 Media를 구성한 후 앱과 같은 Queue.prepare 및 render 경로를 사용한다. 기존 예제와 결과가 있으면 재사용하므로 새 인코딩 시험은 별도 작업본에서 진행한다.

```powershell
New-Item -ItemType Directory -Force verification/transitions
node tests/fixtures/transitions.mjs
node_modules\.bin\vitest.cmd run tests/transitionRender.test.ts
node tests/fixtures/continuity.mjs transitions
npm run build
node_modules\.bin\playwright.cmd test transitions.spec.ts
```

연속성 검사는 FFmpeg로 디코딩한 RGB와 오디오 파형을 사용한다. 정상적인 정지 구간에도 인접 프레임은 일치할 수 있다. 따라서 정지 횟수만으로 누락을 판단하지 않는다. 첫 장면과 마지막 장면 바깥의 프레임은 비교에서 제외한다.
