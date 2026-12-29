# 단계별 기능 감사

평가 89개 중 검증 완료 78개(87.6%). 부분 구현 6개, UI만 있는 항목 0개, 고장 0개, 미구현 1개, 미검증 4개다. 후속 3개는 분모에서 뺐다. 완전 구현률과 검증 완료율 모두 완료 건수만 분자로 삼았다. 제한·미지원까지 결과를 확인한 조사 범위는 85/89이다.

서로 다른 편집 결과를 기준으로 묶은 동등 가중치 표본이다. 개별 버튼 수나 모든 요구 문장에 대한 비율로 해석하지 않는다. 모의 환경, 전문 추적, 물리 장치 등은 별도 행으로 분리했다. 18은 20의 통합 기준을 썼다. 단축키와 실제 조작 순서는 [가이드](USER_GUIDE_KO.md)에 있다. 표의 시험명을 tests/e2e/이름.spec.ts에 넣어 npx playwright test로 실행한다. 18은 tests/unit/integration.test.ts와 tests/maskingRender.test.ts를 npx vitest run으로 실행한다. 20 이전 산출물은 같은 단계의 TEST_REPORT 문서와 함께 본다.

경로는 src 아래다. 세 글자는 순서대로 미리보기, 프로젝트 데이터 유지, 출력 반영을 뜻한다. O는 해당 편집 결과 지원, ·는 해당 없음 또는 미확인, △는 세부 범위 별도 확인이다. 일시적인 미리보기나 취소는 확정된 타임라인 상태를 기준으로 한다. 세부 문제와 제한은 [알려진 문제](PHASE_2_KNOWN_ISSUES.md)에 정리했다.

