# 48 · Shorts Studio

홈에서 Shorts Studio를 누르거나 Ctrl+Alt+Shift+S로 연다. 입력 한 건에서 여러 후보를 만들고, 승인한 후보별로 서로 다른 프로젝트 ID와 시퀀스 ID를 발급한다. 현재 프로젝트를 고치는 경로는 명시적으로 시퀀스 생성을 선택할 때뿐이다.

## 처리 순서

1. [입력과 마법사](SHORTS_CREATION_WIZARD.md)에서 원본과 형식, 출력 시간을 정한다. [스키마](SHORTS_DATA_MODEL.md)는 원본 리비전과 FPS를 함께 보관한다.
2. [원본 분석](LONG_FORM_ANALYSIS.md)은 47번 제작 문맥과 순위, 마커, 자막, 녹음 클립 또는 46번 신호 샘플을 연결한다. 음성 인식은 선택 사항이다.
3. [문장 경계](SEMANTIC_SEGMENTATION.md)에서 [후보 탐색](HIGHLIGHT_DETECTION.md), [점수](SHORTS_CANDIDATE_SCORING.md), [문맥 보호](CONTEXT_PROTECTION.md)를 거친다.
4. [순위](RANKING_SHORTS.md)와 [퀴즈](EDUCATIONAL_SHORTS.md)는 별도 입력 검증을 쓴다. [도입과 마무리](SHORTS_HOOK_DIRECTOR.md), [세로 변환](VERTICAL_REFRAME.md), [추적](SHORTS_SUBJECT_TRACKING.md), [그래픽](SHORTS_GRAPHICS.md), [자막](SHORTS_CAPTIONS.md)을 실제 편집 트랙에 기록한다.
5. [검사](SHORTS_QUALITY_CHECK.md) 뒤 [배치](SHORTS_BATCH_PRODUCTION.md)로 47번 러너의 검토본 경로에 넘긴다. [출력](SHORTS_EXPORT.md)은 기존 Main의 RenderPlan, 인코더, 파일 검사와 영수증을 사용한다.

## 구현 경계

공유 코드는 src/shared/shorts, 화면은 src/renderer/src/shorts에 있다. renderer는 허용된 ID와 검증된 값만 기존 creator·rhythm·asr·tts IPC에 보낸다. Main이 경로, 권한, 작업 디렉터리와 파일을 관리한다. Electron 격리 설정은 그대로다. 새 의존성이나 원격 생성 요청은 없다. CPU 인코딩으로 검증했다. GPU 의무 조건은 없다.

[사용법](USER_GUIDE_KO.md#shorts48) · [실측 및 제한](SHORTS_TEST_REPORT.md) · [구조](SHORTS_PRODUCTION_ENGINE.md)
