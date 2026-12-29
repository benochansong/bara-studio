# BARA STUDIO · 40단계 전체 결과 보고서

2026-12-28 · Windows x64 · 0.10.0-alpha.0 개발본

**판정 PARTIAL**. 로컬 편집, 실제 모델별 실행과 3종 전체 길이 MP4 출력을 확인했다. 대표 이미지, 시험용 대본, 이미 제작된 음원과 설명 그래픽을 사용했다. 외부 스톡 확보와 모든 근거 검토를 포함한 주제 하나의 무인 납품 과정은 검증되지 않았다.

## 1–5. 개발 범위와 수정

1. 기존 Electron·React·TypeScript 앱, Python 작업자, FFmpeg 엔진과 프로젝트 형식을 유지했다. 세부 단계, 실기록·모의, 남은 문제와 우선순위는 [01–40 점검표](PHASE_4_INTEGRATION.md)에 있다.
2. Phase 1은 편집과 저장·렌더, Phase 2는 모션·자막·색·합성, Phase 3은 음성·믹싱·동기화, Phase 4는 조사·대본·시각 자료와 제작 통합이다. 각 단계의 제약을 유지했다.
3. 31–39의 독립 시험은 [공급자별 기록](AI_PROVIDER_STATUS.md)과 아래 표에 연결했다.
4. [마법사](AI_PRODUCTION_WIZARD.md), [프리셋 10종](PRODUCTION_PRESETS.md), [20단계 파이프라인](AI_PRODUCTION_PIPELINE.md), 검토·재처리·[체크포인트](PRODUCTION_CHECKPOINTS.md), [품질 검사](PRODUCTION_QUALITY_CHECK.md), 실제 생성 파일별 패키지, [연출 제안 인터페이스](PHASE_5_PREPARATION.md)를 추가했다. 신규 의존성이 없다.
5. AI 단축키 충돌, VFR 검사 시간 초과, 오디오 프레임 반올림으로 인한 겹침 오탐 78건, 챕터 도입 간격 손실, 동시 음성 목록 조회, FFmpeg 및 모델 탐색 대기, 음성 배치 직후 문장 연결 변경 오인을 수정했다. 1샘플 충돌 검사를 추가했다. 자동 저장은 기본 해제다. 예제 경로 권한 문제는 프로젝트별 Media 사본으로 해결했다. 설정 변경 후 다른 주제의 대본·과거 음성 인식·변경된 자동 믹스를 재검토한다.

## 6–20. 구성 요소별 근거

|항목|판정과 결과|
|---|---|
|6 AI 실행|기존 공급자 레지스트리, 사용량 기록, 작업자와 큐를 재사용했다. 검토와 실행을 분리했다.|
|7 Ollama|공식 Windows 0.40.26, qwen3:4b가 한국어를 생성했다. 새 프로젝트에서 산업용 로봇 주제 → 대본 → 12장면·문안 4개·검색 계획 → 저장. [실제 미승인 초안](../test-output/Phase4_Ready/NewTopic.barastudio).|
|8 외부 API|OpenAI·Anthropic·Gemini·호환 서비스의 모의·루프백 요청, 예산·승인·취소·마스킹 시험. 유료 실계정 생성은 실행하지 않았다.|
|9 조사|[35단계](RESEARCH_TEST_REPORT.md)에서 공개 검색·Q-Net 6쪽 등 원문 추출, 로컬 자료와 한글 OCR. 40에서 가상 통계 파일의 원문·수치 대조와 PDF·DOCX 왕복. C의 출처 6건을 사실 검증 완료로 계산하지 않았다.|
|10 대본|[34단계](SCRIPT_TEST_REPORT.md) 한국어 3편 생성과 별도 교정본. A와 D·E는 테스트 원고, B·C는 앞 단계 원고를 재활용했다.|
|11 분할|[36단계](STORYBOARD_TEST_REPORT.md)와 현재 시간 계획. D 7챕터·150장면, 60분 모의 1,000장면.|
|12 문안|[37단계](VISUAL_PROMPT_TEST_REPORT.md)의 스타일·의상·참조와 일괄 초안을 재사용했다. D의 45건은 문안이다.|
|13 이미지|[38단계](IMAGE_GENERATION_TEST_REPORT.md) 로컬 ComfyUI와 SD 1.5 실생성 11장. 인물 외모와 배경 일관성에는 한계가 있다.|
|14 스톡|[39단계](STOCK_MEDIA_TEST_REPORT.md) 로컬 동영상 검색·구간 승인·출처와 [60초 출력](../test-output/BARA_STOCK_39/Exports/Stock39.mp4). 원격 다운로드는 모의 서버에서 검증했다.|
|15 음성|실제 Windows Heami SAPI. D 150문장, E 13문장. 원문과 발음 정보를 분리했다.|
|16 인식|Small CPU int8. D 153구간, E 13구간. 제작 화면에서 합성부터 인식까지 별도 3문장 실행. [화면](../verification/ai/ProductionSpeech40.png).|
|17 자막|실제 나레이션 기준 원문 큐와 SRT·WebVTT. 인식 문장과 원문 분절 수가 다를 수 있다. 음성 인식 후 믹스가 변경된 파일은 최신 입력과 재대조가 필요하다.|
|18 타임라인|검토한 보드 샷과 실제 클립을 연결한다. 예제 조립은 테스트 코드와 기존 배치 엔진도 사용했다. 미검토 보드 샷은 승인 수에 포함하지 않았다.|
|19 카메라·전환|A 카메라 7, 전환 5. D 카메라 150, 디졸브 149. E 카메라 13, 컷 12.|
|20 오디오|A·D·E 배경음·효과음, 자동 믹스와 마스터 설정. 출력별 클리핑 검출 0건. 편집실 청취 품질은 별도다.|

