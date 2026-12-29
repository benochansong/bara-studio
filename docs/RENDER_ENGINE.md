# 타임라인 렌더링 엔진

내보내기는 활성 시퀀스를 고정하고 각 트랙을 순회해 FFmpeg 필터 그래프를 만든다. 편집기 DOM이나 캔버스 위의 장식은 입력으로 쓰지 않는다. 미디어 변환은 파일 한 개를 처리하고 렌더링은 시퀀스에 배치된 원본을 합성한다.

1. Renderer의 components/engine/Export.tsx가 범위와 설정을 조합한다. 승인 폴더를 선택하는 작업은 Main에서 수행한다.
2. shared/render.ts의 strict Zod 계약과 snapshotForRender가 범위와 프로젝트 구조를 검증하고 독립 복사본을 동결한다. Main의 engine/service.ts가 현재 미디어 세션에서 클립 ID에 연결된 실제 원본을 조회한다.
3. main/render/plan.ts가 [작업 계획](RENDER_PLAN.md)을 계산한다. engine.ts의 prepare가 장치, 코덱, 쓰기 권한, 가용량과 원본 파일, 스트림 및 재생 길이를 확인한다. 사전 검사와 실제 요청은 별개이며 작업 전후에 원본 변경을 다시 확인한다.
4. graph.ts가 [영상](VIDEO_COMPOSITION.md)과 [오디오](AUDIO_MIXING.md)를 만든다. 절대 경로는 인수로 전달하고 필터 파일은 작업별 임시 폴더에 쓴다. 한 구간이면 직접 인코딩한다. 구간당 동시 입력을 26개 이하로 제한하고 최대 300초를 기준으로 나눈다. 한 프레임에 이 한도를 넘으면 중단한다. 중간 영상은 FFV1, 오디오는 부동소수점 PCM이다. 연결한 뒤 한 번만 최종 오디오 코덱으로 압축한다.
5. [대기열](RENDER_QUEUE.md)의 작업이 임시 결과를 검사한 뒤 최종 파일을 확정한다. 검증에 실패하면 기존 파일을 교체하지 않는다. 자세한 결과는 [실측 보고서](PHASE_1_TEST_REPORT.md)에 있다.

윈도우 개발 환경에서 npm.cmd run test는 기본 단위 및 미디어 통합 시험이다. 별도 예제 생성은 tests/fixtures/first-render.mjs와 tests/firstRender.test.ts 순으로 수행한다. 예제 전용 @napi-rs/canvas 1.2.1은 .tools/graphics에 있다. 이미 존재하는 출력은 덮어쓰지 않는다. tests/renderMatrix.test.ts는 예제와 실제 하드웨어 검사 결과가 있는 이 PC용 시험이다. tests/fixtures/sync.mjs는 출력에서 화면 표식과 오디오를 직접 읽는다. npm.cmd run test:e2e로 Electron 사용자 흐름을 검증한다.

## 11 · 화면 직접 편집

[정적 변형 처리](TRANSFORM_RENDERING.md)에서 합성 위치와 버퍼 계산을 설명한다.

## 12 · 키프레임 애니메이션

[프레임별 합성](ANIMATION_RENDERING.md)은 시퀀스와 출력 FPS가 달라도 공통 평가기를 사용한다.
