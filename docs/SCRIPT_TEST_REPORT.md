# 34단계 · 유튜브 대본 생성 및 제작 검증

2026년 12월 27일, Windows x64. [사용 방법](USER_GUIDE_KO.md#writer34) · [설계와 호환성](AI_SCRIPT_GENERATOR.md) · [한글 화면](../verification/ai/Writer-ko.png) · [로컬 모델 생성 화면](../verification/ai/Writer-local.png)

## 1–7. 구현과 지원 범위

| 항목 | 상태 | 확인한 내용 |
|---|---|---|
| 1 생성 엔진 | PASS | 기존 AI 엔진을 통해 주제, 관련 아이디어, 후보, 계획, 본문, 검토, 선택 수정과 승인 흐름을 연결했다. 12단계 마법사와 전체 생성을 지원한다. 모델 응답을 스키마로 검증하고 수정안과 파일 가져오기는 검토 후 반영한다. |
| 2–3 파일 | PASS | 하단에 34단계 시작 시점과 비교한 목록을 기재했다. 예제와 검증 화면은 별도 경로다. |
| 4 의존성 | PASS | package.json과 package-lock.json에 DOCX 압축용 fflate 0.8.4와 PDF 추출용 pdfjs-dist 6.5.438을 추가했다. PDF 출력은 Electron을 사용한다. [라이선스](../THIRD_PARTY_NOTICES.md) |
| 5 콘텐츠 | PASS | 정보, 경제, 산업, 미래 기술, 직업, 자격증, 순위, 다큐, 과학, 역사, 교육, 자기계발, 투자 교육, 뉴스, 제품 비교, 인물, 이야기, 사례, 쇼츠, 사용자 지정. 유형별 지시와 구성 검증을 지원한다. |
| 6 문체 | PASS | 친근함, 전문가, 다큐, 뉴스, 교육, 대화, 차분함, 감성, 동기부여, 분석, 영화적, 이야기, 유머, 사용자 지정. [문체 14종과 기본 템플릿 10종](SCRIPT_TEMPLATES.md), [구조 12종](STORYTELLING_ENGINE.md)을 제공한다. |
| 7 채널 | PASS | 프로젝트별 프로필, 복제, 갱신과 예시 3종. C에서 균형잡힌 성장 설정을 사용했다. [저장 범위](CHANNEL_PROFILES.md) |

## 8–14. 실제 로컬 모델로 생성한 한국어 대본

**PASS**. 사용자 승인으로 설치한 Ollama의 qwen3:4b를 루프백에서 실행했다. 세 편 모두 제목 5개와 도입부 3개를 생성했다. 각 파일의 버전에 검토 전 원고가 있다. 표의 교정본은 초안 생성 후 별도로 다시 쓴 원고다. 전기 안전과 자격 조건의 단정, 불명확한 기술 예시와 반복을 줄이고 장면 메모도 보완했다. 자동 생성의 길이와 품질은 원문 열에서 확인할 수 있다.

| 테스트와 프로젝트 | 목표와 챕터 합계 | 원문 예상 | 교정본 예상 | 실측 음성 | 교정본 글자 / 문장 / 문단 / 챕터 |
|---|---|---|---|---|---|
| 11 [A 직업 비교](../test-output/Script34-production/A.barastudio) | 15:00 / 900초 | 15:07.53 | 14:44.68 | NOT TESTED | 4,941 / 96 / 19 / 9 |
| 12 [B 기술 다큐](../test-output/Script34-production/B.barastudio) | 20:00 / 1,200초 | 20:58.66 | 19:59.62 | NOT TESTED | 6,834 / 156 / 25 / 9 |
| 13 [C 균형잡힌 성장](../test-output/Script34-production/C.barastudio) | 9:22 / 562초 | 7:46.22 | 10:02.39 | 9:11.86 교정본 | 3,819 / 90 / 12 / 8 |

- A는 40~50대 초보 시청자를 대상으로 전기설비·산업안전·공조냉동·에너지관리·배관 및 용접을 비교했다. 객관적 순위를 부여하지 않았다. 14번 부분 재생성에서 전기설비만 달라졌고 나머지 8개 챕터는 그대로였다. 버전에 전기설비 재생성 결과도 보존했다.
- B는 인공지능·로봇 자동화·반도체·양자컴퓨팅·미래 항공 모빌리티 순서다. 본문 생성 중 테스트 코드가 소개 뒤에 의도적으로 작업을 끊었다. 저장 파일을 다시 읽고 남은 문단 생성을 완료했다. [장문 처리](LONG_FORM_SCRIPT.md)
- C는 30~50대 시청자를 대상으로 시간 사용·비교·기록·휴식을 각각 115초로 배분했다. 도입·소개·요약·마무리에 102초를 배정했다. 제목 후보 중 숫자와 본문 주제 수가 맞지 않는 문구가 있어 교정본에는 다른 제목을 사용했다.
- 10번 한국어 시간 계산은 [발음과 휴지에 따른 추정](SCRIPT_DURATION_ESTIMATOR.md)이다. 원문은 초당 발화 단위 4.8, 교정본은 A 4.25, B 4.35, C 4.8로 설정했다. A와 B는 말하는 속도를 별도로 가정했다. 세 편의 실제 녹음 길이가 모두 목표에 맞는다고 판단할 수 없다.

## 15–21. 검토, 음성, 프로젝트와 파일

| 항목 | 상태 | 결과 |
|---|---|---|
| 15 품질 분석 | PARTIAL | 분량과 중복, 숫자·날짜·금액 차이, 표현과 용어를 점검했다. C의 정확한 중복 검출이 1건에서 0건으로 바뀌었다. 의미가 비슷한 반복, 현실성, 말투의 일관성은 직접 검토했다. |
| 16 사실 검토 추출 | PASS | 원문 → 교정본의 검토 후보는 A 89 → 22건, B 99 → 25건, C 24 → 6건이다. [후보](SCRIPT_FACT_REVIEW.md)는 확인할 문장과 범주다. 오류 개수나 확인된 사실 수로 해석하면 안 된다. |
| 17 시각 자료 | PASS | A 19개, B 25개, C 12개 문단에 대한 화면과 검색 제안을 확인했다. 교정본의 검색어와 화면 지시도 직접 정리했다. 영상·이미지를 검색하거나 구매하지 않았다. |
| 18 나레이션 | PASS | Electron에서 미승인 전송 차단과 승인 후 원문 전달을 확인했다. C의 메모리 사본을 승인 상태로 만들어 실제 테이크로 배치 계획을 적용했다. 음성 클립 90개와 자막 90개가 문단에 연결됐다. [사용 방법](SCRIPT_NARRATION_INTEGRATION.md) |
| 19 시간 일치 | PARTIAL | 교정본의 실제 음성은 목표 대비 −10.14초(−1.80%)로 ±5% 이내였다. 합성 전 예상치는 실측보다 50.53초 길었다. |
| 20 저장·복원 | PASS | 프로젝트 세 편을 파일로 인코딩한 뒤 다시 열어 문서와 버전을 확인했다. [A](../verification/ai/Writer-A.png), [B](../verification/ai/Writer-B.png), [C](../verification/ai/Writer-C.png)를 실제 Electron에서 열었다. 프로젝트는 모두 미승인 초안이다. 예제 타임라인에 배치 결과를 쓰지 않았다. |
| 21 내보내기 | PASS | 예제별 TXT, JSON, Markdown, CSV와 나레이션 전용 TXT를 디스크에 저장했다. JSON, Markdown, CSV는 다시 읽어 나레이션 일치도 검사했다. 별도 Electron 테스트로 한글 DOCX·PDF 입출력과 JSON 저장을 확인했다. 서식 보존 및 스캔 OCR은 제외한다. |

C에서 Windows 한국어 음성 Heami로 발음 교정을 적용해 합성했다. [원문 WAV](../test-output/Script34-production/Exports/Growth.wav)는 75문장 436.853초(7분 16.85초)였다. 내용을 확장하고 반복을 다듬은 [교정본 WAV](../test-output/Script34-production/Exports/Growth-edited.wav)는 90문장 551.861초였다. FFprobe가 48 kHz 모노, 551.861063초로 확인했다. 나레이션 시간은 합성 파일과 문장 간 간격을 기준으로 한다.

[예제 파일](../test-output/Script34-production/Exports) · [A 수치](../test-output/Script34-production/Reports/A.json) · [B 수치](../test-output/Script34-production/Reports/B.json) · [C 수치](../test-output/Script34-production/Reports/C.json). test-output은 이 PC의 로컬 시험 산출물이다. 장기 보관하려면 같은 이름의 시험을 재실행하기 전에 프로젝트와 Speech 하위 폴더를 함께 복사한다.

## 22–25. 실행 근거와 수정 결과

| 검증 | 상태 | 실행 범위 |
|---|---|---|
| 22 실제 모델 | PASS | tests/scriptLive.test.ts에서 테스트 공급자를 제거하고 Ollama를 등록했다. A 24회, B 27회, C 17회 완료 응답을 기록했다. 세 편과 부분 재생성을 묶은 시험 1건 통과, 221.48초. 별도로 앱에서 1분짜리 독서 주제를 생성했다. |
| 23 고정 입력과 모의 응답 | PASS | tests/unit/writer.test.ts에서 콘텐츠 규칙, 발음, 잠금, 저장, 분할, 실패·취소, 권한, 잘못된 응답, 입출력, 수정안과 60분 구성안 분할을 검사했다. 편집 원고 3개는 tests/fixtures에 별도 보관한다. [외부 API 모의 검증](CLOUD_AI_TEST_REPORT.md)과 실제 로컬 시험을 구분했다. |
| 24 전체 회귀 | PASS | npm test -- --maxWorkers=1 실행 당시 40개 파일 2,229건 통과, 0건 실패, 1건 건너뜀. 이 PC에서 실행 검사에 실패한 H.264 QSV 경로는 제외했다. |
| 24 수정 후 검사 | PASS | 이후 수치 거부와 구성안 분할 시험을 추가하고 대본, AI, 외부 공급자, Ollama, 이력, 프로젝트, 발음, 음성, 동기화, 타임라인, 자막 11개 파일을 재검사했다. 1,055건 통과, 0건 실패. 전체 검사와 중복되므로 합산하지 않았다. |
| 24 실제 파일 | PASS | tests/scriptVoice.test.ts 원문·편집본 각각 1건, tests/scriptPack.test.ts 프로젝트 3건 통과, 실패 0건. 음성, 자막과 클립 연결, 원본 보존을 확인했다. |
| 24 Electron | PASS | Playwright로 writer.spec.ts와 writerFiles.spec.ts의 4개 시나리오 통과, 실패 0건. 이후 검토 중 주제 변경 시 오래된 가져오기 결과를 거부하고 새 결과만 적용하는 검사를 추가해 해당 시나리오 1건 재통과. |
| 24 정적 검사와 실행 | PASS | npm run typecheck, npm run lint, npm run build와 격리 프로필 npm run dev 시작을 확인했다. 제품 빌드로 영어와 한국어 화면을 검사했다. 최종 테스트 변경 뒤 타입과 린트를 재확인했다. |

자동화 요구 1–37, 40–52 및 56, 58–60은 대본 단위·프로젝트·실제 모델 시험에 분산돼 있다. 38–40은 실행 취소, 다시 실행, 한글 조합 이벤트와 재열기를 앱에서 검사했다. 53–55는 기존 cloud, ai, ollama와 대본의 로컬 전용 정책 검사에 포함한다. 57은 프로젝트 변경 뒤 수정안 적용 거부를 Electron에서 검사했다. 실제 한글 입력기 기기별 시험과 모델 실행 중 동시 프로젝트 전환은 미검증이다.

**25 · 수정 후 재검사 PASS**

- 고정한 챕터 때문에 나머지 배분이 1초 이동하던 문제를 누적 반올림 경계 보존으로 수정했다.
- 실행 중인 모델의 기존 메모리를 다시 요구하던 문제를 수정했다. 충분한 문맥이 이미 로드된 경우를 구분하며 사용자 한도는 유지한다.
- 제목과 도입부 개수가 모자라던 응답을 보완하고, 긴 계획을 다섯 챕터 단위로 나눴다. 일부 근거 없는 백분율과 금액이 생성·수정안에 들어가는 것을 막고 검토 범주를 보강했다. 모든 잘못된 진술을 거르는 기능은 아니다.
- 음성 폴더 확인창에서 프로젝트 재열기 시험이 대기했다. 격리된 테스트에서 지정한 예제 폴더의 확인창만 처리하고 실제 앱의 권한 확인은 유지했다. 테스트 대화상자 함수의 타입 오류도 수정했다.

## 26–29. 한계와 사용법

- **26 PARTIAL**. 자동 분량 조정은 한 차례 수정안을 만든다. 기본값으로 실행한 C 초안은 목표 범위를 벗어났다. 어조, 반복, 통계와 안전·기술 관련 진술은 직접 확인해야 한다. 사용자가 승인하기 전에는 기존 음성·자막·타임라인을 자동으로 갱신하지 않는다.
- **27 NOT TESTED**. 실제 유료 공급자, 모든 유형·문체 조합, 60분 전체 모델 생성, 전체 과거 UI 시나리오, 물리적인 입력기별 동작은 이번 시험 범위에 포함하지 않았다. **BLOCKED**는 이 PC의 QSV 실행 경로에 해당한다. 재검사한 대본 경로에서 남은 **FAIL**은 없다.
- **28 PASS**. START_BARA_STUDIO.bat 실행 → 프로젝트 열기 → Ctrl+Alt+A → 유튜브 대본 → 주제와 길이 → 로컬 모델 → 전체 생성 → 후보·분석·사실 검토 → 승인 및 저장 → 나레이션. [처음 사용하는 방법](USER_GUIDE_KO.md#writer34), [작업 화면](SCRIPT_WORKSPACE.md), [버전 복원](SCRIPT_VERSION_CONTROL.md).
- **29 PASS**. 문장과 검토 항목에서 출처 ID와 위치, 기준일을 참조할 수 있다. 35단계가 사용할 자료 연결 구조를 준비했다. 웹 자료 수집과 원문 대조는 현재 실행하지 않는다.

## 변경 범위

커밋 이력이 없어 작업 직전 파일 목록과 수정 시각을 기준으로 경로를 비교했다. 아래 소스·시험·문서 목록 외에 루트의 `package.json`과 `package-lock.json`을 수정했다. 화면 기록은 verification/ai/Writer*.png, 대본과 음성은 test-output/Script34-production에 있다.

## 신규 파일

- `src/main/ai/scriptDocuments.ts`
- `src/main/ai/scriptFile.ts`
- `src/shared/script/bridge.ts`
- `src/shared/script/chapters.ts`
- `src/shared/script/files.ts`
- `src/shared/script/generate.ts`
- `src/shared/script/links.ts`
- `src/shared/script/model.ts`
- `src/shared/script/outputs.ts`
- `src/shared/script/review.ts`
- `src/shared/script/revise.ts`
- `src/shared/script/templates.ts`
- `src/shared/script/timing.ts`
- `src/renderer/src/script/Editor.tsx`
- `src/renderer/src/script/Files.tsx`
- `src/renderer/src/script/produce.ts`
- `src/renderer/src/script/readDocument.ts`
- `src/renderer/src/script/Review.tsx`
- `src/renderer/src/script/session.ts`
- `src/renderer/src/script/Settings.tsx`
- `src/renderer/src/script/writer.css`
- `src/renderer/src/script/Writer.tsx`
- `tests/scriptLive.test.ts`
- `tests/scriptPack.test.ts`
- `tests/scriptVoice.test.ts`
- `tests/e2e/writer.spec.ts`
- `tests/e2e/writerFiles.spec.ts`
- `tests/fixtures/editorialA.ts`
- `tests/fixtures/editorialB.ts`
- `tests/fixtures/growthEdited.ts`
- `tests/unit/writer.test.ts`
- `docs/AI_SCRIPT_GENERATOR.md`
- `docs/CHANNEL_PROFILES.md`
- `docs/LONG_FORM_SCRIPT.md`
- `docs/SCRIPT_DURATION_ESTIMATOR.md`
- `docs/SCRIPT_FACT_REVIEW.md`
- `docs/SCRIPT_NARRATION_INTEGRATION.md`
- `docs/SCRIPT_TEMPLATES.md`
- `docs/SCRIPT_TEST_REPORT.md`
- `docs/SCRIPT_VERSION_CONTROL.md`
- `docs/SCRIPT_WORKSPACE.md`
- `docs/STORYTELLING_ENGINE.md`

## 수정 파일

- `THIRD_PARTY_NOTICES.md`
- `README.md`
- `src/main/ai/service.ts`
- `src/shared/ai/ipc.ts`
- `src/shared/ai/models.ts`
- `src/shared/ai/output.ts`
- `src/shared/ai/project.ts`
- `src/shared/ai/tasks.ts`
- `src/shared/tts/plan.ts`
- `src/renderer/src/ai/state.ts`
- `src/renderer/src/ai/Workspace.tsx`
- `src/renderer/src/tts/Workspace.tsx`
- `docs/DEVELOPMENT_LOG.md`
- `docs/ROADMAP.md`
- `docs/SHORTCUTS.md`
- `docs/USER_GUIDE_KO.md`