## 21–27. 실제 결과와 파일

프로젝트 루트 기준으로 아래 파일을 연다. 각 프로젝트 옆 Media와 문서 폴더를 함께 보관한다. 첫 실행은 포함 미디어 읽기를 허용해야 한다. 이 PC에서 971개 참조를 별도 사본으로 구성하고 크기, 재열기, 편집 요약값을 검사했다. 5편마다 최신 검사 결과와 대본·출처·자막·문안·스토리보드 등 16개 파일을 기록했다. MP4는 별도 Exports 폴더에 있다.

|시험|편집 파일|실제 출력|프레임 / 샘플|크기 bytes|통합 LUFS / dBTP|렌더 초|
|---|---|---|---|---:|---|---:|
|21 A 기술 3분|[프로젝트](../test-output/Phase4_Ready/Production_Demo_03M/Production_Demo_03M.barastudio)|[MP4](../test-output/Phase4/Production_Demo_03M/Exports/Production_Demo_03M.mp4)|5,400 / 8,640,000|17,318,422|−16 / −2|127.850|
|22 B 자기계발|[프로젝트](../test-output/Phase4_Ready/Balanced_Growth_Production/Balanced_Growth_Production.barastudio)|편집 초안|목표 16,860|—|—|—|
|23 C 직업 안내|[프로젝트](../test-output/Phase4_Ready/Career_Guide_Production/Career_Guide_Production.barastudio)|편집 초안|목표 27,000|—|—|—|
|24 D 기술 20분|[프로젝트](../test-output/Phase4_Ready/Full_Production_20M/Full_Production_20M.barastudio)|[MP4](../test-output/Full_Production_20M/Exports/Full_Production_20M.mp4)|36,000 / 57,600,000|125,805,480|−16.9 / −1.9|876.010|
|25 E 로봇 쇼츠|[프로젝트](../test-output/Phase4_Ready/AI_Shorts_60/AI_Shorts_60.barastudio)|[MP4](../test-output/AI_Shorts_60/Exports/AI_Shorts_60.mp4)|1,800 / 2,880,000|6,069,333|−16.5 / −1.9|59.830|

26–27. 표의 MP4 세 편 모두 H.264와 AAC, 30 fps, 48 kHz 스테레오이며 검사 수준 full, FFprobe 스트림과 길이를 확인했다. A·D는 1920×1080, E는 1080×1920이다. 실제 렌더 로그는 각 MP4의 상위 프로젝트 폴더 Reports/Render_Report.json에 있다. 예제 옆 최신 Reports/Quality_Report.md는 편집 상태를 별도로 표시한다.

