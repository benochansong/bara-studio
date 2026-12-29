# 37 · 이미지 제작용 프롬프트 검증

2026-12-27 Windows x64. PASS는 아래에서 명시한 범위 통과, PARTIAL은 조건부 구현, BLOCKED는 실행 불가, NOT TESTED는 미검증, FAIL은 시험 실패다. 이 보고서의 수량은 **텍스트** 기준이다. 38단계 이미지 결과와 분리한다.

1. **엔진 PASS / PARTIAL** — 스토리보드와 문장·샷·근거를 읽어 한영 조건을 만들고 템플릿 또는 기존 AI 라우터의 구조화된 결과로 조립한다. 자유 문장의 의미 판정은 제한적이다.
2. **생성 파일 PASS** — 아래 신규 목록과 test-output/Visual37의 A·B·C별 .barastudio, .txt, .json, -plan.json, Ollama.json을 참조한다.
3. **수정 파일 PASS** — 아래 목록은 36단계 종료 시점과 파일 변경 시각을 대조한 결과다.
4. **라이브러리 PASS** — 신규 설치 없이 Zod, Zustand, 기존 AI·문서·미디어·프로젝트 모듈을 사용했다.
5. **영문 PASS** — A·B·C에 각각 90·27·150건을 기록했다. 주제와 인물 수, 행동, 공간, 스타일, 구도, 비율과 여백을 결합했다.
6. **한국어 PARTIAL** — 동일한 267건에 한국어도 기록했다. 별도 Qwen 초안에서 무릎이 허리로 바뀌는 등 의미 차이가 있었다. AI·직접 편집 결과는 대조 확인을 거친다.
7. **인물 PASS** — 생성·복제·잠금·삭제 보호·연결·시트 문안·복수 인물 배치와 프로필 JSON을 시험했다.
8. **일관성 PASS / PARTIAL** — A 90건에서 48세 한국인 남성과 안경 등 고정 정보 유지 및 나이·머리 변경 탐지를 검사했다. 인물 프로필 변경 영향 90개 중 4개만 재작성했고 비대상 샷은 원본을 유지했다. 생성 이미지의 얼굴 검증은 범위 밖이다.
9. **의상 PASS** — A의 출근 복장과 실내복을 분리했다. 남색 스웨터와 베이지색 면바지, 소유자·의상 불일치 검사를 포함한다.
10. **장소·소품 PASS** — A 8개 장소, B 산업 공간 5곳, C 10개 장소와 반복 사물 15개를 사용했다.
11. **스타일 PASS** — 67개 프리셋. 사진·유화·3D 조건과 스타일 잠금을 검사했다.
12. **유화 PASS** — A 9분 22초 목표의 90장면 96샷 중 대표 90샷에서 따뜻한 유화와 공통 팔레트, 하단 여백을 검사했다. 유사 장면 제안이 남아 있다.
13. **카메라·빛 PASS** — A에서 샷 크기 9개·조명 2개·표정 7개·행동 11개를 사용했다. 가로·세로·전신 프레이밍을 검사했다.
14. **제외어 PASS** — 공통·샷·스타일 조건을 합쳐 중복을 줄이고 긍정문과의 충돌을 검사했다.
15. **호환성 PARTIAL** — 10개 변환 대상의 텍스트·제외어·파라미터 규칙을 시험했다. 실제 서버 호환성은 [모델별 문서](PROMPT_ADAPTERS.md)와 38단계에서 구분한다.
16. **참조 PASS / NOT TESTED** — 에셋 ID와 역할, 오프라인·누락 검사, 전송 제외를 시험했다. 얼굴 분석, 원본 사진 외부 전송은 하지 않았다.
17. **배치 PASS** — C 20분, 150장면·150샷, 인물 3명, 9개 날씨, 공통 3D 화풍. 선택한 10개 재생성 후 나머지 140개를 유지했다.
18. **실제 AI PASS / PARTIAL** — 별도 로컬 qwen3:4b 요청 3회로 한영 구성 요소 3쌍을 생성했다. 공통 조건과 합친 초안이며 최종 승인 전이다. 반복 개발 실행은 합산하지 않았다.
19. **템플릿 PASS** — 고유 초안 267건과 부분 재작성 14건. B는 127장면·131샷에서 정지 화면 22개와 기술 도해 5개를 설명용 대안으로 구성했다. 실사 필수 1개 제외, 27건 모두 기술·대안 검토가 남는다.
20. **중단·재개 PASS** — C 37건 뒤 중단, 나머지 113건 재개. 실패와 재시도는 별도 단위 테스트로 확인했다.
21. **버전 PASS** — 수동 수정 보존, 이전 버전 복구, 잠금, Electron에서 실행 취소와 다시 실행을 검사했다.
22. **내보내기 PASS / PARTIAL** — 전체 한영 JSON 재가져오기와 TXT·CSV 출력, 한글 경로 JSON 저장을 확인했다. ZIP·DOCX·XLSX·PDF·Markdown 출력은 기존 경로를 확장했으며 모든 옵션 조합을 실기기로 확인하지 않았다.
23. **제작 계획 PASS** — 267건의 계획을 만들었다. 비용은 미확인, 별도 승인 전이다. 37단계 이미지 생성 수는 0이다.
24. **성능 PASS** — 독립 시험에서 150장면·300샷·500버전·인물 20명·장소 50개·참조 ID 100개를 처리하고 저장·복원하는 데 324ms, 2,575,112바이트였다. 1,000문서·3,000버전·10,000개 참조 연결은 메모리에서 구성·파싱·검색까지 267ms였다. 복제한 테스트 레코드 기준이며 실모델·디스크·UI 처리량은 별도다.
25. **저장 PASS** — A·B·C 프로젝트 인코딩과 복원, Electron 별도 프로필 재실행 및 한국어 변경을 확인했다. [호환성 안내](VISUAL_PROMPT_ENGINE.md)를 참조한다.

