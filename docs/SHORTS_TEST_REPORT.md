# 48 · 쇼츠 제작 결과와 검증 기록

2026-12-28 Windows 로컬 실행. 최종본은 [Delivery](../test-output/Shorts48/Delivery/)에 모았다. 이전 시도와 재작업 파일은 합산하지 않는다. [MP4 폴더](../test-output/Shorts48/Delivery/Videos/) · [편집 샘플](../test-output/Shorts48/Delivery/Shorts_Sample_Project.barastudio) · [사용법](USER_GUIDE_KO.md#shorts48)

## 요청 항목 31개

1. **기존 프로젝트 분석 — 구현 및 검증 완료**  
   변경 전 Git 상태와 AGENTS.md, 패키지, 편집기, 16번 자막, 28번 전사, 43~47번 제작 흐름 및 기존 문서를 확인했다. 현재 로컬 main은 커밋이 없고 origin/main은 gone으로 표시된다. 기존 미추적 파일은 보존했다. Git 기준 커밋이 없어 작업 직전 파일 목록과 수정 시각을 기록해 변경 목록을 구분했다.

2. **기능 — 부분 구현**  
   [Shorts Studio](SHORTS_PRODUCTION_ENGINE.md)에서 오프라인 후보 생성부터 실제 시퀀스, MP4와 개별 프로젝트 저장까지 연결했다. 입력 모드 25개와 구도 13개는 공통 루틴을 함께 사용한다. 화면의 기본 순서는 원본, 후보, 세부 설정, 생성이다.

3. **생성 파일 — 구현 및 검증 완료**  
   하단에 신규 코드·문서·테스트 목록이 있다. 영상, 미디어와 검증 증거는 별도 결과 폴더에 있다. [최종 목록](../test-output/Shorts48/Delivery/Shorts_Production_Report.json)의 파일 경로 기준은 Delivery다.

4. **수정 파일 — 구현 및 검증 완료**  
   하단 수정 목록에 UI 등록, 프로젝트의 선택 필드, Main 작업과 IPC 검증, 오디오 자동화 공유, 테스트 경로와 안내 문서를 포함했다.

5. **라이브러리 — 구현 및 검증 완료**  
   새 패키지, 모델, 외부 API를 추가하지 않았다. 기존 React, Zod, Electron, FFmpeg와 FFprobe, Vitest, Playwright를 사용했다. 선택 기능인 음성 인식은 설치돼 있던 Whisper Small을 이용했다.

6. **롱폼 분석 — 구현 및 검증 완료**  
   [원본별 실측](../test-output/Shorts48/Analysis48.json)에서 47번 직업 TOP 10은 27,000프레임 133장면, 자기계발은 16,860프레임 79장면, 산업 기술은 36,000프레임 150장면이다. 모두 1920×1080, 30fps다. 요청한 ‘살펴볼 수 있는’ 직업 영상에는 기존 예제 ‘중장년층이 준비할 수 있는 기술직 TOP 10’을 사용했다.

7. **하이라이트 — 부분 구현**  
   문장, 질문, 수치, 순위, 컷 변화와 소리로 점수를 계산했다. 20분 다큐에서 하이라이트 3개, 요약과 예고 각 1개를 구성했다. 원본에 검증된 기업 비교와 시장 규모 데이터가 없어 해당 두 형식으로 통계를 만들지 않았다. 데이터 차트 검증은 별도 가상 기업 예제를 이용했다.

8. **의미 단위 — 부분 구현**  
   자막, 시퀀스 전사, 제작 문장, 녹음 시작과 마커를 활용한다. 지시어와 조건 표현은 규칙으로 점검한다. 문장 전체에 대한 의미 추론과 화자 분리는 수행하지 않았다.

9. **후보 생성 — 구현 및 검증 완료**  
   A·B·C의 23개 후보를 실제 편집 타임라인으로 빌드하고 원본 직렬화 결과가 불변임을 확인했다. 23개 후보를 모두 MP4로 렌더하지는 않았다. 별도의 D·E·F와 차트 출력을 더한 최종 파일은 22편이다.

10. **추천과 점수 — 구현 및 검증 완료**  
    A는 90점, B는 85~90점, C는 86점이었다. 같은 구조에서 동점이 많다. [8개 신호와 가중치](SHORTS_CANDIDATE_SCORING.md)는 조절할 수 있다. 한 모드 안의 시간 중복과 문장 유사도를 비교한다. 모드 사이에는 같은 장면이 다시 선택될 수 있다.

11. **문맥과 사실 보호 — 부분 구현**  
    자막 수치·단위·조건 변경, 잘못된 순위와 출처 없는 특정 수치, 검증되지 않은 퀴즈를 차단한다. 반어·인용 맥락과 제목 편집은 사람이 검토해야 한다.

12. **세로 변환 — 구현 및 검증 완료**  
    22개 파일을 세로형으로 생성했다. 중앙, 전체 맞춤, 피사체 이동, 정지 이미지의 주목 영역, 수동 초점과 구도 변환을 확인했다. 화면 분할과 작은 화면의 V2 생성은 통합 테스트로 확인했다. 모든 레이아웃을 각각 인코딩하지는 않았다.

13. **피사체 추적 — 부분 구현**  
    [센서 추적 표본](../test-output/Shorts48/Tracking.json)의 가로 위치가 0.260~0.740 사이에서 움직였다. 원본 60초를 초당 8회 표본화했다. 추적 실패 경고가 있었고 마지막 신뢰 위치를 유지했다. 화면 중앙에 있는지 전 프레임을 정답 데이터로 평가하지는 않았다.

14. **세로 자막 — 구현 및 검증 완료**  
    20개 디자인 조합과 끄기를 제공한다. 21편에 한글 SRT를 저장했다. 다큐와 자기계발, 순위 영상 16편의 A1 녹음 시작과 자막 시작을 프레임별로 대조했다. 오프라인 3편은 연속 MP4 오디오 한 트랙 안에 여러 자막이 있다. 단어 시점 중 추정한 부분은 경고한다.

15. **그래픽 — 부분 구현**  
    정보 카드, 숫자, 출처, 진행선, 퀴즈와 세로 차트를 확인했다. 이미 합성된 영상의 글자를 지우거나 모든 원본 오버레이를 그대로 재배치하지 않는다.

16. **순위 편집 — 구현 및 검증 완료**  
    가상 데이터의 이름, 점수와 기준을 유지했다. 10~2위 각 45초, 1위와 TOP 3·TOP 10은 각 60초다. 하나의 원본에서 12편, 총 585초다. [스튜디오의 12개 후보](../verification/shorts48/Ranking.png)도 확인했다.

17. **학습 영상 — 구현 및 검증 완료**  
    [문항의 출처와 구성](EDUCATIONAL_SHORTS.md)을 기록했다. 60초, 1,800프레임, 10개 구간에 문제, 보기, 카운트다운, 정답, 해설과 기억할 문장을 넣었다. 음성은 넣지 않았다.

18. **자기계발 — 구현 및 검증 완료**  
    562초 원본에서 핵심 문장 3개, 명언용 발췌 2개와 전체 요약 1개를 구성했다. 대표 2편은 60초와 40초다. 원본 유화풍 이미지를 사용했고 인물의 실제 나이를 판정하지 않았다.

19. **템플릿 — 부분 구현**  
    아래 60개는 이름, 버전, 분류, 구성 설명, 시간, 구도, 도입, 마무리, 모션, 오디오와 자막을 조합한 설정이다. 스키마와 한국어 이름은 모두 검사했다. 각 템플릿의 완성 영상 60편이나 별도 미리보기 동영상을 만들지 않았다. Beat Sync 등 일부 이름은 편집 성격을 나타내며 전용 자동 재편집 알고리즘은 없다.

20. **일괄 제작 — 구현 및 검증 완료**  
    테스트 A는 순차 제작 경로에서 12개를 출력했다. 별도 Electron 테스트에서 일반 MP4로 두 편을 선택해 실제 일괄 출력과 영수증 기반 보고서 생성을 확인했다. 동시에 여러 인코더를 돌리는 설정은 제공하지 않는다.

21. **실제 제작 수 — 구현 및 검증 완료**  
    최종 22편, 총 28,650프레임, 955초다. 22개 개별 편집 프로젝트와 1위 프로젝트를 다시 열 수 있도록 별도 이름으로 제공한 샘플 1개가 있다. UI 테스트용 출력과 초기 시도는 이 통계에 포함하지 않았다.

22. **출력 파일 — 구현 및 검증 완료**  
    [영상](../test-output/Shorts48/Delivery/Videos/) 22편의 합계는 34,222,882바이트다. 1080×1920, 9:16, 30fps, 회전 0°, H.264, AAC 48kHz다. 모든 파일에서 두 스트림 시작 시각과 길이가 일치했다. [오디오 디코딩](../test-output/Shorts48/Delivery/Audio_Check.json)에서 19편의 실제 신호를 확인했다. 차트, 퀴즈, 센서 영상은 무음 AAC다. [품질 경고](../test-output/Shorts48/Delivery/Batch_Quality_Report.json)는 유효한 파일에도 남는다.

23. **원본 보호 — 구현 및 검증 완료**  
    테스트용 기존 프로젝트에서 변환 전후 직렬화 결과를 비교했다. Electron에서도 배치 전후 저장된 원본 파일을 비교했다. 원본 미디어를 삭제하거나 원본 프로젝트를 자동 저장하지 않았다. 사용자가 시퀀스 생성을 선택하고 직접 저장하면 현재 작업 파일에는 새 시퀀스가 포함된다.

24. **저장과 복구 — 구현 및 검증 완료**  
    [12편이 있는 프로젝트 화면](../verification/shorts48/Ranking.png)에서 작업을 마치고 앱을 종료한 뒤 다시 열어 후보 수, 도입부와 잠금을 확인했다. 시퀀스 1→3→1→3 이력과 [프로젝트 재열기](../verification/shorts48/Reopen.png), [포함 미디어 샘플](../verification/shorts48/Sample.png), 분석 취소와 렌더링 일시정지 후 재출력을 확인했다. 비정상 전원 차단 시험은 하지 않았다.

25. **자동화 검사 — 구현 및 검증 완료**  
    npm run typecheck, npm run lint, npm run build와 별도 프로필의 npm run dev 창을 확인했다. 전체 단위 검사에서 54개 파일 3,006건이 통과했고 1080p Intel QSV는 런타임 미지원으로 1건 생략했다. 한 중간 실행에서 테스트용 MP4 교체가 Windows EPERM으로 실패했고 새 격리 경로에서 전체 재실행이 통과했다. 최신 쇼츠와 원클릭 단위 48건도 재검사했다. 대상 npm run test:e2e -- shorts.spec.ts에서 5건이 통과했다. 기존 기능의 전체 Electron 테스트 파일을 전부 돌리지는 않았다. 최종 파일 정리 후 shortsRender, shortsVerify, shortsPackage, shortsCases 4개 파일에서 기존 렌더와 연결 자료를 재확인한 통합 검사 14건이 통과했다. ZIP은 144,585,199바이트이며 433개 항목을 다시 읽어 확인했다.

26. **성능 — 구현 및 검증 완료**  
    CPU libx264 렌더 보고서 22개의 elapsedMs 합은 759.016초이고 편당 18.944~52.688초였다. 프로세스 시작과 검증을 포함한 전체 벽시계 시간과 다르다. 별도 통합 검사에서 후보 생성과 편집본 빌드, 검사까지 순위 1.757초, 자기계발 0.566초, 다큐 1.045초였다. 다큐 구간 전후 프로세스 RSS는 약 318→329 MiB였다. 센서 샘플 분석은 5.280초, 다시 읽기는 0.069초로 3개 블록을 모두 재사용했다. 장시간 누수 시험이나 특정 사용자 GPU 벤치마크는 아니다.

27. **발견한 문제 — 구현 및 검증 완료**  
    매 실행마다 달라지던 테스트 원본 ID를 고정했다. 인물이 화면 밖으로 잘리던 장면은 이미지 경계 에너지로 초점을 잡고 얼굴 쪽을 가리던 제목을 내렸다. 퀴즈의 자막 대비와 출처 간격을 수정했다. 한 자막의 6프레임 오차로 다큐 전체가 녹음 매칭에서 빠져 첫 장면만 소리가 나는 문제를 발견해 구간별 대조로 수정했다. 수정 후 두 편을 재출력하고 16편의 자막과 녹음 총 113쌍의 시작 프레임을 검사했다. 새 프로필에서 외부 자료가 오프라인으로 보이는 문제는 예제에 사용한 109개 미디어를 동봉하고 읽기 권한을 확인하는 방식으로 해결했다.

28. **남은 범위 — 부분 구현 / 미구현**  
    일반 프로젝트의 임의의 다층 합성, 전환, 속도 변경을 그대로 재구성하지 않는다. 범위 복사는 주로 V1·A1을 쓴다. 전체 합성을 보존할 때는 완성 MP4를 사용한다. 전사 없이도 규칙 탐색이 되지만 화자·인물 ID, OCR, 원음 분리, 자동 번역과 심층 사실 검증은 미구현이다. 밝기 변화·모든 자막 충돌·말뜻의 자동 판정, 흐림 배경, 복잡한 다중 인물의 동시 추적, 별도 브랜드 디자인 60종, 모든 단계별 체크포인트, 프레임 단위 인코딩 재개와 동시 렌더 수 조절도 미구현이다.

29. **환경 의존 기능 — 추가 환경 필요 / 구현 완료 · 실행 검증 필요**  
    선택 전사는 설치된 Whisper Small과 로컬 런타임을 쓴다. 음성 재합성은 사용 언어의 Windows 또는 Piper 음성이 필요하며 이 단계의 쇼츠 전용 새 음성 생성은 별도로 실출력 검증하지 않았다. 배경음 자동 감쇠는 계획 생성을 확인했다. 신원 인식 모델, 외부 유료 API, 자동 게시와 대규모 다운로드는 사용하지 않았다.

30. **실행법 — 구현 및 검증 완료**  
    앱의 홈에서 Shorts Studio를 누르거나 Ctrl+Alt+Shift+S를 사용한다. 원본과 모드를 정하고 권한을 확인한 후 분석한다. 후보 체크박스를 선택하고 검토한 다음 일괄 출력을 누른다. 자세한 내용은 [18개 한국어 절차](USER_GUIDE_KO.md#shorts48)를 참고한다.

31. **49번 준비 — 구현 및 검증 완료**  
    각 프로젝트에 저장된 원본 매핑과 대표 프레임, 키워드, 영역, 브랜드 색, 순위·차트의 [ThumbnailProductionContext 예시](../test-output/Shorts48/Delivery/Reports/Shorts_Ranking/Thumbnail_Context.json)를 제공한다. 얼굴 영역은 직접 지정한 경우에만 있다. 썸네일 편집기 자체는 49번 범위다.

## 60개 편집 설정

- 순위 1~10 — TOP 3 Quick, TOP 5 Dynamic, TOP 10 Fast, Individual Ranking, Winner Reveal, Career Ranking, Salary Ranking, Technology Ranking, Country Ranking, Premium Ranking
- 정보 11~20 — One Minute Information, Quick Facts, Did You Know, Useful Tip, Three Key Points, Professional Explanation, Technical Detail, Career Introduction, Industry Overview, Information Summary
- 데이터 21~30 — Big Number, Salary Comparison, Percentage Reveal, Market Growth, Company Comparison, Mini Chart Race, Data Timeline, Country Statistics, Financial Overview, Data Summary
- 학습 31~40 — Quiz Countdown, Correct Answer, One Minute Lesson, Technical Concept, Safety Knowledge, Vocabulary, Programming Tip, Quick Calculation, Memory Tip, Study Summary
- 감성 41~50 — Warm Quote, Inspirational Message, Life Advice, Emotional Story, Calm Reflection, Motivational Speech, Daily Wisdom, Personal Growth, Oil Painting Story, Quiet Ending
- 동적 편집 51~60 — Fast Hook, Jump Cut, Beat Sync, Split Screen, Before After, Product Highlight, Visual Demonstration, Cinematic Vertical, Documentary Preview, Custom Brand

## 시나리오별 증거

- A는 [순위 묶음](../verification/shorts48/Ranking.png)과 개별 10편, 두 요약을 생성했다. 가상 점수와 기준을 사용했다.
- B는 3+2+1개를 각각 다른 모드로 요청했다. 주제가 겹칠 수 있어 고유한 명언 6개로 집계하지 않았다. [구도 수정 결과](../test-output/Shorts48/Delivery/Frames/Shorts_Motivational.png)를 확인했다.
- C는 [다큐 하이라이트](../test-output/Shorts48/Delivery/Frames/Shorts_AutoHighlight.png)와 [예고편](../test-output/Shorts48/Delivery/Frames/Shorts_VerticalReframe.png)을 출력했다.
- D는 [문제에서 정답과 해설까지](../test-output/Shorts48/Delivery/Frames/Shorts_Educational.png) 출력했다.
- E는 센서 영상의 샘플 추적과 수동 구간 변환, 별도 39초대 음성 포함 일반 MP4의 [로컬 한국어 전사](../verification/shorts48/Korean.png)를 시험했다.
- F는 새 사용자 자료 대신 기존 47번 자기계발 테스트 MP4와 자막, 0·900·1800프레임에 지정한 3개 마커를 썼다. 모델이나 API 없이 30초씩 3편을 렌더했다. 운영체제의 인터넷 연결을 물리적으로 차단하거나 기존 모델을 삭제하지 않았다.
- G는 자료 누락·권한, 무음, 자막 없음, 짧은 영상, 후보 부족, 중복, 분석 중단, 디스크 부족 모의, 재시작과 원본 변경을 시험했다. [실제 입력 분석](../test-output/Shorts48/AnalysisG.json)에서 4K, 480×270 VFR, 90도 회전과 원본의 분석·타임라인 생성까지 확인했고 회전 전후 동일한 90·180프레임의 컷을 검출했다. 각 경계 입력을 전부 MP4로 인코딩하지는 않았다. 복잡한 다중 인물 가림과 글자가 많은 모든 화면의 가독성은 보증하지 않는다.

## 전체 출력 22편

[제작 결과](../test-output/Shorts48/Delivery/Shorts_Production_Report.json) · [원본 시간 매핑](../test-output/Shorts48/Delivery/Shorts_Source_Mapping.json) · [출력한 후보와 점수](../test-output/Shorts48/Delivery/Shorts_Candidate_List.csv) · [전체 폴더 ZIP](../test-output/Shorts48/Shorts_Production_48.zip)

| 파일 | 초 | 프레임 | 증거 |
|---|---:|---:|---|
| [Shorts_AutoHighlight.mp4](../test-output/Shorts48/Delivery/Videos/Shorts_AutoHighlight.mp4) | 30 | 900 | [편집](../test-output/Shorts48/Delivery/Shorts_AutoHighlight.barastudio) · [장면](../test-output/Shorts48/Delivery/Frames/Shorts_AutoHighlight.png) · [디코딩](../test-output/Shorts48/Delivery/Reports/Shorts_AutoHighlight/Decode.json) |
| [Shorts_VerticalReframe.mp4](../test-output/Shorts48/Delivery/Videos/Shorts_VerticalReframe.mp4) | 30 | 900 | [편집](../test-output/Shorts48/Delivery/Shorts_VerticalReframe.barastudio) · [장면](../test-output/Shorts48/Delivery/Frames/Shorts_VerticalReframe.png) · [디코딩](../test-output/Shorts48/Delivery/Reports/Shorts_VerticalReframe/Decode.json) |
| [Shorts_SubjectTracking.mp4](../test-output/Shorts48/Delivery/Videos/Shorts_SubjectTracking.mp4) | 30 | 900 | [편집](../test-output/Shorts48/Delivery/Shorts_SubjectTracking.barastudio) · [장면](../test-output/Shorts48/Delivery/Frames/Shorts_SubjectTracking.png) · [디코딩](../test-output/Shorts48/Delivery/Reports/Shorts_SubjectTracking/Decode.json) |
| [Shorts_DynamicCaption.mp4](../test-output/Shorts48/Delivery/Videos/Shorts_DynamicCaption.mp4) | 40 | 1200 | [편집](../test-output/Shorts48/Delivery/Shorts_DynamicCaption.barastudio) · [장면](../test-output/Shorts48/Delivery/Frames/Shorts_DynamicCaption.png) · [디코딩](../test-output/Shorts48/Delivery/Reports/Shorts_DynamicCaption/Decode.json) |
| [Shorts_Ranking.mp4](../test-output/Shorts48/Delivery/Videos/Shorts_Ranking.mp4) | 60 | 1800 | [편집](../test-output/Shorts48/Delivery/Shorts_Ranking.barastudio) · [장면](../test-output/Shorts48/Delivery/Frames/Shorts_Ranking.png) · [디코딩](../test-output/Shorts48/Delivery/Reports/Shorts_Ranking/Decode.json) |
| [Shorts_TOP3.mp4](../test-output/Shorts48/Delivery/Videos/Shorts_TOP3.mp4) | 60 | 1800 | [편집](../test-output/Shorts48/Delivery/Shorts_TOP3.barastudio) · [장면](../test-output/Shorts48/Delivery/Frames/Shorts_TOP3.png) · [디코딩](../test-output/Shorts48/Delivery/Reports/Shorts_TOP3/Decode.json) |
| [Shorts_TOP10.mp4](../test-output/Shorts48/Delivery/Videos/Shorts_TOP10.mp4) | 60 | 1800 | [편집](../test-output/Shorts48/Delivery/Shorts_TOP10.barastudio) · [장면](../test-output/Shorts48/Delivery/Frames/Shorts_TOP10.png) · [디코딩](../test-output/Shorts48/Delivery/Reports/Shorts_TOP10/Decode.json) |
| [Shorts_Educational.mp4](../test-output/Shorts48/Delivery/Videos/Shorts_Educational.mp4) | 60 | 1800 | [편집](../test-output/Shorts48/Delivery/Shorts_Educational.barastudio) · [장면](../test-output/Shorts48/Delivery/Frames/Shorts_Educational.png) · [디코딩](../test-output/Shorts48/Delivery/Reports/Shorts_Educational/Decode.json) |
| [Shorts_Motivational.mp4](../test-output/Shorts48/Delivery/Videos/Shorts_Motivational.mp4) | 60 | 1800 | [편집](../test-output/Shorts48/Delivery/Shorts_Motivational.barastudio) · [장면](../test-output/Shorts48/Delivery/Frames/Shorts_Motivational.png) · [디코딩](../test-output/Shorts48/Delivery/Reports/Shorts_Motivational/Decode.json) |
| [Shorts_DataVisualization.mp4](../test-output/Shorts48/Delivery/Videos/Shorts_DataVisualization.mp4) | 30 | 900 | [편집](../test-output/Shorts48/Delivery/Shorts_DataVisualization.barastudio) · [장면](../test-output/Shorts48/Delivery/Frames/Shorts_DataVisualization.png) · [디코딩](../test-output/Shorts48/Delivery/Reports/Shorts_DataVisualization/Decode.json) |
| [Shorts_Offline_001.mp4](../test-output/Shorts48/Delivery/Videos/Shorts_Offline_001.mp4) | 30 | 900 | [편집](../test-output/Shorts48/Delivery/Shorts_Offline_001.barastudio) · [장면](../test-output/Shorts48/Delivery/Frames/Shorts_Offline_001.png) · [디코딩](../test-output/Shorts48/Delivery/Reports/Shorts_Offline_001/Decode.json) |
| [Shorts_Offline_002.mp4](../test-output/Shorts48/Delivery/Videos/Shorts_Offline_002.mp4) | 30 | 900 | [편집](../test-output/Shorts48/Delivery/Shorts_Offline_002.barastudio) · [장면](../test-output/Shorts48/Delivery/Frames/Shorts_Offline_002.png) · [디코딩](../test-output/Shorts48/Delivery/Reports/Shorts_Offline_002/Decode.json) |
| [Shorts_Offline_003.mp4](../test-output/Shorts48/Delivery/Videos/Shorts_Offline_003.mp4) | 30 | 900 | [편집](../test-output/Shorts48/Delivery/Shorts_Offline_003.barastudio) · [장면](../test-output/Shorts48/Delivery/Frames/Shorts_Offline_003.png) · [디코딩](../test-output/Shorts48/Delivery/Reports/Shorts_Offline_003/Decode.json) |
| [Shorts_Ranking_02.mp4](../test-output/Shorts48/Delivery/Videos/Shorts_Ranking_02.mp4) | 45 | 1350 | [편집](../test-output/Shorts48/Delivery/Shorts_Ranking_02.barastudio) · [장면](../test-output/Shorts48/Delivery/Frames/Shorts_Ranking_02.png) · [디코딩](../test-output/Shorts48/Delivery/Reports/Shorts_Ranking_02/Decode.json) |
| [Shorts_Ranking_03.mp4](../test-output/Shorts48/Delivery/Videos/Shorts_Ranking_03.mp4) | 45 | 1350 | [편집](../test-output/Shorts48/Delivery/Shorts_Ranking_03.barastudio) · [장면](../test-output/Shorts48/Delivery/Frames/Shorts_Ranking_03.png) · [디코딩](../test-output/Shorts48/Delivery/Reports/Shorts_Ranking_03/Decode.json) |
| [Shorts_Ranking_04.mp4](../test-output/Shorts48/Delivery/Videos/Shorts_Ranking_04.mp4) | 45 | 1350 | [편집](../test-output/Shorts48/Delivery/Shorts_Ranking_04.barastudio) · [장면](../test-output/Shorts48/Delivery/Frames/Shorts_Ranking_04.png) · [디코딩](../test-output/Shorts48/Delivery/Reports/Shorts_Ranking_04/Decode.json) |
| [Shorts_Ranking_05.mp4](../test-output/Shorts48/Delivery/Videos/Shorts_Ranking_05.mp4) | 45 | 1350 | [편집](../test-output/Shorts48/Delivery/Shorts_Ranking_05.barastudio) · [장면](../test-output/Shorts48/Delivery/Frames/Shorts_Ranking_05.png) · [디코딩](../test-output/Shorts48/Delivery/Reports/Shorts_Ranking_05/Decode.json) |
| [Shorts_Ranking_06.mp4](../test-output/Shorts48/Delivery/Videos/Shorts_Ranking_06.mp4) | 45 | 1350 | [편집](../test-output/Shorts48/Delivery/Shorts_Ranking_06.barastudio) · [장면](../test-output/Shorts48/Delivery/Frames/Shorts_Ranking_06.png) · [디코딩](../test-output/Shorts48/Delivery/Reports/Shorts_Ranking_06/Decode.json) |
| [Shorts_Ranking_07.mp4](../test-output/Shorts48/Delivery/Videos/Shorts_Ranking_07.mp4) | 45 | 1350 | [편집](../test-output/Shorts48/Delivery/Shorts_Ranking_07.barastudio) · [장면](../test-output/Shorts48/Delivery/Frames/Shorts_Ranking_07.png) · [디코딩](../test-output/Shorts48/Delivery/Reports/Shorts_Ranking_07/Decode.json) |
| [Shorts_Ranking_08.mp4](../test-output/Shorts48/Delivery/Videos/Shorts_Ranking_08.mp4) | 45 | 1350 | [편집](../test-output/Shorts48/Delivery/Shorts_Ranking_08.barastudio) · [장면](../test-output/Shorts48/Delivery/Frames/Shorts_Ranking_08.png) · [디코딩](../test-output/Shorts48/Delivery/Reports/Shorts_Ranking_08/Decode.json) |
| [Shorts_Ranking_09.mp4](../test-output/Shorts48/Delivery/Videos/Shorts_Ranking_09.mp4) | 45 | 1350 | [편집](../test-output/Shorts48/Delivery/Shorts_Ranking_09.barastudio) · [장면](../test-output/Shorts48/Delivery/Frames/Shorts_Ranking_09.png) · [디코딩](../test-output/Shorts48/Delivery/Reports/Shorts_Ranking_09/Decode.json) |
| [Shorts_Ranking_10.mp4](../test-output/Shorts48/Delivery/Videos/Shorts_Ranking_10.mp4) | 45 | 1350 | [편집](../test-output/Shorts48/Delivery/Shorts_Ranking_10.barastudio) · [장면](../test-output/Shorts48/Delivery/Frames/Shorts_Ranking_10.png) · [디코딩](../test-output/Shorts48/Delivery/Reports/Shorts_Ranking_10/Decode.json) |

## 재검증

기존 소스와 이전 단계 테스트 자료가 준비된 Windows 환경에서 실행한다. 쇼츠 전용 검사 파일은 명시적으로 켠 경우만 예시 프로젝트나 출력 자료에 접근한다. 기존 출력은 재생성하지 않고 이미 만든 파일을 확인한다. 완전히 새로 제작할 때는 별도의 작업 사본과 비어 있는 결과 디렉터리를 사용한다.

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run test -- --maxWorkers=2 --testTimeout=120000 --hookTimeout=120000
npm.cmd run build
$env:BARA_SHORTS='1'
node node_modules/vitest/vitest.mjs run tests/shortsCases.test.ts
$env:BARA_RENDER='1'
node node_modules/vitest/vitest.mjs run tests/shortsRender.test.ts
$env:BARA_VERIFY_SHORTS='1'
node node_modules/vitest/vitest.mjs run tests/shortsVerify.test.ts
$env:BARA_SHORTS_PACKAGE='1'
node node_modules/vitest/vitest.mjs run tests/shortsPackage.test.ts
npm.cmd run test:e2e -- shorts.spec.ts --workers=1
npm.cmd run dev
```

## 신규 파일 43개

- src/shared/shorts/analyze.ts
- src/shared/shorts/captions.ts
- src/shared/shorts/compile.ts
- src/shared/shorts/context.ts
- src/shared/shorts/graphics.ts
- src/shared/shorts/ranking.ts
- src/shared/shorts/reframe.ts
- src/shared/shorts/report.ts
- src/shared/shorts/schema.ts
- src/shared/shorts/select.ts
- src/shared/shorts/templates.ts
- src/renderer/src/shorts/Inspector.tsx
- src/renderer/src/shorts/Monitor.tsx
- src/renderer/src/shorts/pipeline.ts
- src/renderer/src/shorts/session.ts
- src/renderer/src/shorts/shorts.css
- src/renderer/src/shorts/Source.tsx
- src/renderer/src/shorts/Workspace.tsx
- docs/CONTEXT_PROTECTION.md
- docs/EDUCATIONAL_SHORTS.md
- docs/HIGHLIGHT_DETECTION.md
- docs/LONG_FORM_ANALYSIS.md
- docs/RANKING_SHORTS.md
- docs/SEMANTIC_SEGMENTATION.md
- docs/SHORTS_BATCH_PRODUCTION.md
- docs/SHORTS_CANDIDATE_SCORING.md
- docs/SHORTS_CAPTIONS.md
- docs/SHORTS_CREATION_WIZARD.md
- docs/SHORTS_DATA_MODEL.md
- docs/SHORTS_EXPORT.md
- docs/SHORTS_GRAPHICS.md
- docs/SHORTS_HOOK_DIRECTOR.md
- docs/SHORTS_PRODUCTION_ENGINE.md
- docs/SHORTS_QUALITY_CHECK.md
- docs/SHORTS_SUBJECT_TRACKING.md
- docs/SHORTS_TEST_REPORT.md
- docs/VERTICAL_REFRAME.md
- tests/shortsCases.test.ts
- tests/shortsPackage.test.ts
- tests/shortsRender.test.ts
- tests/shortsVerify.test.ts
- tests/e2e/shorts.spec.ts
- tests/unit/shorts.test.ts

## 수정 파일 14개

- src/shared/project.ts
- src/main/production/creator.ts
- src/main/production/package47.ts
- src/renderer/src/App.tsx
- src/shared/oneclick/ipc.ts
- src/shared/oneclick/tracks.ts
- src/renderer/src/components/layout/Home.tsx
- docs/DEVELOPMENT_LOG.md
- docs/PROJECT_FORMAT.md
- docs/ROADMAP.md
- docs/SHORTCUTS.md
- docs/USER_GUIDE_KO.md
- tests/examplePipeline.ts
- README.md

## 핵심 질문 10개

| 질문 | 실제 결과 |
|---|---|
| 일반 MP4에서 제작할 수 있는가 | 예. [일반 영상 2편의 앱 배치 결과](../verification/shorts48/Batch.png)와 센서 영상, 한국어 전사를 확인했다. |
| 한 프로젝트에서 여러 편이 나오는가 | 예. 직업 프로젝트 한 개에서 12편을 출력했다. 별도 앱 시험에서는 두 시퀀스를 한 번에 추가했다. |
| TOP 10을 각 순위로 분리했는가 | 예. 10위부터 1위까지 10개 파일과 두 요약본은 위 표에 있다. |
| 가로에서 세로로 바뀌는가 | 예. 1920×1080 자산이 있는 프로젝트에서 1080×1920 결과를 만들었다. [원본 비교 창](../verification/shorts48/Review.png)을 확인했다. |
| 한글과 강조가 영상에 들어가는가 | 예. [순위 장면](../test-output/Shorts48/Delivery/Frames/Shorts_Ranking.png)과 [자기계발 장면](../test-output/Shorts48/Delivery/Frames/Shorts_Motivational.png)에서 확인했다. |
| 로컬 AI 없이 기본 제작이 되는가 | 예. F는 모델 호출 없이 자막·마커·기존 영상으로 900프레임 3개를 만들었다. 모델 미설치 PC의 새 설치 시험은 별도다. |
| 원본이 유지되는가 | 예. 원본 직렬화와 저장 파일을 전후 비교했다. 미디어 가져오기와 시퀀스 추가는 열려 있는 프로젝트의 편집 작업이다. |
| 여러 편을 일괄 출력하는가 | 예. Electron에서 2개 출력 파일과 완료 영수증, 종합 보고서를 검사했다. |
| 다시 편집할 수 있는가 | 예. 새 프로필로 패키지의 샘플을 열었다. 시퀀스와 독립 프로젝트 저장, 실행 취소·다시 실행도 확인했다. |
| 출력 파일이 정상 재생되는가 | 22편 모두 비디오 전체 디코딩 프레임 수와 오디오 디코딩을 확인했고 시작·중간·끝·전환부의 표본을 확인했다. 모든 장치에서의 재생과 전체 사람 청취는 검사하지 않았다. |