- A는 도입 15초, 본문 각 30초 5개, 끝 15초다. 한국어 30문장, 12개 화면, AI 산업 삽화와 로컬 시험 미디어, 제목·표시를 사용했다. [렌더 기록](../test-output/Phase4/Production_Demo_03M/Reports/Render_Report.json)
- B는 균형잡힌 성장, 8챕터, 90장면, 음성 90문장·자막 90개다. 실제 551.861초로 562초보다 10.139초 짧다. 챕터 사이 쉼과 마지막 화면 유지 길이를 검토한다. 대표 인물 이미지 두 장 중 한 샷 204프레임을 배치했다. 전편 화면 확보는 남았다. [시간 비교](../test-output/Balanced_Growth_Production/Timing.json)
- C는 127장면·131샷, 실제 680.603초로 900초보다 219.397초 짧다. 자막 96개와 직종 제목 5개·비교 문구를 배치했다. 공식 페이지 6개를 연결했으나 근거 연결과 실사 영상이 부족하다. 기존 원고 제목에 ‘새롭게’가 포함돼 주제 재검토도 표시한다. 임금·고용률·자격을 추정하지 않았다. 장시간 정지 화면이나 강제 속도 조정 대신 취재 사례와 확인된 설명을 추가한 뒤 재측정해야 한다. [시간 비교](../test-output/Career_Guide_Production/Timing.json)
- D는 60 + 210×5 + 90초 전체다. 150개 시각 구간과 자막 150개, 음악 50클립·효과음 7개, 챕터 제목 7개다. 목표 배분 60/45/15/15/9/6은 확보 결과가 아니다. 실제로는 이전 SD 1.5 산업 삽화와 설명용 그래픽 위주이며 어절 사이가 아닌 문장 사이에 약 3~4초의 긴 여백이 있다. 8·245·615·1,000·1,197초 화면 확인. 실사 다큐의 완성 판정은 보류한다. [렌더 기록](../test-output/Full_Production_20M/Reports/Render_Report.json) · [제작 화면](../verification/ai/Production40-D.png)
- E는 로봇을 주제로 세로 그래픽, 강조 자막 13개, 모션 제목 3개를 썼다. 실제 인물 촬영본의 자동 얼굴 보호 크롭은 시험하지 않았다. [렌더 기록](../test-output/AI_Shorts_60/Reports/Render_Report.json)

## 28–35. 계측과 복원

28. [전용 마커 원시 결과](../test-output/Phase4_Markers/Results.json)는 별도 20분 소형 시험 영상 8개 프레임률 × 3개 샘플률이다. 실제 인코딩·디코딩 후 240지점을 대조했다. 30 fps / 48 kHz에서는 0·1·10·30·60·180·300·600·900초 및 35,998번 프레임의 표시 시점과 오디오 펄스가 모두 일치했다. 각 오차와 시작 대비 끝 누적 오차는 0프레임, 0 ms였다. 첫 AAC PTS −1,024, skip 1,024샘플, 초과 0샘플. 전체 조합 절대 최대 0.000639프레임, 약 0.01066 ms다. 전용 펄스는 A~E에 넣지 않았고 이 수치로 대사 인식 정확도를 평가하지 않는다.
29. D 동시 실행 작업 집합 표본 최대 3,169 MiB, GPU 전체 2,282 MiB. ASR 작업자 피크 749,948,928바이트. 이미지 서버 관측 최대 VRAM 3,575,783,088바이트. 전용 앱 RAM의 순간 최대치는 미측정이다.
30. 렌더 시간은 위 표 참조. D는 사전검사 등 포함 시험 약 1,484초다. [부하와 개선 측정](PERFORMANCE_REPORT.md)
31. 실제 이미지 11장 평균 7.93초. 별도 HTTP 시뮬레이션을 합산하지 않았다.
32. 보관한 NewTopic은 Ollama 완료 응답 5회, 보고된 입력 2,081·출력 837토큰, 합계 2,918, 처리 합 10.376초다. 최종 재시험은 입력 2,275·출력 959, 합계 3,234토큰이었다. 유료 생성 호출과 결제 0건. 전기료 및 다른 세션 전체 비용은 미집계다.
33. AMF 인코더 탐지는 지원. 실제 생성은 RTX 5060 Laptop GPU, ASR은 CPU였다. [Radeon 추론 미검증](AMD_GPU_COMPATIBILITY.md).
34. 승인한 격리 자료의 패키지 복사·다른 경로 재열기·클립 수정과 실제 앱의 5개 예제 열기를 확인했다. 외부 원본·키·AI 모델을 임의로 수집하지 않는다.
35. 완료 증거 중복 방지, 입력 변경과 보호 상태, 파일 재시작 복원, 변경된 장면만 갱신을 시험했다. D의 중간 문장 변경과 별도의 3초 연장 시뮬레이션에서 뒤 75개 장면이 각각 90프레임·144,000샘플 이동했다. 잠긴 V1 충돌과 기존 발화·이미지 보존도 확인했다. 음악 게인 변경은 믹스와 렌더를 무효화했다. 전체 실제 음성 재합성부터 재렌더, 의상·외부 스톡·음악 파일 교체 전 과정을 한 번에 시험하지 않았다. [복구 절차](PRODUCTION_RECOVERY.md)

