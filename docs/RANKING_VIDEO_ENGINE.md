# 순위 영상 제작 엔진

## 적용 경로

**Ctrl+Alt+Shift+R** 또는 그래픽 도구의 Ranking Studio에서 시작한다. 기본 반자동은 계산과 제작을 분리한다. 입력 단계에서 즉시 후보별 점수와 변경 전 순위를 확인한다. 제작 시작은 워커에서 계획을 만들고 승인 전까지 현재 시퀀스의 제작 상태만 기록한다. 승인은 원본 시퀀스를 유지하며 독립 시퀀스를 하나 추가한다.

1. [마법사](RANKING_CREATION_WIZARD.md)에서 주제와 [계산 기준](RANKING_CRITERIA.md)을 정한다.
2. [계산](RANKING_CALCULATION.md) → [대본](RANKING_SCRIPT_DIRECTOR.md) → [스토리보드](RANKING_STORYBOARD.md) → [미디어](RANKING_MEDIA_MATCHING.md) → [내레이션](RANKING_NARRATION.md) → [공개](RANKING_REVEAL_ENGINE.md)와 [차트](RANKING_DATA_VISUALIZATION.md)를 연결한다.
3. [검토](RANKING_VALIDATION.md) → [타임라인](RANKING_TIMELINE.md) → [출력](RANKING_PRODUCTION.md)으로 진행한다.

## 구현 범위

src/shared/ranking은 모델·점수·연출·검사·컴파일을 제공한다. src/renderer/src/ranking은 화면, 워커 및 기존 Main IPC를 호출하는 큐를 담당한다. 파일 읽기 및 쓰기는 Main에 남는다. 자동 계산과 장면 생성에 GPU나 네트워크가 필요하지 않다. 텍스트 모델과 TTS는 서로 독립적이다. [저장 구조](RANKING_PROJECT_MODEL.md), [자동화](RANKING_AUTOMATION.md), [직업](RANKING_CAREER_MODE.md), [시험 보고](RANKING_TEST_REPORT.md)를 참고한다.

## 46단계 연결

quality.ts의 editingContext는 각 장면의 순위·챕터·장면·숏 ID, 목표, 위치와 중요도, 음성 프레임, 추정 여백, 어조, 동작 강도, 그래픽 밀도, 읽기 시간, 카메라, 전환, 고정 컷, 미디어 여유, 종료 컷을 전달한다. 음성 뒤 여유는 신호에서 검출한 무음과 구분한다. 신호 분석 전 에너지는 null이다. 실제 컷을 이동하는 작업은 후속 단계에서 별도로 처리한다.
