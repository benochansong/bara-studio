# PHASE 2 최종 판정

**CONDITIONAL PASS · 조건부 통과**. 검사 범위에서 미해결 P0와 P1을 발견하지 않았다. 앱 실행, 프로젝트 생성·저장·다시 열기, 편집과 실제 영상 출력이 가능하다. 장치별 제약과 부분 구현을 아래에 구분했다.

평가 89개 중 검증 완료 78개(87.6%). 부분 구현 6개, UI만 있는 항목 0개, 고장 0개, 미구현 1개, 미검증 4개다. 후속 3개는 분모에서 뺐다. 완전 구현률과 검증 완료율 모두 완료 건수만 분자로 삼았다. 제한·미지원까지 결과를 확인한 조사 범위는 85/89이다.

|확인 영역|결과와 근거|
|---|---|
|01~10|작업 공간, 프로젝트 복구, 미디어, 재생, 다중 트랙, 드래그, 정밀 편집, 이력, FFmpeg, 내보내기 확인. [단계별 평가](PHASE_2_AUDIT.md)|
|11~19|변형·키·카메라·시차·전환·타이틀·자막·보정·LUT·영역·매트·속도와 리매핑 확인. 한글 입력은 프로그램과 모의 이벤트에서 확인. 자동 추적과 일부 조합은 제한. 별도 18 원문이 없어 20의 마스크 지시 적용|
|핵심 수정|보호 승인과 재연결, 마스크 색 처리, 혼합·매트 출력, 페이드, 패널 복구, 정적 순환. [문제별 조치와 제한](PHASE_2_KNOWN_ISSUES.md)|
|통합|[기본 오디오와 영상 처리 순서](RENDER_PIPELINE.md), [100장 계획 적용과 보호](PHASE_2_INTEGRATION.md). 독립적인 모든 계획을 묶는 재개 기능은 부분 지원|
|결과물|3분 1080p, 20분 1080p, 30초 4K, 60초 세로, 30초 정사각 MP4와 편집 프로젝트. 장편 최대 0.0625ms, 미리보기 28점 평균 4.49/255. [실제 경로·실행 명령·회귀·빌드](PHASE_2_TEST_REPORT.md)|
|부하|[CPU·GPU·메모리·속도](PHASE_2_PERFORMANCE.md). 30분 118회 반복 후 잔류 미디어 0건. 1080p 전달함수 변환 195.78→14.38ms. RSS 증가와 첫 탐색 지연은 남음|
|환경|Windows 개발·프로덕션 빌드와 한국어·영어 UI 검사. 실제 IME와 다중 디스플레이, Intel QSV는 미검증. 설치 파일은 후속|
|다음 단계|[PHASE 3 진행 가능](PHASE_3_PREPARATION.md). 호환 가능한 오디오 데이터와 샘플 단위 시계부터 연결한다.|

START_BARA_STUDIO.bat를 실행하고 Ctrl+O로 test-output/BARA_STUDIO_PRODUCTION_DEMO/BARA_STUDIO_PRODUCTION_DEMO.barastudio를 연다. 바로 볼 때는 그 옆 Exports의 MP4를 연다. [한국어 실습](USER_GUIDE_KO.md) · [실제 화면](../verification/index.html#p20)

## 변경 목록

시작 시 추적 전 파일이어서 로컬 시간 기준으로 비교했다. 임시 자산과 출력 파일은 [산출물 표](PHASE_2_TEST_REPORT.md)에 별도 기재했다.

### 신규 (29)

- `src/renderer/src/color/RegionEditor.tsx`
- `src/renderer/src/components/common/PanelBoundary.tsx`
- `src/renderer/src/components/engine/registration.ts`
- `src/shared/color/composite.ts`
- `src/shared/color/mask.ts`
- `src/shared/color/maskPlan.ts`
- `tests/e2e/phase2.spec.ts`
- `tests/fixtures/longform.mjs`
- `tests/fixtures/narration.ko.txt`
- `tests/fixtures/narration.ps1`
- `tests/fixtures/production.mjs`
- `tests/fixtures/score.mjs`
- `tests/fixtures/verifyProduction.mjs`
- `tests/maskingRender.test.ts`
- `tests/phaseMedia.test.ts`
- `tests/phasePerf.test.ts`
- `tests/productionRender.test.ts`
- `tests/sequenceRender.test.ts`
- `tests/soak/playwright.config.ts`
- `tests/soak/session.spec.ts`
- `tests/unit/integration.test.ts`
- `docs/PHASE_2_AUDIT.md`
- `docs/PHASE_2_COMPLETION_REPORT.md`
- `docs/PHASE_2_INTEGRATION.md`
- `docs/PHASE_2_KNOWN_ISSUES.md`
- `docs/PHASE_2_PERFORMANCE.md`
- `docs/PHASE_2_TEST_REPORT.md`
- `docs/PHASE_3_PREPARATION.md`
- `docs/RENDER_PIPELINE.md`

### 수정 (37)

- `src/main/render/engine.ts`
- `src/main/render/graph.ts`
- `src/main/render/motion.ts`
- `src/main/render/plan.ts`
- `src/renderer/src/color/Controls.tsx`
- `src/renderer/src/color/Fields.tsx`
- `src/renderer/src/color/runtime.ts`
- `src/renderer/src/components/dialogs/ProjectForm.tsx`
- `src/renderer/src/components/engine/Common.tsx`
- `src/renderer/src/components/engine/Panels.tsx`
- `src/renderer/src/components/engine/state.ts`
- `src/renderer/src/components/inspector/ClipInfo.tsx`
- `src/renderer/src/components/layout/Editor.tsx`
- `src/renderer/src/components/layout/Workspaces.tsx`
- `src/renderer/src/features/media.ts`
- `src/renderer/src/i18n/en.json`
- `src/renderer/src/i18n/ko.json`
- `src/renderer/src/preview/engine.ts`
- `src/renderer/src/preview/provider.ts`
- `src/renderer/src/preview/render.ts`
- `src/renderer/src/styles/base.css`
- `src/renderer/src/transform/Inspector.tsx`
- `src/shared/color/curves.ts`
- `src/shared/color/model.ts`
- `src/shared/color/pipeline.ts`
- `src/shared/color/plan.ts`
- `src/shared/color/spatial.ts`
- `src/shared/project.ts`
- `tests/e2e/editor.spec.ts`
- `docs/ARCHITECTURE.md`
- `docs/DEVELOPMENT_LOG.md`
- `docs/PROJECT_FORMAT.md`
- `docs/ROADMAP.md`
- `docs/SHORTCUTS.md`
- `docs/USER_GUIDE_KO.md`
- `README.md`
- `verification/index.html`