## 36–44. 실행 기록과 다음 단계

36. npm ls --depth=0, npm run typecheck, npm run lint, npm run build 통과. npm run dev는 별도 사본에서 사용자 프로필 경로와 종료 확인만 계측하고 Electron 창 준비(BARA_DEV_READY)를 확인했다. 실제 빌드의 Playwright도 실행했다. 최종 npm test -- --maxWorkers=2는 46개 파일 **2,552 통과·0 실패·1 건너뜀**(323.86초). 별도 제작 5개 파일 46건 중 31건은 위 단위 시험에 포함된다. 나머지 15건은 5편 제작·패키지 5, 이동 사본 5, 부하·백업 3, 장시간 변경 2다. 별도 마커 1, 실제 MP4 전체 렌더 3, D·E 실제 합성·인식 2 등은 실행 비용이 큰 별도 시험이다. 같은 시나리오의 재실행은 통과 수에 더하지 않았다.

37. npm run test:e2e의 15개 선택 시험은 처음 13통과·2실패였다. 공급자 초기 탐색 완료 전 생성을 눌렀을 때 모델이 없는 것으로 판정한 문제를 고치고 통과했다. 자료 조사 가져오기 실패는 빌드 교체와 실행이 겹쳤다. 단독 재시험 및 고정된 최종 빌드에서 재통과했으나 최초 실패 원인은 확정하지 않았다. 최종 제작·재열기·실음성·조사 5건 전부 통과. 중복 제거 후 이번 회귀 범위 **Electron 16건 통과**. Playwright 전체 목록 106건 중 90건은 이 회귀 묶음에서 다시 실행하지 않았다. 단위 시험 1건은 지원되지 않는 하드웨어 인코더 조건부 생략이다. 개발 중에는 재열기 권한, 인식 후 화면 전환 대기, 원문 비교 공백, 타입과 타이밍 검사에서도 실패가 있었고 수정 후 다시 실행했다. 실행 로그는 .tools/finalUnits40.log, finalCases40.log, ui40z.log, ui40Final.log, types40n.log, lint40n.log에 있다.