|단계|기능|상태|소스|실행 시험|범위|결과|우선|
|---|---|---|---|---|---|---|---|
|1|작업 화면 전환|COMPLETE|renderer/src/App.tsx|editor, controls|···|통과|–|
|1|패널 크기와 복원|COMPLETE|renderer/src/App.tsx|editor, controls|···|통과|–|
|1|언어 전환|COMPLETE|renderer/src/App.tsx|editor, controls|···|통과|–|
|1|설정 보존|COMPLETE|renderer/src/App.tsx|editor, controls|···|통과|–|
|1|다중 물리 모니터 DPI|UNVERIFIED|renderer/src/App.tsx|editor, controls|···|환경 한계|P2|
|2|프로젝트 생성|COMPLETE|main/services/files.ts|files|·O·|통과|–|
|2|저장 후 재실행|COMPLETE|main/services/files.ts|files|·O·|통과|–|
|2|복구와 백업|COMPLETE|main/services/files.ts|files|·O·|통과|–|
|2|한글 경로|COMPLETE|main/services/files.ts|files|·O·|통과|–|
|2|실제 디스크 전원 차단|UNVERIFIED|main/services/files.ts|files|···|환경 한계|P2|
|3|영상과 사진 등록|COMPLETE|shared/media.ts|media|OOO|통과|–|
|3|오디오 등록|COMPLETE|shared/media.ts|media|OOO|통과|–|
|3|원본 미리보기|COMPLETE|shared/media.ts|media|OOO|통과|–|
|3|분류와 재연결|COMPLETE|shared/media.ts|media|OOO|통과|–|
|3|TIFF 가져오기|MISSING|shared/media.ts|media|···|미지원|P2|
|4|재생과 일시정지|COMPLETE|renderer/src/preview/engine.ts|preview|O··|통과|–|
|4|시간 탐색|COMPLETE|renderer/src/preview/engine.ts|preview|O··|통과|–|
|4|소스 전환|COMPLETE|renderer/src/preview/engine.ts|preview|O··|통과|–|
|4|모니터 배율|COMPLETE|renderer/src/preview/engine.ts|preview|O··|통과|–|
|4|다층 실시간 속도|PARTIAL|renderer/src/preview/engine.ts|preview|△△△|범위 제한|P2|
|5|시퀀스|COMPLETE|shared/project.ts|timeline|OOO|통과|–|
|5|영상과 오디오 트랙|COMPLETE|shared/project.ts|timeline|OOO|통과|–|
|5|잠금과 표시|COMPLETE|shared/project.ts|timeline|OOO|통과|–|
|5|클립 배치|COMPLETE|shared/project.ts|timeline|OOO|통과|–|
|6|클립 이동|COMPLETE|renderer/src/timeline|drag, dragging|OOO|통과|–|
|6|배치 미리보기|COMPLETE|renderer/src/timeline|drag, dragging|OOO|통과|–|
|6|맞춤|COMPLETE|renderer/src/timeline|drag, dragging|OOO|통과|–|
|6|놓기 취소|COMPLETE|renderer/src/timeline|drag, dragging|OOO|통과|–|
|7|분할|COMPLETE|renderer/src/timeline|editing|OOO|통과|–|
|7|길이 조절|COMPLETE|renderer/src/timeline|editing|OOO|통과|–|
|7|복제|COMPLETE|renderer/src/timeline|editing|OOO|통과|–|
|7|연결 편집|COMPLETE|renderer/src/timeline|editing|OOO|통과|–|
|8|실행 취소|COMPLETE|renderer/src/history|history|O··|통과|–|
|8|다시 실행|COMPLETE|renderer/src/history|history|O··|통과|–|
|8|이력 격리|COMPLETE|renderer/src/history|history|O··|통과|–|
|8|혼합 132개 동작|COMPLETE|renderer/src/history|history|O··|통과|–|
|9|실행 파일 확인|COMPLETE|main/engine|engine, bundled|O··|통과|–|
|9|FFprobe 분석|COMPLETE|main/engine|engine, bundled|O··|통과|–|
|9|프록시|COMPLETE|main/engine|engine, bundled|O··|통과|–|
|9|대기열 취소|COMPLETE|main/engine|engine, bundled|O··|통과|–|
|9|Intel QSV 정상 인코딩|UNVERIFIED|main/engine|engine, bundled|···|환경 한계|P2|
|10|MP4 출력|COMPLETE|main/render/engine.ts|render, phase2|··O|통과|–|
|10|WAV 출력|COMPLETE|main/render/engine.ts|render, phase2|··O|통과|–|
|10|취소와 정리|COMPLETE|main/render/engine.ts|render, phase2|··O|통과|–|
|10|다중 해상도|COMPLETE|main/render/engine.ts|render, phase2|··O|통과|–|
|10|설치 패키지 배포|DEFERRED|main/render/engine.ts|render, phase2|···|예정|후속|
|11|위치와 크기|COMPLETE|shared/geometry.ts|transform|OOO|통과|–|
|11|회전과 기준점|COMPLETE|shared/geometry.ts|transform|OOO|통과|–|
|11|크롭과 반전|COMPLETE|shared/geometry.ts|transform|OOO|통과|–|
|11|다중 정렬|COMPLETE|shared/geometry.ts|transform|OOO|통과|–|
|12|키프레임|COMPLETE|shared/animation|animation, animation-load|OOO|통과|–|
|12|가감속|COMPLETE|shared/animation|animation, animation-load|OOO|통과|–|
|12|이동 경로|COMPLETE|shared/animation|animation, animation-load|OOO|통과|–|
|12|프리셋|COMPLETE|shared/animation|animation, animation-load|OOO|통과|–|
|12|독립적 자동화 초안 재개|PARTIAL|shared/animation|animation, animation-load|△△△|범위 제한|P2|
|13|가상 카메라|COMPLETE|shared/camera|camera|OOO|통과|–|
|13|모션 스타일|COMPLETE|shared/camera|camera|OOO|통과|–|
|13|수동 시차|COMPLETE|shared/camera|camera|OOO|통과|–|
|13|자동 배치|COMPLETE|shared/camera|camera|OOO|통과|–|
|13|AI 전경 분리|DEFERRED|shared/camera|camera|···|예정|후속|
|14|경계와 핸들|COMPLETE|shared/transitions|transitions|OOO|통과|–|
|14|전환 곡선|COMPLETE|shared/transitions|transitions|OOO|통과|–|
|14|프리셋|COMPLETE|shared/transitions|transitions|OOO|통과|–|
|14|자동 적용|COMPLETE|shared/transitions|transitions|OOO|통과|–|
|14|중첩 매트와 전환 동시 합성|PARTIAL|shared/transitions|transitions|△△△|범위 제한|P2|
|15|서식과 폰트|COMPLETE|shared/titles|titles|OOO|통과|–|
|15|타이틀 템플릿|COMPLETE|shared/titles|titles|OOO|통과|–|
|15|숫자 모션|COMPLETE|shared/titles|titles|OOO|통과|–|
|15|자동 타이틀|COMPLETE|shared/titles|titles|OOO|통과|–|
|15|실제 한글 IME 조합 전체|UNVERIFIED|shared/titles|titles|···|환경 한계|P2|
|16|문구와 시간|COMPLETE|shared/subtitles|subtitles, phase2|OOO|통과|–|
|16|SRT와 VTT|COMPLETE|shared/subtitles|subtitles, phase2|OOO|통과|–|
|16|단어 강조|COMPLETE|shared/subtitles|subtitles, phase2|OOO|통과|–|
|16|일괄 편집|COMPLETE|shared/subtitles|subtitles, phase2|OOO|통과|–|
|16|음성 인식 기반 시간|DEFERRED|shared/subtitles|subtitles, phase2|···|예정|후속|
|17|기본 보정|COMPLETE|shared/color|color|OOO|통과|–|
|17|커브와 룩|COMPLETE|shared/color|color|OOO|통과|–|
|17|LUT 적용|COMPLETE|shared/color|color|OOO|통과|–|
|17|기준색 매칭|COMPLETE|shared/color|color|OOO|통과|–|
|17|HDR 색상 관리|PARTIAL|shared/color|color|△△△|범위 제한|P2|
|18|베지어와 영역|COMPLETE|shared/color/mask.ts + composite.ts|integration 및 maskingRender|OOO|통과|–|
|18|모자이크와 흐림|COMPLETE|shared/color/mask.ts + composite.ts|integration 및 maskingRender|OOO|통과|–|
|18|고정 가림과 위치 키|COMPLETE|shared/color/mask.ts + composite.ts|integration 및 maskingRender|OOO|통과|–|
|18|크로마키와 매트|COMPLETE|shared/color/mask.ts + composite.ts|integration 및 maskingRender|OOO|통과|–|
|18|혼합 모드|COMPLETE|shared/color/mask.ts + composite.ts|integration 및 maskingRender|OOO|통과|–|
|18|자동 피사체 추적|PARTIAL|shared/color/mask.ts + composite.ts|integration 및 maskingRender|△△△|범위 제한|P2|
|19|배속과 역재생|COMPLETE|shared/time|time|OOO|통과|–|
|19|정지 구간|COMPLETE|shared/time|time|OOO|통과|–|
|19|시간 램프|COMPLETE|shared/time|time|OOO|통과|–|
|19|길이 맞춤|COMPLETE|shared/time|time|OOO|통과|–|
|19|피치 유지|COMPLETE|shared/time|time|OOO|통과|–|
|19|광학 흐름 경계 처리|PARTIAL|shared/time|time|△△△|범위 제한|P2|

src 아래 TS와 TSX 255개 57,182줄에서 명시적 any, TODO/FIXME, 빈 화살표 이벤트 처리기, 로컬 정적 값 import 순환을 각각 0건으로 집계했다. JSX on 속성 1,549개, 드라이브 경로 1곳은 FFmpeg 설치 탐색용이다. 모든 이벤트 실행을 보증하지 않는다. 원시 집계는 verification/phase2/source.json이다.
