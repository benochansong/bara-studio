# 35단계 · 자료 조사 엔진 검증 결과

2026-12-27 · Windows x64. 대본과 음성, 이전 프로젝트와의 호환성을 유지하도록 기존 AI 서비스, 모델 레지스트리, 대본 편집기, 파일 저장과 제목 클립을 사용했다. [처음 사용하는 방법](USER_GUIDE_KO.md#research35).

## 기능별 결과

| 번호 | 상태 | 확인한 범위 |
|---|---|---|
| 1–3 조사 엔진·파일 | PASS | 여러 주제와 검색 기록, 출처·근거·메모와 대본, 사용자 검토와 내보내기를 연결했다. 변경 목록은 아래에 있다. |
| 4 의존성 | PASS | parse5 7.3.0과 하위 의존성. 기존 pdfjs-dist, fflate, Windows OCR 재사용. |
| 5–6 검색 및 인터넷 실행 | PASS | 실제 읽기 전용 시험에서 영어 공개 질의로 Wikipedia 4건, Crossref 4건, 세계은행 지표 코드 조회 1건. 별도 [공식 문서 및 설정](SEARCH_PROVIDERS.md). 결과 제목과 설명은 원문 확인 전 상태다. |
| 7 기관 디렉터리 | PARTIAL | [국내 20곳·해외 17곳](SOURCE_MANAGEMENT.md)과 도메인 필터, 이용 안내. 개별 API 인증 여부와 모든 자료의 이용 조건은 일괄 확인하지 않았다. |
| 8 웹 원문 | PASS | Q-Net 6쪽, NIST와 IBM 각 1쪽에서 정적 본문 추출. 자바스크립트·로그인·구독 페이지의 미표시 정보는 수집하지 않았다. |
| 9 PDF | PARTIAL | 한글 보고서 2쪽의 본문, 원본 표시, 다음 쪽 이동을 Electron에서 확인했다. 원문 위의 좌표 강조와 전체 쪽 썸네일은 미구현이다. |
| 10 OCR | PARTIAL | Windows 한국어 OCR로 보고서에서 한국어를 읽었다. 영어 언어팩과 표 영역 지정은 검증하지 못했다. 수치, 원본과 교정을 분리한다. |
| 11 통계 | PARTIAL | CSV·JSON·HTML 표, 결측값·퍼센트포인트·원화·영문 배수, 승인 전 그래프 전달 거부 확인. 복잡한 PDF 표는 원문 대조가 필요하다. |
| 12 지식 자료실 | PASS | 등록과 재연결, 현재 열어 둔 자료의 메모리 색인, 한국어 검색, 페이지·문자 범위, 자료 지문과 버전 관리. |
| 13 RAG | PARTIAL | 실제 키워드 검색과 발췌 근거 요약. 임베딩은 고정 벡터로 정렬·모델 변경 거부 시험. 설치된 qwen3:4b는 임베딩 미지원으로 해당 모델 실호출 BLOCKED. |
| 14 요약 | PASS | 로컬 모델이 영문 발췌를 한국어로 요약했다. 미검증 모델 출력과 별도 교정 문장에 서로 다른 작성자를 기록했다. |
| 15–18 사실 검토 | PASS | 가상 자료에서 금액·연도·통계 종류가 서로 다른 것을 확인했다. 문장별 근거, 원문 위치와 버전, 잘못된 인용 거부 및 대본 변경 후 재검토 확인. |
| 19 화면 출처 | PASS | 기존 제목 렌더 엔진으로 [120프레임 MP4](../test-output/BARA_CITATION_35/Exports/Source35.mp4)를 출력하고 [한글 크레딧](../verification/ai/Citation35.png)을 확인했다. 시간 겹침만 감지한다. |
| 20 설명란 | PASS | 선택 공개, 공개 URL 제한, 사용 자료 필터, [예제 A 목록](../test-output/Research35/A-sources.txt) 확인. 자동 게시는 하지 않는다. |
| 21 보고서 | PASS | 16개 구역, TXT·Markdown·JSON·CSV·PDF·DOCX 지원. 실제 한글 PDF와 DOCX를 다시 가져왔다. [PDF 화면](../verification/ai/ResearchPDF.png). 표는 행별 텍스트다. |

## 22. 실제 공개 자료

- [A 프로젝트](../test-output/Research35/A.barastudio) · [조사 보고서](../test-output/Research35/A.md). [Q-Net 전기기능사](https://www.q-net.or.kr/crf005.do?id=crf00503&jmCd=7780) 등 6종의 종목명과 시행기관을 추출했다. 배관과 용접을 별도로 다뤘다. 15분은 구성안의 배정 합계다. 6문장에 연결한 원문의 범위를 넘는 내용이나 임금 수치는 작성하지 않았다. 업무·응시 조건·교육·근무·안전과 공개 임금 통계 추가 조사는 PARTIAL.
- [B 프로젝트](../test-output/Research35/B.barastudio) · [조사 보고서](../test-output/Research35/B.md). [NIST 과학 해설](https://www.nist.gov/quantum-information-science/quantum-computing-explained)과 [IBM 자체 발표](https://www.ibm.com/quantum/blog/darpa-stage-c)로 만든 한국어 검토용 초안이다. 별도 재무 공시·계약·최신 성과는 검증하지 않았다. 원문의 일부를 검토한 결과다.

## 23–24. 가상 자료와 보호 경계

[C 프로젝트](../test-output/Research35/C.barastudio)와 [가상 자료 보고서](../test-output/Research35/C.md)는 실제 임금과 무관하다. 테스트 전용 TXT 세 파일을 생성하고 읽었다. 2026년 평균 4,500만 원이라는 가상 문장에 대해 각각 2025년 기준, 5,000만 원, 중앙값 차이를 검출하고 원문을 연결했다. [비교 화면](../verification/ai/Research.png).

로컬 전용 모드의 외부 요청 거부, 주소와 자격 증명 제한, 미승인 자료의 공개 목록 제외를 검사했다. [기존 전송 승인](CLOUD_AI_TEST_REPORT.md)을 재사용한다. 외부 AI에 비공개 문서를 보내거나 유료 검색 API를 실행하지 않았다.

예제에서 메타데이터와 짧은 발췌는 프로젝트 자체에 보관된다. 원문을 다시 보려면 조사 화면 → 자료 복구에서 test-output/Research35/Library 폴더의 A.json, B.json 또는 C.json을 선택한 뒤 해당 자료를 연다. 전송과 백업은 [자료실 안내](LOCAL_KNOWLEDGE_BASE.md)를 따른다.

## 25–31. 시험 방법과 제한 사항

- 25 · 독립 실행한 연구 단위 시험 41건 통과. 합성 메타데이터 500건(웹)·100건(PDF), 12,000구간, 별도 10,000행 CSV, 가상 주장 1,000건과 2,000회 위치 검사를 수행했다. 생성 및 색인 82.14 ms, 질의 4.36 ms, 전체 95.54 ms, 해당 구간 힙 차이 +7,537,640바이트. PDF 100개 전체 해석이나 2,000개 연결을 동시에 저장한 시험이 아니므로 대량 처리 결과는 PARTIAL이다. 이 PC의 단일 실행값이다.
- 25 · tests/researchLive.test.ts 실제 검색·원문 검사 1건 통과. tests/researchDemo.test.ts 제작 3건과 렌더 1건 통과. 발췌와 교정 문장을 개선한 뒤 B를 다시 실행했다. tests/e2e/research.spec.ts에서 로컬 전용 차단, CSV·TXT 등록, 비교, DOCX·PDF 출력과 두 쪽 이동, 한국어 OCR을 검사했다. typecheck, lint, build와 분리 프로필 npm run dev 시작 PASS.
- 26 · 엄격한 검색 결과 스키마에 불필요한 공급자 필드가 들어가 결과가 누락되던 문제, Q-Net의 form 내부 본문 누락과 본문 밖의 손상 문자, PDF 인쇄 주소 노출과 첫 화면 그리기 경합, Windows OCR 표준 입력, 테스트용 벡터 개수 불일치를 수정했다. 재실행을 통해 확인했다.
- 27 · PARTIAL. 일반 사실 판별, 허위 인물·기관·발언 판정, 다단 PDF·병합 셀, 세밀한 OCR 신뢰도, 영구 벡터 인덱스, 자료가 없는 부분의 자동 조사, 자동 통화 변환은 제공하지 않는다. 원문 한도에서 검토한 문단과 수치를 비교한다. 증거 연결과 요약은 사람의 검토를 대체하지 않는다. RSS·사용자 설정 서버·유료 Brave 실호출 및 XLSX·HWPX의 실제 복잡한 서식은 NOT TESTED.
- 28–29 · 이 PC에서 한국어 OCR과 로컬 요약에 추가 다운로드는 필요하지 않다. 영어 OCR은 해당 Windows 언어팩, 벡터 검색은 별도의 호환 모델이 필요하다. Brave는 사용자 키가 필요하다. 실제 유료 호출 0회.
- 30–31 · [실행 및 메뉴](USER_GUIDE_KO.md#research35)와 [저장 구조 및 다음 단계](AI_RESEARCH_ENGINE.md). 시험용 파일은 test-output/Research35, test-output/BARA_CITATION_35와 verification/ai에 있다. 의존성 변경은 package.json과 package-lock.json에도 반영했다. 아래 목록은 35단계 시작 전에 기록한 수정 시각과 비교한 소스·검사·문서 경로다.

### 회귀 결과

전체 npm test -- --maxWorkers=2는 2,271건 통과, 기존 가변 프레임 검사 1건 실패(기본 5초 시간 초과), 하드웨어 QSV 1건 제외였다. 실패한 VFR 항목은 같은 검사와 시간 제한으로 단독 재실행해 PASS를 확인했다. 전체 동시 실행의 시간 여유는 제한적이다. Playwright의 첫 재실행에서 대본 편집기 준비 대기가 시간 초과됐다. 빌드 완료 후 research.spec.ts와 writer.spec.ts를 다시 실행해 3건 통과, 0건 실패를 확인했다. 테스트 조건이나 기존 검사 파일을 변경하지 않았다.

## 신규 파일

- `src/main/research/network.ts`
- `src/main/research/ocr.ts`
- `src/main/research/providers.ts`
- `src/main/research/service.ts`
- `src/main/research/storage.ts`
- `src/shared/research/directory.ts`
- `src/shared/research/documents.ts`
- `src/shared/research/evidence.ts`
- `src/shared/research/html.ts`
- `src/shared/research/ipc.ts`
- `src/shared/research/model.ts`
- `src/shared/research/numbers.ts`
- `src/shared/research/publish.ts`
- `src/shared/research/retrieve.ts`
- `src/renderer/src/research/assist.ts`
- `src/renderer/src/research/desk.css`
- `src/renderer/src/research/Desk.tsx`
- `src/renderer/src/research/Link.tsx`
- `src/renderer/src/research/office.ts`
- `src/renderer/src/research/parse.ts`
- `src/renderer/src/research/Publish.tsx`
- `src/renderer/src/research/Reader.tsx`
- `src/renderer/src/research/Review.tsx`
- `src/renderer/src/research/Search.tsx`
- `src/renderer/src/research/state.ts`
- `src/renderer/src/research/text.worker.ts`
- `tests/researchDemo.test.ts`
- `tests/researchLive.test.ts`
- `tests/e2e/research.spec.ts`
- `tests/unit/research.test.ts`
- `docs/AI_RESEARCH_ENGINE.md`
- `docs/CITATION_SYSTEM.md`
- `docs/FACT_REVIEW.md`
- `docs/LOCAL_KNOWLEDGE_BASE.md`
- `docs/OCR_DOCUMENTS.md`
- `docs/PDF_RESEARCH.md`
- `docs/RAG_ENGINE.md`
- `docs/RESEARCH_REPORT.md`
- `docs/RESEARCH_TEST_REPORT.md`
- `docs/RESEARCH_WORKSPACE.md`
- `docs/SEARCH_PROVIDERS.md`
- `docs/SOURCE_MANAGEMENT.md`
- `docs/STATISTICS_EXTRACTION.md`

## 수정 파일

- `THIRD_PARTY_NOTICES.md`
- `README.md`
- `src/main/index.ts`
- `src/preload/index.ts`
- `src/shared/bridge.ts`
- `src/main/ai/scriptDocuments.ts`
- `src/main/ai/service.ts`
- `src/shared/ai/ipc.ts`
- `src/shared/ai/output.ts`
- `src/shared/ai/project.ts`
- `src/shared/ai/tasks.ts`
- `src/renderer/src/ai/state.ts`
- `src/renderer/src/ai/Workspace.tsx`
- `src/renderer/src/script/Editor.tsx`
- `src/renderer/src/script/Writer.tsx`
- `docs/DEVELOPMENT_LOG.md`
- `docs/ROADMAP.md`
- `docs/SHORTCUTS.md`
- `docs/USER_GUIDE_KO.md`