38. [잔여 문제](KNOWN_ISSUES.md). 외부 계정과 끝까지 자동으로 확정되는 제작, 물리 장애 복구, 공급자별 실제 비용 확정은 검증되지 않았다. 시험 범위에서 미해결 Critical 재현 없음.
39. 이 PC의 시험에는 추가 설치가 필요하지 않다. 새 PC는 기존 Node 의존성, 동봉 FFmpeg·FFprobe, 한국어 SAPI, Ollama, ComfyUI, Python 음성 작업자 환경을 확인한다.
40. 실제 시험 모델은 qwen3:4b, SD 1.5, Whisper Small이다. AMD 전용 구성, SDXL·FLUX, 별도 업스케일 모델 등은 설치·검증하지 않았다.
41. 로컬 실행에는 외부 키가 필요 없다. 온라인 기능은 선택한 서비스의 키만 사용한다. Pexels·Pixabay·Unsplash 및 OpenAI·Anthropic·Gemini·호환 API는 실계정 연결과 서비스별 동의가 남았다.
42. START_BARA_STUDIO.bat → Ctrl+Alt+U → 제작 마법사. [25단계 실행 방법](USER_GUIDE_KO.md#production40)
43. 실제 PC의 오디오 출력 장치, 한국어 발음과 자막, 세로 화면, 다중 모니터 배율, 장시간 재생 성능과 출처·이용 조건을 직접 확인해야 한다.
44. Phase 5의 검토형 연출 제안 개발은 가능하다. 전체 제작 과정의 검증 완료와 무인 배포 판정은 보류한다.

## 시험 그룹과 판정 범위

|번호|검증 근거|제약|
|---|---|---|
|A 01–10|unit/ai, cloud, ollama 및 ai·localAI UI|외부 인증·과금은 모의|
|B 11–20|unit/research 및 research UI|가상 통계·실문서 및 이전 공개 원문|
|C 21–30|unit/writer, production 및 writer UI|실제 장문 전체 길이 자동 일치 미보장|
|D 31–40|unit/storyboard 및 storyboard UI|최종 연출 수동 검토|
|E 41–50|unit/visualPrompt, imageGeneration 및 실생성 기록|일괄 150개 모의|
|F 51–60|unit/stock 및 stock UI|다운로드·원격 오류 모의|
|G 61–70|한국어·음성·덕킹·믹서·productionVoice|실제 SAPI와 Small, 별도 신경망 TTS 제외|
|H 71–80|편집·이력·동기화 및 productionUpdate|부분 시간 변경은 시뮬레이션|
|I 81–90|productionDemo, productionCases, phaseMarkers 및 이전 출력 비교|모든 장면의 프리뷰와 픽셀 전수 비교 미실시|
|J 91–100|복구·원장·productionStress, productionPortable, productionReopen|일부 장애 모의. 100번 전체 무인 제작 미검증|

100개 요구 항목을 자동화 시험 100건으로 환산하지 않는다. **구현 PARTIAL** · 모의 요청 및 부하 시험 PASS(명시 범위) · 로컬 실모델 PASS(명시 모델) · 실제 외부 서비스 PARTIAL(공개 원문 일부, 상용 API BLOCKED) · 실제 출력 PASS(A·D·E) · 추가 실기기 확인 필요.

## 완료 기준 40개

|번호|기능|상태|근거|
|---|---|---|---|
|1|Electron 프로그램|PASS|개발·실제 빌드 실행|
|2|AI 제작 화면|PASS|홈·단축키·한영|
|3|프로젝트 생성|PASS|마법사와 저장|
|4|로컬 AI|PASS|Ollama·Windows 음성·Small|
|5|외부 AI 어댑터|PARTIAL|모의 전송 통과, 실계정 BLOCKED|
|6|자료 조사|PASS|로컬 문서와 공개 원문|
|7|출처와 근거|PARTIAL|기능 확인, 예제의 근거 승인 미완|
|8|실제 AI 대본|PASS|새 주제 로컬 초안|
|9|장문 대본|PARTIAL|구성 및 처리 검증, 목표 분량 차이|
|10|캐릭터·스타일|PARTIAL|참조와 비교, 일관성 검수 필요|
|11|자동 분할|PASS|실제 보드 및 고정 입력|
|12|스토리보드|PASS|편집·저장·재열기|
|13|이미지 문안 일괄|PASS|템플릿·버전|
|14|실제 AI 이미지|PASS|대표 샷 11장|
|15|스톡 검색|PARTIAL|로컬 통과, 원격 실서비스 BLOCKED|
|16|허용 자료 확보|PARTIAL|로컬 시험 자료 한정|
|17|미디어 라이브러리|PASS|승인 자료와 원본 연결|
|18|실제 나레이션|PASS|한국어 SAPI|
|19|음성 인식|PASS|Small CPU int8|
|20|자동 자막|PASS|원문 큐와 내보내기|
|21|음성·화면 시간|PASS|전용 마커 240개 지점|
|22|타임라인 자동 구성|PARTIAL|검토 기반 배치, 실제 예제는 테스트 코드 병행|
|23|카메라|PASS|A·D·E 모션|
|24|전환|PASS|A·D 디졸브|
|25|모션그래픽|PARTIAL|제목과 설명 그래픽, 데이터 자동 검증 별도|
|26|오디오 믹싱|PASS|실제 출력 분석|
|27|배경음 덕킹|PASS|기존 엔진과 감쇠 시험|
|28|출력 전 검사|PASS|제작 검토 및 엔진 사전검사|
|29|MP4|PASS|파일과 스트림 확인|
|30|3분|PASS|5,400프레임|
|31|20분|PASS|36,000프레임, 전체 디코드|
|32|세로 쇼츠|PASS|1,800프레임|
|33|저장·복원|PASS|5편 이동 사본 열기|
|34|체크포인트|PARTIAL|저장된 결과 재개, 물리 장애 미시험|
|35|API 비용 제한|PARTIAL|원장·예약·한도 모의, 실청구와 장면별 한도 미확인|
|36|로컬 전용|PASS|앱 요청 차단, 원격 전송 미발생 시험|
|37|사용자 작업 보호|PASS|잠금·거절·원본과 기존 파일 보존 시험|
|38|Undo·Redo|PASS|Electron 이력·마법사·배치|
|39|핵심 회귀|PASS|실행 범위의 실패 수정 및 재시험|
|40|미해결 Critical|PASS|실행한 범위에 한정|

루트 CHANGELOG.md도 추가했다. 다음 목록은 40단계 시작 시 파일의 수정 시각과 비교한 결과다.

## 신규 파일

- `src/main/production/bundle.ts`
- `src/main/production/service.ts`
- `src/shared/production/director.ts`
- `src/shared/production/ipc.ts`
- `src/shared/production/model.ts`
- `src/shared/production/pipeline.ts`
- `src/shared/production/prepare.ts`
- `src/shared/production/quality.ts`
- `src/shared/production/reports.ts`
- `src/shared/production/timing.ts`
- `src/renderer/src/production/audio.ts`
- `src/renderer/src/production/production.css`
- `src/renderer/src/production/run.ts`
- `src/renderer/src/production/Wizard.tsx`
- `src/renderer/src/production/Workspace.tsx`
- `tests/careerNarration.test.ts`
- `tests/productionCases.test.ts`
- `tests/productionDemo.test.ts`
- `tests/productionMaster.ts`
- `tests/productionPortable.test.ts`
- `tests/productionStress.test.ts`
- `tests/productionUpdate.test.ts`
- `tests/productionVoice.test.ts`
- `tests/productionVoice.ts`
- `tests/e2e/production.spec.ts`
- `tests/e2e/productionReopen.spec.ts`
- `tests/e2e/productionVoice.spec.ts`
- `tests/fixtures/productionCards.ts`
- `tests/fixtures/productionText.ts`
- `tests/unit/production.test.ts`
- `docs/AI_PRODUCTION_PIPELINE.md`
- `docs/AI_PRODUCTION_WIZARD.md`
- `docs/AI_PROVIDER_STATUS.md`
- `docs/LOCAL_AI_SETUP_KO.md`
- `docs/PHASE_4_INTEGRATION.md`
- `docs/PHASE_4_TEST_REPORT.md`
- `docs/PHASE_5_PREPARATION.md`
- `docs/PRODUCTION_CHECKPOINTS.md`
- `docs/PRODUCTION_PRESETS.md`
- `docs/PRODUCTION_QUALITY_CHECK.md`
- `docs/PRODUCTION_RECOVERY.md`

## 수정 파일

- `README.md`
- `src/main/index.ts`
- `src/main/ai/service.ts`
- `src/main/render/engine.ts`
- `src/main/tts/provider.ts`
- `src/main/tts/service.ts`
- `src/shared/ai/ipc.ts`
- `src/shared/ai/project.ts`
- `src/shared/tts/ipc.ts`
- `src/renderer/src/ai/ai.css`
- `src/renderer/src/ai/state.ts`
- `src/renderer/src/ai/Workspace.tsx`
- `src/renderer/src/features/commands.ts`
- `src/renderer/src/components/layout/Home.tsx`
- `tests/examplePipeline.ts`
- `tests/phaseMarkers.test.ts`
- `tests/phaseProduction.test.ts`
- `tests/phaseVoice.test.ts`
- `tests/e2e/stock.spec.ts`
- `docs/AI_COST_MANAGEMENT.md`
- `docs/AMD_GPU_COMPATIBILITY.md`
- `docs/DEVELOPMENT_LOG.md`
- `docs/KNOWN_ISSUES.md`
- `docs/PERFORMANCE_REPORT.md`
- `docs/PROJECT_FORMAT.md`
- `docs/ROADMAP.md`
- `docs/SHORTCUTS.md`
- `docs/STOCK_MEDIA_ENGINE.md`
- `docs/STOCK_MEDIA_TEST_REPORT.md`
- `docs/STOCK_SEARCH_WORKSPACE.md`
- `docs/USER_GUIDE_KO.md`
