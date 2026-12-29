# 19단계 결과와 재현

## 1 · 4~5 · 적용 경로

[시간 매핑](TIME_REMAP_ENGINE.md)에서 모든 사용 문서로 이동할 수 있다. 새 클립 필드는 선택적이며 기존 파일은 종전 경로를 사용한다. 0.01~100배 상수, 부호 있는 램프, 원본 시간 곡선, 타임랩스, 구간 정지, 반복 및 왕복을 타임라인과 출력에 연결했다. 설정과 원본 구간, 잠금 및 충돌을 검증한 뒤 일괄 동작 하나로 기록한다. 모니터용 짧은 구간은 로컬 Main에서 만든다.

## 6~11 · 디코딩 결과

원본에 표시한 이진 번호를 MP4에서 다시 읽었다. 정상 150장은 0~149, 역방향은 149~0, 정지는 전부 90이었다. 0.5배, 0.25배, 2배, 5배 및 복귀, 왕복을 각각 150장 확인했다. 별도 진단에서 소스 30/15 가변 프레임률, 120 및 240fps, 100배 9장, 0.01배 60장, 루프 등 총 17개 번호 검사에서 불일치 0건이었다. 속도 램프의 출력 0, 29, 45, 75, 105, 149 위치에서 읽은 번호는 각각 0, 18, 38, 93, 148, 186이었다.

프레임 혼합은 두 시각의 가중 합이며 장면 경계를 보호한다. 블록 모션과 양방향 광학 흐름은 CPU 구현이다. 74개 중간 프레임에서 평균 대체 비율은 3.33%였다. 잔상과 경계 왜곡을 완전히 제거하지는 못한다. AI는 FrameInterpolationProvider 규약만 있다.

## 12~17 · 소리와 자동 편집

- BARA_SPEED_AUDIO_TEST의 각 구간 3개 창에서 기본음을 읽었다. 유지 구간 440Hz, 가변 피치 0.5배 220Hz, 2배 880Hz, 역방향과 램프 440Hz, 정지 무음이었다. 음성 대신 합성 정현파로 측정했다.
- BARA_DURATION_MATCH_TEST는 영상 10개, 사진 5개, 전환 4개, 자막 12개와 60초 기준음을 사용한다. 1,950프레임을 1,800으로 줄였다. 이미지당 60→30프레임으로 먼저 맞췄고 일괄 취소와 재적용 후 저장을 확인했다. 한 영상 트랙에 연속 배치한다.
- 프리셋 40종은 10초 원본으로 각각 다른 결과를 검사했다. 배분 스타일은 10종이다. 영상에 연결한 자막과 단어는 정책에 따라 이동한다. 반복, 역행 및 이미 변속한 자막은 대응 시각이 여럿일 수 있어 검수가 필요하다.
- 원본 시간에 수동 위치 키를 적용했다. 역방향 90장 모두에서 -5EV로 어둡게 한 시험 물체의 최대 밝기는 18/255였다. 원본 범위와 사용자 확인을 검사한다. 자동 추적이나 개인정보 보호의 보증은 아니다.

## 18~20 · 파일과 시간

test-output 아래 각 이름의 프로젝트와 Exports 폴더를 사용한다. 프로그램의 RenderPlan과 Export 경로를 사용한 결과다.

| 프로젝트 | 출력 | 프레임 | 영상과 오디오 길이 |
|---|---|---:|---|
| BARA_TIME_REMAP_DEMO | 1080p30 | 1,800 | 60초 |
| BARA_DURATION_MATCH_TEST | 1080p30 | 1,800 | 60초 |
| BARA_SPEED_AUDIO_TEST | 720p30 | 1,200 | 40초 |
| BARA_TIME_LONGFORM | 720p30 | 36,000 | 1,200초 |

네 파일 전구간 영상 디코드에서 검은 프레임 0장이다. 장편은 120클립이며 1, 5, 600, 1198, 1199초의 디코드 오디오 기준 신호 오프셋은 각각 0샘플이다. 기준음이 있는 두 60초 파일도 다섯 지점 모두 0이다. AAC의 첫 패킷은 인코더 준비 구간 -21.333ms이고 결과 스트림 기준은 0이다. 48kHz 기준이다. 추가 4K24 48장, QHD25 50장, 세로50 100장, 정사각60 20장, 30000/1001 150장은 스트림과 타임스탬프를 검사했다. 분수 FPS의 영상 5.005초와 오디오 5초는 5ms 차이다. 진단 자료는 verification/time의 outputs.json, diagnostics.json, scenes.png에 있다.

배분 계획 100개 10.63ms, 500개 45.09ms를 기록했다. 변경 기록과 취소 및 다시 실행 포함 시 22.61ms, 76.39ms였다. 해당 Node 프로세스의 RSS는 각각 112,537,600과 114,302,976바이트였다. 렌더링 시간과 별개다.

## 21~24 · 오류 및 한계

FFprobe의 반올림된 소수 초 때문에 경계 직전 프레임이 나오는 오류를 정수 PTS와 스트림 시간 단위로 고쳤다. 9개 출력을 다시 만들고 재검사했다. 도구 시작 대기, 트림 오프셋, 전환 및 자막 충돌, 빈 프리셋 선택을 보완했다. 극단적 배속의 음질, 고해상도 및 투명 프록시, 곡선 접합, 압축 손실, 모든 VFR 코덱과 물리적 GPU 가속은 제한 또는 미검증이다. 보간 품질은 원본에 따라 달라진다. 별도 18단계 원문이 없어 원본 좌표 키를 사용하는 마스크부터 연결했다.

