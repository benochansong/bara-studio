# 35단계 · 자료 조사 엔진

기존 AI 요청, 모델 선택, 비용·전송 승인 및 작업 취소 경로를 사용한다. 메인 프로세스에서 기존 studio:ai 채널과 발신자 검사를 통해 자료 작업을 전달한다. 파일 끌어놓기는 preload가 경로를 알아내고 메인 프로세스의 확인창에서만 이름을 보여준다. src/main/research는 네트워크·자료실·OCR, src/shared/research는 데이터와 분석, src/renderer/src/research는 작업실과 PDF 워커를 담당한다.

프로젝트의 선택 필드 ai.research v1에 여러 조사와 메타데이터, 짧은 발췌, 표 수정 내역, 검토·메모·요약·출처 설정을 둔다. 기존 파일은 변경 없이 열고 첫 조사 때 추가한다. 이전 앱에서 다시 저장하면 새 필드가 사라질 수 있으므로 사본을 권장한다. 전체 원문과 검색 색인은 프로젝트에 넣지 않는다. [이동과 복구](LOCAL_KNOWLEDGE_BASE.md)를 참고한다.

36단계에서 기존 writer 문장의 ID, 문단의 클립·자막 ID, 조사 근거의 문서·문장 ID, 원본 버전 키, 페이지와 문자 범위, 표 위치, 시각 자료 제안과 발화 시간을 참조할 수 있다. 텍스트와 리비전이 바뀐 연결은 재검토 대상이다.

[검증 결과](RESEARCH_TEST_REPORT.md) · [작업실](RESEARCH_WORKSPACE.md) · [사용법](USER_GUIDE_KO.md#research35)