26. **자동화 PASS / FAIL** — 전용 66건, 제작 시연 4건, 격리 Electron 5건(자료·스토리보드·문안·대본·로컬 모델), 문안 UI 재검사 1건 통과. 전체 npm test -- --maxWorkers=2는 2,402건 통과·1건 실패·1건 건너뜀. engineGuards의 실제 VFR 검사가 5초를 넘겼고 당시 단독 재실행도 초과했다. 시험 조건을 바꾸지 않았다. 타입·ESLint·빌드·격리 개발 실행은 통과했다.
27. **수정 PASS** — 한글 항목에 들어간 영문 거부, AI 의미 검토 필수화, 수동 조건 변경 추적, 버전의 연출 정보 보존, 입력 병합, 샷 길이 합산 테스트 데이터와 대형 프로젝트 JSON 크기를 수정했다.
28. **잔여 PARTIAL** — 자유 문장의 내용 및 시각적 일관성은 사람이 판단한다. 유사도는 문자열과 주요 조건 중심이다. 검사는 동기식이며 복잡한 문서에서는 입력 지연 가능성이 있다.
29. **환경 NOT TESTED** — 실제 유료 이미지 호출·외부 이미지 전송·과금 실측은 하지 않았다. 로컬 모델이 한국어 표현을 잘못 번역하는 경우가 있다.
30. **사용 PASS** — npm run dev → AI Director → Storyboard 적용 → Visual Prompts → Generate → Confirm writing. [한국어 단계별 안내](USER_GUIDE_KO.md)를 참조한다.
31. **다음 단계 PASS** — [계획](IMAGE_GENERATION_PLAN.md)에 공급자와 모델, 버전과 연결, 설정, 비용과 승인 여부를 전달한다. 실제 파일이 생길 때까지 대기 상태로 둔다.

## 신규 파일

- `src/main/visualPrompt/archive.ts`
- `src/shared/visualPrompt/adapter.ts`
- `src/shared/visualPrompt/batch.ts`
- `src/shared/visualPrompt/compiler.ts`
- `src/shared/visualPrompt/direction.ts`
- `src/shared/visualPrompt/files.ts`
- `src/shared/visualPrompt/model.ts`
- `src/shared/visualPrompt/presets.ts`
- `src/shared/visualPrompt/profiles.ts`
- `src/shared/visualPrompt/styles.ts`
- `src/shared/visualPrompt/validate.ts`
- `src/renderer/src/visualPrompt/Editor.tsx`
- `src/renderer/src/visualPrompt/Production.tsx`
- `src/renderer/src/visualPrompt/Profiles.tsx`
- `src/renderer/src/visualPrompt/state.ts`
- `src/renderer/src/visualPrompt/ui.tsx`
- `src/renderer/src/visualPrompt/visual.css`
- `src/renderer/src/visualPrompt/Workspace.tsx`
- `tests/visualDemo.test.ts`
- `tests/e2e/visualPrompts.spec.ts`
- `tests/unit/visualPrompt.test.ts`
- `docs/BATCH_PROMPT_GENERATION.md`
- `docs/CAMERA_COMPOSITION.md`
- `docs/CHARACTER_CONSISTENCY.md`
- `docs/CHARACTER_LIBRARY.md`
- `docs/CINEMATIC_LIGHTING.md`
- `docs/COSTUME_MANAGEMENT.md`
- `docs/IMAGE_GENERATION_PLAN.md`
- `docs/LOCATION_CONSISTENCY.md`
- `docs/OIL_PAINTING_STYLE.md`
- `docs/PROMPT_ADAPTERS.md`
- `docs/REFERENCE_IMAGES.md`
- `docs/VISUAL_PROMPT_ENGINE.md`
- `docs/VISUAL_PROMPT_TEST_REPORT.md`
- `docs/VISUAL_PROMPT_WORKSPACE.md`
- `docs/VISUAL_STYLE_LIBRARY.md`

## 수정 파일

- `README.md`
- `src/main/services/files.ts`
- `src/main/storyboard/files.ts`
- `src/shared/ai/output.ts`
- `src/shared/ai/project.ts`
- `src/shared/ai/tasks.ts`
- `src/shared/storyboard/files.ts`
- `src/renderer/src/ai/state.ts`
- `src/renderer/src/ai/Workspace.tsx`
- `src/renderer/src/features/commands.ts`
- `src/renderer/src/storyboard/Workspace.tsx`
- `docs/DEVELOPMENT_LOG.md`
- `docs/ROADMAP.md`
- `docs/SHORTCUTS.md`
- `docs/USER_GUIDE_KO.md`

### 후속 회귀 확인

38단계에서 같은 테스트 조건으로 전체 단위 회귀를 두 번 실행한 결과 기존 VFR 테스트를 포함해 두 번 모두 실패가 없었다. 37단계 당시의 시간 초과 기록은 유지한다.
