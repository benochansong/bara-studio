# Auto Sync · 자동 동기화

AI Director의 Auto Sync는 현재 시퀀스에 등록된 음성과 미디어로 검토 가능한 편집 계획을 만듭니다. 파일을 외부로 보내지 않습니다. 음성 인식이 필요한 경우 [Whisper](SPEECH_RECOGNITION.md)를 먼저 실행합니다. 미디어 후보는 파일명과 사용자가 등록한 메타데이터로 찾습니다.

## 작업 흐름

1. 상단 **Auto Sync → Analyze timeline**을 엽니다. 기본값은 Narration과 YouTube Information입니다.
2. 왼쪽에서 [프리셋](AUTO_EDITING_PRESETS.md), 기준 시간과 장면 단위를 고릅니다. Analyze는 원본을 읽고 시간과 장면 후보를 반환합니다.
3. 오른쪽에서 장면을 선택해 미디어와 키워드를 연결합니다. 체크 상자는 범위에 포함할 장면을 지정합니다. 한 장면에 여러 소스를 연결하면 표시 순서대로 배치합니다.
4. **Generate & preview**에서 원본, 동기화, 나란히 보기를 전환합니다. 동기화 보기는 임시 프로젝트를 기존 Program Monitor에 전달합니다. 나란히 보기의 원본 모니터는 음소거 상태로 같은 프레임을 따라갑니다. 변경 내용 탭에는 실제로 달라진 항목만 나옵니다.
5. [검사](SYNC_VALIDATION.md)에서 충돌을 확인하고 범위나 설정을 바꾼 뒤 다시 계산합니다. 적용 전 취소할 수 있습니다. **Apply all** 또는 **Apply selection**이 성공해야 편집 이력과 자동 저장 대상이 갱신됩니다.

## 구현 경계

|책임|경로|
|---|---|
|버전 1 설정, 프리셋, 상태, 계획|[model.ts](../src/shared/sync/model.ts)|
|대본·발화·트랙 정렬, 비트 검색, 키워드와 장면|[timing.ts](../src/shared/sync/timing.ts)|
|분석, 범위 선택, 계획 생성, 적용 전 충돌 검사|[engine.ts](../src/shared/sync/engine.ts)|
|생성 항목의 소유권, 중복 및 보호 검사|[draft.ts](../src/shared/sync/draft.ts)|
|미디어 추천, 속도, 정지 이미지와 카메라|[visual.ts](../src/shared/sync/visual.ts)|
|자막과 실제 단어 시간|[subtitles.ts](../src/shared/sync/subtitles.ts)|
|숫자, 그래프, 제목과 전환|[events.ts](../src/shared/sync/events.ts)|
|음악, 알림음, 덕킹, 장면별 게인|[audio.ts](../src/shared/sync/audio.ts)|
|비동기 워커, 취소, 캐시, 빠른 목록 및 미리보기|[Renderer](../src/renderer/src/sync/)|

새 분석은 Web Worker에서 실행됩니다. 취소하면 해당 Worker를 종료합니다. 패널은 최근 계산 한 건만 보관하며 프로젝트 편집 이력의 버전이 변하면 폐기합니다. 이력에 남지 않는 미디어 분석으로 프로젝트 객체가 교체되어도 이전 계산을 재사용하지 않습니다. 이미 검토한 계획의 원본 정보가 바뀌면 적용을 차단하고 사용자가 재계산과 승인을 다시 진행합니다. 장면, 변경, 진단 목록은 보이는 구간만 렌더링합니다. 노래 분석은 기존 검증된 라이브러리 IPC의 프로젝트 미디어 ID로 요청합니다. 파일 경로와 읽기 권한은 Main에서 확인합니다. 파일을 열 때 동기화나 모델 추론이 자동으로 시작되지 않습니다.

## 확장 지점

다음 단계의 AI Director는 등록된 프로젝트와 설정을 analyze에 보내고, 사용자가 검토한 설정과 범위를 build에 전달합니다. apply가 돌려준 결과를 한 번 publish합니다. MediaMatcher.rank는 후보별 매칭 근거를 돌려주는 인터페이스입니다. 새 공급자가 추가될 때도 사용자 지정 자산과 오프라인 필터, 수동 편집 보호를 유지합니다.

[시간 변환](TIMING_ARCHITECTURE.md) · [장면 배치](SCENE_SYNCHRONIZATION.md) · [부분 재계산](PARTIAL_RESYNC.md) · [실행 보고서](AUTO_SYNC_TEST_REPORT.md)

## 30 · 부분 갱신

한 장면을 수정할 때 변화가 없는 마커의 기존 순서와 슬롯을 보존한다. 동일한 발화 기준에서 덕킹 입력의 변경으로 잘못 판단하는 문제를 막는다. 자동 자막의 여러 줄 후보는 표시 가능한 두 줄에 맞춰 가운데 가까운 공백에서 나누며 긴 단어를 임의로 자르지 않는다. 가독성, 줄 길이와 단어 강조는 최종 출력에서 검토한다. 검증 전 믹서 설정이 바뀌면 옛 인식 시각은 사용하지 않는다. [나레이션과 단어 타이밍](AI_VOICE_WORKFLOW.md)

동일한 문구와 프리셋으로 다시 동기화할 때는 예전 프로젝트에서 확정한 줄바꿈도 유지한다. 표시 영역을 벗어나는 예전 자막은 검토 후 직접 편집하거나 새로 생성한다. 장면을 단순히 다시 계산하는 동작으로 기존 모양이 달라지지 않게 한다.