## 25~27 · 실행 및 다음 단계

Windows에서 Node 22.13 이상, npm ci, 로컬 엔진 구성 후 npm run dev를 사용한다. Ctrl+O에서 test-output/BARA_TIME_REMAP_DEMO/BARA_TIME_REMAP_DEMO.barastudio를 선택한다. V1의 첫 영상을 선택해 Shift+R로 점을 추가하고 3초 미리보기 후 적용한다. Ctrl+Z, Ctrl+Shift+Z, Alt+R과 저장 후 다시 열기를 시험한다. verification/index.html의 19 화면을 참조한다.

별도 작업 사본에서 node tests/fixtures/time.mjs, npx vitest run tests/timeRender.test.ts, node tests/fixtures/checkTime.mjs, node tests/fixtures/verifyRemap.mjs 순으로 재현한다. 기존 결과를 덮어쓰지 않도록 빈 출력 폴더를 사용한다. 통합 단계에서는 1080p 장편에 마스크, 타이틀, 다중 음원 및 매초 영상 표지를 추가하고 프로그램 모니터와 비교한다.

## 명령 실행 결과

npm run typecheck, lint, build, dev를 확인했고 npm run test는 1,108건 통과, 환경 의존 1건 생략이었다. npm run test:e2e 54건 통과(13.9분) 후 색상 및 시간 편집과 신규 A/V 프록시를 포함한 네 건을 다시 실행해 통과했다. 화면에서 측정한 두 미디어 시계의 차이는 40회 표본에서 95백분위 49.81ms다. 미리보기에서 30fps 한 프레임을 넘을 수 있다. 이 수치는 파일 신호의 위치와 다른 측정이다.

## 2~3 · 변경 파일

직전 작업 시점에 기록한 파일 시각 기준이다. 아래에는 소스, 테스트, 문서와 화면 색인을 기록한다. 별도 대용량 생성물은 위 경로를 사용한다.

### 신규 (36)

- `src/main/time/audio.ts`
- `src/main/time/proxy.ts`
- `src/main/time/video.ts`
- `src/renderer/src/time/actions.ts`
- `src/renderer/src/time/Desk.tsx`
- `src/renderer/src/time/Fields.tsx`
- `src/renderer/src/time/Graph.tsx`
- `src/renderer/src/time/Lane.tsx`
- `src/renderer/src/time/Match.tsx`
- `src/renderer/src/time/Preview.tsx`
- `src/renderer/src/time/proxy.ts`
- `src/renderer/src/time/time.module.css`
- `src/shared/time/controller.ts`
- `src/shared/time/curves.ts`
- `src/shared/time/flow.ts`
- `src/shared/time/mapping.ts`
- `src/shared/time/match.ts`
- `src/shared/time/model.ts`
- `src/shared/time/plan.ts`
- `src/shared/time/presets.ts`
- `src/shared/time/tracking.ts`
- `tests/e2e/time.spec.ts`
- `tests/fixtures/checkTime.mjs`
- `tests/fixtures/time.mjs`
- `tests/fixtures/verifyRemap.mjs`
- `tests/timeRender.test.ts`
- `tests/unit/time.test.ts`
- `docs/AUDIO_TIME_STRETCH.md`
- `docs/DURATION_MATCH.md`
- `docs/FRAME_INTERPOLATION.md`
- `docs/OPTICAL_FLOW.md`
- `docs/SPEED_CONTROL.md`
- `docs/SPEED_RAMP.md`
- `docs/TIME_REMAP_ENGINE.md`
- `docs/TIME_REMAP_RENDERING.md`
- `docs/TIME_REMAP_TEST_REPORT.md`

### 수정 (38)

- `src/main/engine/output.ts`
- `src/main/index.ts`
- `src/main/render/engine.ts`
- `src/main/render/graph.ts`
- `src/main/render/motion.ts`
- `src/main/render/plan.ts`
- `src/preload/index.ts`
- `src/renderer/src/color/Controls.tsx`
- `src/renderer/src/components/dialogs/Dialogs.tsx`
- `src/renderer/src/components/inspector/ClipInfo.tsx`
- `src/renderer/src/components/timeline/EditDialogs.tsx`
- `src/renderer/src/components/timeline/Filmstrip.tsx`
- `src/renderer/src/components/timeline/Tracks.tsx`
- `src/renderer/src/features/commands.ts`
- `src/renderer/src/i18n/en.json`
- `src/renderer/src/i18n/ko.json`
- `src/renderer/src/preview/engine.ts`
- `src/renderer/src/preview/provider.ts`
- `src/renderer/src/preview/render.ts`
- `src/renderer/src/stores/editor.ts`
- `src/renderer/src/timeline/editActions.ts`
- `src/renderer/src/timeline/editing.ts`
- `src/renderer/src/timeline/ranges.ts`
- `src/renderer/src/timeline/trim.ts`
- `src/shared/animation/curves.ts`
- `src/shared/bridge.ts`
- `src/shared/color/model.ts`
- `src/shared/color/pipeline.ts`
- `src/shared/project.ts`
- `src/shared/render.ts`
- `src/shared/transitions/timing.ts`
- `docs/DEVELOPMENT_LOG.md`
- `docs/ROADMAP.md`
- `docs/SHORTCUTS.md`
- `docs/SPEED_DURATION.md`
- `docs/USER_GUIDE_KO.md`
- `README.md`
- `verification/index.html`
