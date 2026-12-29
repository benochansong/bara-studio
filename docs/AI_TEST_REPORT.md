# 31 · 통합 AI 실행 기반 검증 보고서

## 범위와 설치

기존 Electron Main과 preload의 권한 검사, 프로젝트 저장과 히스토리, 음성 합성·인식, Python 작업자와 공용 작업 대기열을 조사했다. 기존 어댑터를 유지하고 공통 상태와 이력, 실행 취소를 연결했다. 새 npm·Python 의존성은 없다. 승인된 Ollama 0.40.26과 qwen3:4b는 32번 검증용으로 별도 준비했다. 설치 크기는 모델 목록 기준 2,497,293,931바이트다.

## 결과

- 실제 Electron에서 Microsoft Heami Desktop, Zira Desktop, Whisper small을 확인했다. Heami로 한국어 미리보기 음성을 실제 합성하고 공통 실행 기록을 확인했다. 첫 시험에서 FFmpeg 초기 검사 전 음성이 오프라인으로 표시됐다. 검사 완료를 기다리도록 고친 후 화면 시험이 두 번 통과했다.
- Vitest AI 및 편집 기록 112개 통과, 실패 0개다. 테스트 전용 공급자로 등록·해제, 로컬 자동 선택, 스트리밍 조각, 취소, 시간 제한, 재시도, 중복 방지, 응답 검증, 버전, 캐시 재사용과 무효화, 비용 한도와 외부 전환 차단을 시험했다. 20분 원고의 분할·재결합 위치를 확인했다. 기존 및 신형 프로젝트 인코딩·디코딩과 승인 이력 실행 취소·다시 실행을 검사했다. 유료 호출은 없었다.
- Python 작업자 4개와 영어·한국어 Electron 시험 1개 통과. TypeScript, ESLint, 빌드 성공. 별도 소스 사본에서 npm run dev로 창 준비를 확인했다. 화면은 verification/ai에 보관한다.
- 텍스트 공급자 실연과 네트워크 청크 경계 검증은 32번에서 수행한다. 외부 키 보관과 승인된 전송, 요금 집계는 33번 범위다. llama.cpp, LM Studio, Transformers, 이미지 생성 등 미구현 항목은 연결된 것으로 표시하지 않는다. 일반 작업실은 편집 후 프로젝트 버전으로 보관하며 전용 대본 배치 기능은 후속 단계에서 구현한다. 모델이 보고하지 않은 성능은 순위를 매기지 않는다. 기록은 최대 500개와 용량 제한을 적용하고 화면에 25개씩 표시한다. 공용 대기열은 동시에 한 개의 고부하 작업을 허용한다.
- 실행과 개인 설정은 [사용 설명서](USER_GUIDE_KO.md), 설계와 마이그레이션은 [구조 문서](AI_ARCHITECTURE.md)를 참고한다. 실제 영상 출력과 전체 회귀 결과는 [30번 보고서](PHASE_3_TEST_REPORT.md)에 구분했다.

## 신규 파일

- `src/main/ai/engine.ts`
- `src/main/ai/journal.ts`
- `src/main/ai/registry.ts`
- `src/main/ai/security.ts`
- `src/main/ai/service.ts`
- `src/main/ai/speech.ts`
- `src/shared/ai/config.ts`
- `src/shared/ai/context.ts`
- `src/shared/ai/ipc.ts`
- `src/shared/ai/models.ts`
- `src/shared/ai/output.ts`
- `src/shared/ai/project.ts`
- `src/shared/ai/prompts.ts`
- `src/shared/ai/tasks.ts`
- `src/renderer/src/ai/ai.css`
- `src/renderer/src/ai/controls.tsx`
- `src/renderer/src/ai/History.tsx`
- `src/renderer/src/ai/Inspector.tsx`
- `src/renderer/src/ai/labels.ts`
- `src/renderer/src/ai/Library.tsx`
- `src/renderer/src/ai/Models.tsx`
- `src/renderer/src/ai/Play.tsx`
- `src/renderer/src/ai/Review.tsx`
- `src/renderer/src/ai/Settings.tsx`
- `src/renderer/src/ai/state.ts`
- `src/renderer/src/ai/Workspace.tsx`
- `tests/e2e/ai.spec.ts`
- `tests/fixtures/ai.ts`
- `tests/unit/ai.test.ts`
- `docs/AI_ARCHITECTURE.md`
- `docs/AI_CONTEXT_MANAGER.md`
- `docs/AI_MODEL_MANAGER.md`
- `docs/AI_MODEL_ROUTER.md`
- `docs/AI_PRIVACY.md`
- `docs/AI_PROMPT_SYSTEM.md`
- `docs/AI_PROVIDER_DEVELOPMENT.md`
- `docs/AI_PROVIDER_SYSTEM.md`
- `docs/AI_STRUCTURED_OUTPUT.md`
- `docs/AI_TEST_REPORT.md`
- `docs/AI_USAGE_AND_COST.md`
- `docs/PHASE_4_ROADMAP.md`

## 수정 파일

- `README.md`
- `src/main/index.ts`
- `src/preload/index.ts`
- `src/shared/bridge.ts`
- `src/shared/project.ts`
- `src/main/engine/service.ts`
- `src/main/engine/workload.ts`
- `src/main/tts/engine.ts`
- `src/main/tts/service.ts`
- `src/shared/tts/ipc.ts`
- `src/renderer/src/audio/work.ts`
- `src/renderer/src/features/commands.ts`
- `src/renderer/src/speech/jobs.ts`
- `src/renderer/src/speech/Workspace.tsx`
- `src/renderer/src/tts/jobs.ts`
- `src/renderer/src/components/dialogs/Dialogs.tsx`
- `docs/DEVELOPMENT_LOG.md`
- `docs/ROADMAP.md`
- `docs/USER_GUIDE_KO.md`
