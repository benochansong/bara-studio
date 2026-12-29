# 14단계 개발 및 검증 보고서

## 1. 구현 범위

장면 전환 60종, 타임라인 경계 편집, 사용자 프리셋, 진행 곡선, 여유분, 카메라 평가, 자동 전환과 실제 출력 큐를 연결했다.

## 2. 추가 파일

- src/shared/transitions/ 아래 model.ts, registry.ts, timing.ts, plan.ts, mask.ts, projection.ts, painter.ts, raster.ts
- src/renderer/src/transitions/ 아래 Library.tsx, Panel.tsx, Blocks.tsx, Batch.tsx, Curve.tsx, state.ts, transition.module.css
- tests/fixtures/transitions.mjs, tests/fixtures/continuity.mjs, tests/transitionRender.test.ts, tests/unit/transitions.test.ts, tests/e2e/transitions.spec.ts
- docs/TRANSITION_ENGINE.md, TRANSITION_PRESETS.md, AUTO_TRANSITION.md, TRANSITION_RENDERING.md, TRANSITION_TEST_REPORT.md
- 로컬 검증 자료는 verification/transitions/와 test-output/의 세 프로젝트 폴더에 있다.

## 3. 수정 파일

- src/shared/project.ts, render.ts와 src/main/services/files.ts, src/main/render/의 plan.ts, motion.ts, engine.ts, graph.ts
- src/renderer/src/의 preview/{engine,provider,render}.ts, timeline/commands.ts, features/commands.ts, camera/Overlay.tsx, components/{media/Library,inspector/Inspector,preview/Monitor,timeline/Tracks}.tsx, i18n/{en,ko}.json
- README.md, docs/{DEVELOPMENT_LOG,ROADMAP,SHORTCUTS,USER_GUIDE_KO}.md, verification/index.html

## 4. 엔진 구조

[데이터와 시간 규칙](TRANSITION_ENGINE.md)에서 정렬, 참조 복구, 수동 정지 처리와 편집 정책을 확인할 수 있다.

## 5. 개별 프리셋

[한영 대응표](TRANSITION_PRESETS.md)의 각 ID를 두 입력 표면으로 렌더링하고 중간 결과 재현성과 양 끝 상태를 검사했다. 60종을 모두 실제 프로젝트에 배치했다.

## 6. 미리보기와 내보내기

[렌더링 순서와 제한](TRANSITION_RENDERING.md)을 따른다. 13개 전환에서 직전, 시작, 25·50·75%, 마지막, 직후를 비교했다. 프로젝트 바깥 두 지점은 제외했다. 320×180 RGB 채널 평균 절대차의 허용치를 255 중 8 미만으로 두었다. 89개 시점에서 평균 2.810, 최대 7.453을 기록했다. 상위 V2 마커의 녹색 채널 최솟값은 226이었다. [비교값](../verification/transitions/comparison.json)

## 7. 원본 여유분

영상 두 개의 인점을 각각 2초로 잡아 겹침 구간을 출력했다. 별도로 30fps 영상의 분할 전후 여유분, 2배속, 역방향 계산, 여유 0일 때 거부, 명시적 7프레임 정지, 클립 단축과 연결 해제를 단위 시험했다.

## 8. 자동 전환

[10개 프로필](AUTO_TRANSITION.md)을 대상으로 시드 재현, 수동과 잠금 보호, 제외, 취소, 이전 버전 거부와 길이 보존을 검사했다. 계획이 바뀌면 다시 검증하며 편집 적용은 한 작업이다.

## 9. 카메라 연동

방향·줌·회전·흔들림·초점을 반영한다. V1에 줌, 키프레임 회전, 다중 레이어 장면과 전환을 결합했다. V2 고정 마커는 따로 유지했다.

## 10. 100장 일괄 적용

BARA_AUTO_TRANSITION_100에서 자동 모션이 95장에 움직임을 부여하고 5장을 정지 상태로 유지했다. 전환에는 영화 스타일을 사용했다. 내부 99곳 중 54곳에 전환을 생성하고 45곳은 일반 컷을 유지했다. 생성 계획 재현, 취소, 미리보기와 적용 일치, 단일 실행 취소와 다시 실행을 확인했다. [배치 목록](../verification/transitions/auto.json)

## 11. 500클립 성능

