# 32 · Ollama 실제 통합 검증

## 환경과 결과

| 구분 | 판정 | 근거 |
| --- | --- | --- |
| 설치와 서버 | PASS | 공식 Windows x64 0.40.26 ZIP, 배포 체크섬 및 Ollama Inc. 서명 확인. 프로젝트 전용 .tools에 설치. 새 npm·Python 패키지 없음. 127.0.0.1 전용 서버로 실행 |
| 모델 탐색 | PASS | qwen3:4b 한 개, GGUF 4.0B Q4_K_M, Apache 2.0. 서버 보고 기능은 completion, tools, thinking. 설치 파일과 모델 정보 확인 |
| 한국어 대화 | PASS | 요청 A에서 다섯 문장, 입력 89·출력 1,839토큰, 응답 21.152초, 표시 이벤트 24회, 생성 구간 88.6토큰/초. 출력 수는 추론 토큰을 포함할 수 있음 |
| 한국어 초안 | PASS | Intro.json, 17.920초, 입력 110·출력 1,495토큰. 연봉 수치 없이 직종 다섯 개를 제안. 실제 나레이션 30초 일치 여부는 미측정 |
| 검토와 복원 | PASS | 별도 Electron 프로젝트에서 실제 요청 후 원본 보존, 승인·실행 취소·다시 실행·저장·앱 재시작·동일 본문 조회 확인. verification/ai/Local-review.png |
| 5장 JSON | PASS | B.json, 9.646초. 인공지능, 로봇 자동화, 반도체 산업, 양자컴퓨팅, 미래 항공 모빌리티 순서와 형식 검증 후 ScenePlan.barastudio에 초안으로 저장. 사실 검증 별도 |
| 긴 입력 | PASS | 3분 원고와 20분 원고, 후자의 절반에 해당하는 약 10분 원고를 1·2·4구간으로 분할, 각 구간 한국어 키워드 생성과 위치 결합. 실제 취소 확인. 미디어 시간의 재측정은 수행하지 않음 |
| 하드웨어 | PASS | 서버 CUDA 로그에서 NVIDIA GeForce RTX 5060 Laptop GPU 확인. 실행 컨텍스트 8,192, ps의 모델 크기와 VRAM 모두 3,867,074,887바이트. RAM과 GPU의 총 사용량을 의미하지 않음 |
| 임베딩·비전 | BLOCKED | 모델이 해당 기능을 보고하지 않아 실모델 호출하지 않음. 단어 일치도 및 벡터 계산은 단위 시험. 이미지 입력은 PNG만 구현 |
| 다운로드·삭제·공유 해제 | PARTIAL | 승인받은 단일 모델을 공식 API로 다운로드. 앱에서 추가 다운로드, 삭제, 공유 해제를 실서버로 시험하지 않음. 전송 잔여시간 추정 미제공 |
| 기타 환경 | NOT TESTED | 다른 CPU 및 AMD·Intel 가속, 실제 서버 강제 종료와 생성 도중 앱 강제 종료, 물리적 네트워크 분리 |
| 로컬 보안 | PASS | 루프백 고정·리디렉션 거부·원격 태그 거부와 메타데이터 재확인. 외부 AI 요청 없음. 서버 차단 설정과 어댑터 검사 적용 |

## 시험과 수정

실제 모델 산출물은 test-output/Ollama32에 저장했다. tests/ollamaLive.test.ts의 실서버 검증 1개 통과. 별도 Vitest 131개 통과, 실패 0개다. 모의 HTTP와 스트림은 tests/unit/ollama.test.ts에서만 사용했다. Electron 실제 생성·복원 시험과 AI 작업실의 영어·한국어 및 음성 시험이 각각 통과했다. 타입·린트·빌드·격리 dev 창 준비를 확인했다.

처음에는 모델의 추론 구간 때문에 결과가 잘렸다. 서버가 보고한 생각 모드 설정을 확인하고 일반 대화에서는 전용 필드를 제외한 최종 본문만 수신했다. 출력 한도와 구조화 입력 처리를 수정했다. 10분과 20분 원고의 공통 구간에서 캐시가 재사용되므로 실제 측정에서는 매 요청을 갱신했다. 원격 주소형 모델 이름 차단과 UI 구문·미사용 변수도 고쳤다.

긴 문서 결합은 구간 누락과 위치를 검사한다. 의미 중복, 인명·회사명 전수 검증과 정확한 시간은 사람의 검토가 필요하다. 재연결은 수동 새로 고침과 로컬 요청의 한정 재시도를 제공한다. 모든 단축키를 임의 키 조합으로 바꾸는 기능은 없다. 외부 제공자는 공통 계약으로 분리해 33번에 연결한다. [실행 가이드](USER_GUIDE_KO.md)와 [공식 문서 및 API](OLLAMA_INTEGRATION.md) 참고.

## 신규 파일

- `src/shared/ai/long.ts`
- `src/shared/ai/ollama.ts`
- `src/main/ai/ollama/client.ts`
- `src/main/ai/ollama/discovery.ts`
- `src/main/ai/ollama/manager.ts`
- `src/main/ai/ollama/optional.ts`
- `src/main/ai/ollama/provider.ts`
- `src/main/ai/ollama/runtime.ts`
- `src/renderer/src/ai/Assistant.tsx`
- `src/renderer/src/ai/Bench.tsx`
- `src/renderer/src/ai/Chat.tsx`
- `src/renderer/src/ai/Local.tsx`
- `src/renderer/src/ai/LocalOptions.tsx`
- `src/renderer/src/ai/writing.ts`
- `tests/ollamaDraft.test.ts`
- `tests/ollamaLive.test.ts`
- `tests/e2e/localAI.spec.ts`
- `tests/unit/ollama.test.ts`
- `docs/LOCAL_AI_PRIVACY.md`
- `docs/OLLAMA_INSTALLATION_KO.md`
- `docs/OLLAMA_INTEGRATION.md`
- `docs/OLLAMA_LOCAL_CHAT.md`
- `docs/OLLAMA_MODEL_MANAGER.md`
- `docs/OLLAMA_PERFORMANCE.md`
- `docs/OLLAMA_STREAMING.md`
- `docs/OLLAMA_STRUCTURED_OUTPUT.md`
- `docs/OLLAMA_TEST_REPORT.md`
- `docs/OLLAMA_TROUBLESHOOTING.md`

## 수정 파일

- `README.md`
- `src/main/ai/engine.ts`
- `src/main/ai/journal.ts`
- `src/main/ai/registry.ts`
- `src/main/ai/security.ts`
- `src/main/ai/service.ts`
- `src/shared/ai/config.ts`
- `src/shared/ai/context.ts`
- `src/shared/ai/ipc.ts`
- `src/shared/ai/models.ts`
- `src/shared/ai/output.ts`
- `src/shared/ai/tasks.ts`
- `src/renderer/src/ai/Inspector.tsx`
- `src/renderer/src/ai/labels.ts`
- `src/renderer/src/ai/Review.tsx`
- `src/renderer/src/ai/Settings.tsx`
- `src/renderer/src/ai/state.ts`
- `src/renderer/src/ai/Workspace.tsx`
- `src/renderer/src/features/commands.ts`
- `src/renderer/src/tts/Workspace.tsx`
- `src/renderer/src/components/media/Library.tsx`
- `tests/e2e/ai.spec.ts`
- `docs/DEVELOPMENT_LOG.md`
- `docs/ROADMAP.md`
- `docs/SHORTCUTS.md`
- `docs/USER_GUIDE_KO.md`
