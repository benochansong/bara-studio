# 33단계 외부 AI 통합 검증

| 항목 | 상태 | 확인한 범위 |
|---|---|---|
| 1, 4, 5–8 공급자 | PASS (모의) | 새 의존성 없이 Node HTTPS. OpenAI Responses, Anthropic Messages, Gemini generateContent, 호환·사용자 Chat Completions 어댑터의 JSON 및 SSE를 주입식 전송으로 검사. 실제 HTTP는 격리한 루프백 호환 서버로 검사 |
| 9 키 | PASS | 세션과 주소 격리, 보호 저장소 부재 시 거부, 실제 Electron에서 임시 키 암호화 파일에 평문 없음. 인증 헤더를 검토 화면에 반환하지 않음 |
| 10 모델 | PARTIAL | 승인한 목록의 ID만 선택. 기능·가격 수동 등록. 후속 페이지 자동 순회 미지원 |
| 11–12 스트리밍·비교 | PASS (모의) | 한글 SSE, 불완전·거절 응답 분리. 별도 승인한 세 모델을 순서대로 실행. 병렬 유료 요청은 하지 않음 |
| 13–14 경로 | PASS | 로컬 우선 경로와 로컬 전용의 조회·생성 차단, 전송 없음 검증 |
| 15–17 사용량·비용·월간 한도 | PASS (모의) | 입력·출력 및 캐시 단가 산식, 예산 초과, 중복과 경합, 중단 후 예약 복구 검사. 실제 청구액 정확도는 미검증 |
| 18–19 전송·개인정보 | PASS | 거절 시 생성·원장 추가 없음, 마스킹과 보호 주소 거부. 모든 개인정보 자동 식별은 보장하지 않음 |
| 20 실제 클라우드 | NOT TESTED | 사용자의 외부 키·유료 실행 승인 없음. 외부 생성·목록 API 호출 0회 |
| 21 테스트용 제공자 | PASS | 테스트 프로세스 안에서만 응답을 주입하고 Electron은 임시 로컬 HTTP 서버를 사용. 예시 [화면](../verification/ai/MockComparison.png) |
| 22 자동화 | PASS | cloud, ai, ollama, history 4개 파일 154건 통과. typecheck, lint, production build 및 분리 프로필 npm run dev 준비 확인 |
| 25 한계 | PARTIAL | 실제 사업자별 인증·상세 스키마·이미지·임베딩·청구 미검증. 자동 가격 동기화, 임의 프로토콜 및 유료 병렬 실행 미지원 |
| 26–27 설정 | PASS | [처음 등록하기](USER_GUIDE_KO.md)와 [연결 순서](CLOUD_AI_INTEGRATION.md). 공식 클라이언트 설치 불필요 |
| 28 다음 연결 | PASS | 공통 요청과 구조화 결과, 개별 승인, 비용 예약, 선택 모델, 프로젝트별 적용 이력 재사용 가능 |

실행 명령은 npm run typecheck, npm run lint, vitest run tests/unit/{cloud,ai,ollama,history}.test.ts(각 파일 지정), npm run build, playwright test external.spec.ts ai.spec.ts 및 npm run dev. 결과와 제한은 이 범위에 적용한다.

### 22–24 실제 앱 실행과 수정

Electron 시나리오 3개 중 음성·개인정보와 격리 모의 서버 2개는 첫 실행에서 통과했다. 실제 Ollama 회귀 테스트에서 3,072토큰 소진으로 완성 승인이 차단됐다. 로컬 테스트의 출력 한도와 대기 시간을 늘리고 동일한 한국어 요청을 재실행했다. 4,113개 출력 토큰(내부 추론 포함)으로 승인, Undo/Redo, 저장, 재시작 복원 검사를 통과했다. 최종 개별 결과는 3건 PASS, 미해결 실패 0건이다. 앱 기본 한도는 유지했다. 내부 추론이 긴 모델은 출력과 문맥 한도를 함께 조정한다.

## 신규 파일

- `src/shared/ai/cloud.ts`
- `src/main/ai/cloud/actions.ts`
- `src/main/ai/cloud/catalog.ts`
- `src/main/ai/cloud/ledger.ts`
- `src/main/ai/cloud/network.ts`
- `src/main/ai/cloud/provider.ts`
- `src/main/ai/cloud/requests.ts`
- `src/main/ai/cloud/response.ts`
- `src/main/ai/cloud/vault.ts`
- `src/renderer/src/ai/Budget.tsx`
- `src/renderer/src/ai/Cloud.tsx`
- `src/renderer/src/ai/Compare.tsx`
- `src/renderer/src/ai/Consent.tsx`
- `tests/e2e/external.spec.ts`
- `tests/unit/cloud.test.ts`
- `docs/AI_COST_MANAGEMENT.md`
- `docs/AI_MODEL_ROUTING.md`
- `docs/AI_PRIVACY_CONTROL.md`
- `docs/AI_WORKFLOW.md`
- `docs/ANTHROPIC_PROVIDER.md`
- `docs/API_KEY_SECURITY.md`
- `docs/CLOUD_AI_INTEGRATION.md`
- `docs/CLOUD_AI_TEST_REPORT.md`
- `docs/CUSTOM_AI_PROVIDER.md`
- `docs/GEMINI_PROVIDER.md`
- `docs/MULTI_AI_COMPARISON.md`
- `docs/OPENAI_PROVIDER.md`

## 수정 파일

- `README.md`
- `src/main/ai/engine.ts`
- `src/main/ai/registry.ts`
- `src/main/ai/security.ts`
- `src/main/ai/service.ts`
- `src/renderer/src/App.tsx`
- `src/shared/ai/config.ts`
- `src/shared/ai/ipc.ts`
- `src/shared/ai/project.ts`
- `src/shared/ai/tasks.ts`
- `src/main/ai/ollama/client.ts`
- `src/main/ai/ollama/provider.ts`
- `src/renderer/src/ai/ai.css`
- `src/renderer/src/ai/History.tsx`
- `src/renderer/src/ai/Inspector.tsx`
- `src/renderer/src/ai/labels.ts`
- `src/renderer/src/ai/Play.tsx`
- `src/renderer/src/ai/Review.tsx`
- `src/renderer/src/ai/state.ts`
- `src/renderer/src/ai/Workspace.tsx`
- `tests/e2e/localAI.spec.ts`
- `docs/DEVELOPMENT_LOG.md`
- `docs/ROADMAP.md`
- `docs/USER_GUIDE_KO.md`
