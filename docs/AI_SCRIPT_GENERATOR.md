# 34단계 · 유튜브 대본 생성

Ctrl+Alt+A → YouTube Script에서 시작한다. 대본 작업 공간의 나레이션 대본 옆에도 진입 버튼이 있다. 영어 기본 UI와 한국어를 지원한다. 기본 입력은 주제 하나다. 언어와 콘텐츠, 길이, 문체를 바꾸거나 마법사에서 구성안을 먼저 검토한다. 생성은 프로젝트 안의 별도 초안만 바꾼다. 나레이션과 타임라인은 별도의 확인이 필요하다.

- shared/script의 model·outputs가 저장 구조와 생성 응답의 계약이다. AI v1의 선택 필드 writer 안에 v1, draft, versions, profiles, ideas를 저장한다. 기존 프로젝트 파일은 그대로 열고 첫 편집에만 추가한다. 이전 앱에서 다시 저장하면 새 필드가 제거될 수 있으므로 사본을 보관한다.
- templates와 generate가 지시, 후보, 계획, 문단 작업을 만든다. 기존 AI 요청을 통해 실행하고 Zod로 결과를 다시 검사한다. renderer/src/script/produce는 모델을 고정하고 요청별 승인과 취소, 프로젝트 세션과 리비전 검사를 조정한다.
- chapters·timing·review·revise는 배분, 발음 시간, 검토, 수정과 복원을 담당한다. Doc → Chapter → Paragraph → Sentence 순이다. 순서는 배열 인덱스, 상위 식별자는 포함 관계로 정한다.
- 문장의 text가 편집 기준이다. 문단 original은 최초 텍스트다. 현재 문단, 읽기, 표시 자막, 예상 시간, 검토 항목과 화면 정보는 다시 계산한다. 프로젝트에 적용한 TTS 및 자막은 사용자가 재검토할 때까지 유지한다.
- shared/script/files가 내보내기 내용을 준비하고 main/ai/scriptFile이 검증한 대화상자 경로에 저장한다. DOCX와 PDF는 scriptDocuments에서 생성한다. PDF 텍스트 추출은 격리된 렌더러의 전용 워커를 사용한다. Renderer는 파일 경로와 OS 파일 권한을 받지 않는다.

[작업 화면](SCRIPT_WORKSPACE.md) · [실행과 한계](SCRIPT_TEST_REPORT.md)