30fps, 5초씩 500개인 41분 40초의 합성 타임라인에서 전환 304개를 생성했다. 한 실행에서 계획 18.2ms, 검증 포함 적용 20.3ms, 직렬화 314,796바이트였다. 시드를 바꾸며 30회 생성·적용·미리보기를 수행한 별도 시험에서 프로세스 RSS 표본은 처음 191.7MiB, 마지막 232.9MiB, 최대 236.1MiB였다. 런타임과 테스트 프로세스가 포함되고 GC 시점에 따라 달라진다. 장시간 누수 부재를 보장하지 않는다. 500개 전체 인코딩은 측정하지 않았다. 재실행하면 [단일 측정](../verification/transitions/stats.json)과 [반복 측정](../verification/transitions/stress.json)이 갱신된다.

## 12. 실제 출력

각 프로젝트 폴더에서 Exports에 MP4가 있고 Reports에 렌더 보고서와 FFprobe 결과가 있다. 모두 H.264와 AAC, 30fps다.

|프로젝트|해상도|초|프레임|바이트|렌더 초|
|---|---|---:|---:|---:|---:|
|BARA_TRANSITION_DEMO|1920×1080|60|1,800|22,577,373|51.34|
|BARA_TRANSITION_SHOWCASE|1280×720|59|1,770|8,457,678|69.14|
|BARA_AUTO_TRANSITION_100|1920×1080|500|15,000|45,722,496|378.06|

기본 데모 외에 1초씩 720p24, QHD25, UHD60, 1080×1920 50fps, 1080×1080 30000/1001fps를 출력했다.

## 13. 길이 및 오디오

FFmpeg로 세 결과의 모든 프레임을 64×36으로 디코딩해 수량을 확인했다. 모든 채널이 10 이하인 프레임은 쇼케이스의 의도된 검정 페이드 중앙 60번 한 개였다. 정지 이미지 구간의 동일 프레임은 허용한다. 데모에서 원본 음악과 9초 간격 내레이션을 합한 파형과 AAC 디코딩 파형을 11개 편집점마다 0.2초씩 대조했다. 48kHz에서 상관 최대 지연은 전부 0샘플, 최소 상관은 0.999998 이상이었다. [검사 결과](../verification/transitions/continuity.json)

## 14. 실행 검증

npm run typecheck, lint, test, build, dev로 타입, ESLint, 단위 시험, 번들 생성과 Electron 창 실행을 확인했다. 단위 시험 746개 통과, 환경 의존 1개 제외. 전환 전용 단위 시험 79개가 포함된다. Electron 전체 회귀에서 37개 중 36개가 통과했다. 정지 5개를 구분하도록 재개방 검사를 수정하고 최신 빌드에서 재개방, 편집, 키보드와 격리 복구 3개를 모두 통과했다.

## 15. 오류 수정

동일한 프리셋이 두 위치에 있는 경우의 UI 검사에 편집 프레임을 추가했다. 격리된 효과 복구 경로, 복제 시 새 클립 참조와 제외 경계, 비활성 레이어 합성, 단독 미리보기 종료를 보완했다. 휘도 테스트에는 서로 다른 밝기가 실제로 갈리는 시점을 사용했다.

## 16. 남은 범위

무거운 효과에서 원본 해상도 실시간 프레임률을 보장하지 않는다. 역방향 소스 자체를 만드는 음수 속도 편집, 독립적인 오디오 전환과 외부 AI 자동 지시는 포함하지 않았다.

## 17. 환경 및 검증 한계

Windows 로컬 CPU 출력과 Electron 화면에서 확인했다. 모든 GPU와 배율, 모든 조합의 주관적인 깜빡임 및 장시간 실시간 재생 품질은 검증하지 않았다. 60종 쇼케이스 중 플래시는 강한 빛을 포함한다.

## 18. 실행

START_BARA_STUDIO.bat 또는 npm run dev를 실행한다. Ctrl+,로 한국어를 선택하고 Ctrl+O로 test-output 안의 .barastudio 프로젝트를 연다.

## 19. 직접 확인

5초 위치의 전환 블록을 눌러 길이와 곡선을 바꾼다. 전후를 비교해 적용하고 Ctrl+Z로 복원한다. 자동 전환에서 범위와 기존 효과 정책을 확인하고 생성한다. 저장은 Ctrl+S, 내보내기는 Ctrl+M이다.

## 20. 다음 단계

상위 트랙별 합성을 유지하고 텍스트 그래픽에 같은 시간 경계와 곡선 평가기를 연결할 수 있다. AudioTransitionExtension은 별도 오디오 처리 확장용이다.
