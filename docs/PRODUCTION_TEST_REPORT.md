# 47 · 원클릭 AI 영상 자동 제작 검증 보고서

2026-12-28 · Windows · BARA STUDIO 0.10.0-alpha.0 · 로컬 프로젝트 복사본과 독립 Electron 사용자 프로필

## 핵심 질문과 근거

|질문|결론과 검증|
|---|---|
|Generate Video가 작동하는가|예. [요청](../verification/creator47/Creator.png)에서 두 번 연속 클릭해 한 작업만 등록됐고, [검토](../verification/creator47/Review.png)와 승인을 거쳐 [완료](../verification/creator47/Complete.png)했다. CSV는 전체 자동으로 실행했다.|
|유료 API 없이 가능한가|예. A와 CSV는 로컬 전용 요청으로 실행했다. Usage_Report에서 외부 호출·요금 모두 0이다. OS 네트워크를 끊거나 트래픽을 전수 캡처하지는 않았다.|
|직접 작성한 대본을 쓸 수 있는가|예. A의 8문장 중 두 번째를 변경하고 앱 재시작 뒤 [수정 문장과 장면 8개](../verification/creator47/Reopened.png)를 확인했다.|
|촬영 영상 없는 제작이 가능한가|예. [CSV 결과](../verification/creator47/Data.png)는 780개 값으로 움직이는 차트를 만들었다. 배치에서도 그래픽만으로 4개를 출력했다.|
|다시 편집할 수 있는가|예. 편집 파일을 다시 열었고, 별도 실험에서 [편집기에 추가](../verification/creator47/Editable.png)한 시퀀스를 저장, 취소, 저장, 재실행, 저장해 시퀀스 수 2→1→2와 동일 ID를 확인했다.|
|중단 후 이어갈 수 있는가|조건부로 가능하다. [렌더 중 종료](../verification/creator47/Batch.png) 후 같은 입력 프로젝트와 프로필을 열고 [중단된 첫 작업을 재개](../verification/creator47/BatchRecovered.png)했다. 초안과 캐시를 이용하고 인코딩은 처음부터 실행한다.|
|실제로 재생 가능한 MP4인가|예. 6개 대표 결과와 CSV, 배치 4개를 FFprobe로 디코딩했다. 아래 표는 디코딩한 프레임 수다. 자동 품질 검사는 내용의 진위와 인물 동일성까지 판정하지 않는다.|

## 35개 결과

1. **기존 프로젝트 분석 · 구현 및 검증 완료**  
   README, 개발 기록, 로드맵, 작업 지침과 npm 명령, Git 및 작업 폴더를 확인했다. 시작 시 Git에 기준 커밋이 없고 파일이 추적되지 않아 변경 목록은 47번 시작 시점의 파일 목록과 수정 시각을 기준으로 작성했다. 원격 저장소 변경은 없었다. Electron Main, 격리 preload, React·Zustand 상태, Canvas와 FFmpeg를 유지했다.
2. **01~46 상태 · 단계별 분류**  
   아래 조사표와 해당 단계별 검증 보고서를 참조한다. 이전 시험과 이번에 다시 실행한 시험을 구분했다.
3. **구조 · 구현 및 검증 완료**  
   [기존 제작 계획 확장](PRODUCTION_ARCHITECTURE.md)으로 요청 → 사전 검사 → 대본·자료·음성 → 시퀀스 → 편집 → 품질 검사 → 렌더 → 패키지 순서를 연결했다. 동일 프로젝트의 상태 변경과 중복 실행을 검사한다. [요청 스키마](PRODUCTION_REQUEST.md)는 선택형 v1이다.
4. **신규 파일**  
   문서 하단의 신규 파일 목록을 참조한다. 빌드 캐시와 시험 산출물은 코드 목록과 별도로 관리한다.
5. **수정 파일**  
   문서 하단의 수정 파일 목록을 참조한다. 원본 편집 프로젝트와 미디어에는 덮어쓰지 않았다.
6. **라이브러리 · 구현 및 검증 완료**  
   새 의존성은 없다. 기존 zod, fflate, pdfjs-dist, Canvas, FFmpeg·FFprobe와 내장 파일 서비스를 재사용한다.
7. **실제 엔진 · 구현 및 검증 완료**  
   #10 출력과 미디어, #26·27 로컬 음성, #34~37 작가와 보드·문안·검토, #40 플랜, #42~46 카메라·카드·그래프·순위·편집을 연결했다. #38·39는 기존 결과와 이용 조건을 받는다. 각 단계의 사용 여부는 Production_Plan에서 확인한다.
8. **입력 · 부분 구현**  
   주제, 대본, 문서, 표, 사진, 녹음, 기사 원문, 순위, 프레젠테이션, 이야기, 기존 프로젝트, 혼합의 12가지 입력을 모델링했다. 본문과 표, 미디어 선택을 공유한다. TXT·MD·PDF·DOCX·PPTX와 CSV·TSV·XLSX·JSON을 지원한다. 파일별 실행 범위와 [문서 순서 제한](DOCUMENT_TO_VIDEO.md)을 확인한다. URL 자동 수집, 스캔 OCR은 없다.
9. **제작 유형 · 부분 구현**  
   유튜브, 순위, 경제·금융, 직업, 산업 기술, 과학, 자기계발, 감성 에세이, 교육, 데이터, 뉴스, 쇼츠, 사용자 지정. 유형에 따라 공통 동작과 스타일을 공유한다. 기획·안내·보조·반자동·전체 자동·배치·사용자 지정 모드를 선택할 수 있다. 단계별 전용 승인 화면은 제한적이다.
10. **템플릿 · 구현 및 검증 완료**  
    [40개 전체 이름과 범위](PRODUCTION_TEMPLATES.md). 순위 10종, 다큐·분석 10종, 강의·문서 10종, 감성·쇼츠·사용자 10종의 설정 적용과 자료 분리를 검사했다. 40개 개별 영상을 출력한 것은 아니다.
11. **로컬 및 외부 AI · 부분 구현**  
    설치된 qwen3:4b를 127.0.0.1의 Ollama에서 사용했다. [대본 제안](../verification/creator47/LocalProposal.png) 채택 전에는 원문 필드가 비어 있었다. 채택 후 [10장면](../verification/creator47/LocalDraft.png)을 구성하고 [60초 MP4](<../test-output/OneClick47/LocalAI/02_Video/산책을 마친 뒤 노트에 하루를 기록하는 습관.mp4>)와 [편집본](<../test-output/OneClick47/LocalAI/01_Project/산책을 마친 뒤 노트에 하루를 기록하는 습관.barastudio>)을 저장했다. [모델 기록](../test-output/OneClick47/LocalAI/Model_Run.json)의 요청은 캐시 미사용, 38.019초, 입력 196·출력 3,026토큰이며 내부 추론을 포함한다. FFprobe에서 1,800프레임을 읽었다. 질문형 문장이 많아 게시 전에 다듬어야 한다. 기존 외부 연동은 별도 도구에 있다. 제작 요청의 localOnly 값은 true로 고정되며 자동 클라우드 전환과 과금은 차단한다.
12. **촬영 자료 없는 제작 · 구현 및 검증 완료**  
    A와 B는 기존 삽화 2장씩을 사용했다. CSV와 G는 영상 원본 없이 그래픽으로 출력했다. A의 반복 6회와 B의 반복 77회, 구도·해상도 경고가 남았다. B는 ‘균형잡힌 성장’의 안경 쓴 인물 삽화로 구성했다. 48세 여부와 인물 동일성을 보장할 수 없다.
13. **자동 대본 · 부분 구현**  
    주제와 포함할 내용을 질문과 개요로 만들고 사용자가 채택한 문장을 사용한다. C는 가상 기준으로 순위 대본을 재구성했다. B의 창작 원고와 A의 직접 입력 대본은 새 모델 생성량으로 집계하지 않았다.
14. **스토리보드 · 구현 및 검증 완료**  
    발화와 장면을 연결했다. A 8개, B 79개, C 133개, D 150개, E 1개, F 7개다. D는 기존 시퀀스에 있는 컷을 읽었다. 원문이나 시각 자료가 부족한 대본의 내용 품질은 별도 검토한다.
15. **이미지·영상 배치 · 부분 구현**  
    프로젝트 미디어 선택과 자동 매칭, 수동 교체와 잠금을 제공한다. 원본과 승인 상태를 확인하고 제한된 자료는 보류한다. 검색·구매 및 다장면 이미지 생성은 자동 실행하지 않는다.
16. **내레이션과 자막 · 구현 및 검증 완료**  
    B와 C는 Microsoft Heami Desktop 발화·자막 각각 79개와 133개, D의 기존 음성·자막 각각 150개, F는 각각 7개다. A는 자막 8개다. A, E, CSV는 의도적으로 음성이 없고 무음 AAC가 있다. B에서 음성 클립 시작과 장면 시각을 검사했다. 전체 화자와 단어 단위 발음·립싱크는 확인하지 않았다.
17. **카메라와 모션그래픽 · 구현 및 검증 완료**  
    A 카메라 8개와 그래픽 8개, B 79개와 8개, D 150개와 61개가 저장됐다. D는 #46의 기존 프로젝트가 기반이며 차트 0개다. 그래프 검증은 C와 E에서 수행했다.
18. **데이터 시각화 · 구현 및 검증 완료**  
    가상 기업 30곳, 2000~2025년 26개 연도의 자료로 순위 레이스를 출력했다. 순위 프로젝트 경로와 CSV 파일 선택 경로를 각각 시험했다. 표시 값이 서로 교차하는 시점에 일부 숫자가 겹치는 표본이 있다. 단독 카운터의 전 구간 가독성은 미검증이다.
19. **순위 · 구현 및 검증 완료**  
    C는 산업안전관리, 전기설비 유지관리, 공조냉동, 소방설비, 기계설비 유지관리, 데이터센터 운영, 자동화설비, 배관, 용접, 위험물 관리로 구성했다. 가상 점수를 재계산하고 10→1위 순서와 챕터를 대조했다. 그래픽 133개 중 55개가 데이터 그래픽이다. 실제 직업 전망이나 자격 요건 자료로 사용할 수 없다.
20. **자동 편집 · 부분 구현**  
    #46의 전환·리듬·품질·선택 카메라를 적용했다. B에서 전환 58개, D에서 기존 전환 149개를 확인했다. 원본 수동 컷을 임의로 변경하지 않는다. A·C·E·F의 전환 객체는 0개다. 대본에 따른 감정의 적절성 판단은 수동이다.
21. **오디오 믹스 · 부분 구현**  
    48kHz 2채널 출력과 기존 오디오 검사를 사용했다. 측정 통합 음량은 B −23.3, C −23.8, D −16.9, F −24 LUFS다. 모든 파일의 음량이 같은 목표치에 수렴했다고 판단하지 않았다. 사용자 보유 음악·효과음·환경음을 선택할 수 있다. 신규 배경음·스템 생성과 실제 음악 기반 자동 편집은 시험하지 않았다.
22. **진행률 · 구현 및 검증 완료**  
    [제작 센터](PRODUCTION_CONTROL_CENTER.md)가 작업과 렌더 상태를 진행률로 표시한다. 시간은 추정값이다. 완료 영수증과 실제 파일이 있을 때 저장 결과를 복구한다.
23. **중단 및 복구 · 부분 구현**  
    [복구 보고](../test-output/OneClick47/Production_Recovery_Report.json). 앱 종료, 재개, 실제 렌더 취소·일시정지, 사용자 수정과 재실행을 확인했다. 권한 거부, 공간 부족, 음성 타임아웃은 주입 시험이다. 잘못된 표, 음성 부재, 누락 자료, 오래된 요청과 미확인 출처는 검증 계층에서 시험했다. 실제 전원 차단, GPU 장애, 외부 서비스 장애, 원자 저장 중 강제 종료와 장기 누수는 미검증이다.
24. **배치 · 구현 및 검증 완료**  
    [대기열](../test-output/OneClick47/Batch/Queue.json) 5건에 독립 ID를 부여했다. 첫 작업은 재개해 2회 시도, 둘째는 빈 대본으로 의도한 실패, 나머지는 완료했다. 독립된 4개 폴더에서 각각 1280×720, 15초, 450프레임과 저장 프로젝트를 검증했다. 병렬 GPU 작업, 여러 프로젝트의 자동 전환은 제공하지 않는다.
25. **비용 · 부분 구현**  
    로컬 영상 제작 외부 요청 0건, 외부 비용 0원이다. 디스크 사전 검사와 실행 기록을 제공한다. 유료 API 청구 대조, 복수 공급자별 자동 예산 분배, 장치 사용료는 미구현이다.
26. **품질 · 부분 구현**  
    [품질 보고](../test-output/OneClick47/Production_Quality_Report.json). 대표 6편의 FFprobe 전체 프레임 수와 영상·오디오 시간, 시퀀스 지문을 대조했다. 스트림 시작 오차 0초다. FFmpeg로 디코딩해 매초 96×54 회색조 화면 최대값 18 미만 표본은 0개였다. 1초 미만의 검은 구간까지 제외하는 시험은 아니다. 장면별 텍스트와 자료, 실제 추출 화면, 일부 시각 효과를 표본 검사했다.
27. **영상 출력 · 구현 및 검증 완료**  
    아래 표의 파일을 test-output/OneClick47 아래에 저장했다. A, 별도 CSV와 G는 실제 Electron 화면에서 실행했다. B~F는 테스트에서 제품의 제작 함수와 출력 엔진을 직접 호출했다. 별도의 동영상 합성 모형을 사용하지 않았다. C·E·F는 기존 순위 프로젝트를, D는 기존 편집 프로젝트를 입력으로 사용했다.
28. **샘플 프로젝트 · 구현 및 검증 완료**  
    [OneClick_Sample.barastudio](../test-output/OneClick47/OneClick_Sample.barastudio)와 [요청](../test-output/OneClick47/Production_Request.json), [계획](../test-output/OneClick47/Production_Plan.json)을 보존했다. 샘플은 Graphics43의 삽화 원본을 참조한다. 기존 시험 폴더를 따로 옮기면 자료를 다시 연결해야 한다. 6편과 CSV 및 배치의 최종본 11개를 다시 디코드하고 참조 파일이 존재하는지 확인했다.
29. **자동화 · 구현 및 검증 완료**  
    단위 시험 53파일 2,982건 통과, 장치 조건 1건 생략. 이 중 원클릭 전용 24건이다. Electron의 오프라인·배치·CSV·취소와 시퀀스 추가 4건 및 별도 실행한 로컬 AI와 [한국어 문서](../verification/creator47/Korean.png) 2건이 통과했다. [한국어 출력](../verification/creator47/KoreanExport.png)은 테스트용 슬라이드 XML과 노트를 담은 PPTX 입력으로 미리보기와 15초 최종본을 분리했다. 자료 표기의 S2 S1 순서 오류는 비동기 추출 완료 순서로 기록한 것이 원인이었다. 슬라이드 번호순 S1 S2를 검사하도록 보완했다. 6편·요약·저장본/배치 검사 8건 통과. 최종 확인은 npm run typecheck, lint, test, build, test:e2e의 creator.spec.ts 대상, 별도 복사본의 npm run dev에서 진행했다. 장편 검증은 BARA_VERIFY47=1로 tests/creatorVerify.test.ts를 실행했다. 이미 Verification.json이 있으면 영상 크기·시퀀스·버전 대조를 재실행한다. 최초 6편의 전체 디코딩은 보고서 생성 시 수행했다. 전체 Playwright 회귀 묶음은 실행하지 않았다.
30. **성능 · 부분 구현**  
    [실측 JSON](../test-output/OneClick47/Production_Performance_Report.json)과 하단 표를 참조한다. 조립 기록은 69~7,696ms, 렌더는 75.729~1,627.811초로 측정됐다. 음성 캐시, 기존 파일 재사용 및 병행 작업 영향을 포함한다. 검증 Node 프로세스의 최고 RSS 191,936~234,312KiB는 Electron과 FFmpeg를 합친 사용량이 아니다. 장기 누수와 장치별 성능은 미검증이다.
31. **수정 사항**  
    렌더 요청의 잘못된 원본 FPS 표기를 실제 유리수로 교체했다. ‘30만 원’ 같은 출처 누락 수치, 음성 권한 확인, 화면 자료 선택과 장면 잠금, 인코딩 중 상태 문구, 미리보기와 최종 작업 구분, 완료 결과 복구를 수정했다. 사용하지 않은 자료는 사본과 쇼츠 사용 승인에서 제외했다. 대본 제안 시 로컬 전용 정책을 검사한 후 모델 목록을 갱신한다. qwen3:4b가 2,600토큰을 다 쓴 응답은 채택하지 않고 짧은 입력의 한도를 6,000으로 조정했다.
32. **남은 기능 · 부분 구현 및 미구현**  
    현재 부분 재생성은 장면별 문구와 자료 수정, 기존 음성 캐시를 사용한다. 파생 시퀀스와 MP4는 다시 만든다. 모든 단계의 개별 재시작, 자동 병렬 자원 분배, 장편 무중단 재개, OCR과 전체 문서 구조 복원, 인물 동일성 강제, 예산 기반 외부 자동 전환, 별도 오디오 스템은 미구현이다. 고급 설정과 채널 프로필의 모든 조합은 실행 검증 필요 상태다.
33. **실행 조건 · 추가 환경 필요**  
    Windows 로컬 음성, 선택형 Ollama와 ComfyUI, Whisper를 해당 도구에 맞게 준비한다. 외부 구매와 계정·유료 API를 사용하지 않았다. CPU libx264로 출력했다. 지정 AMD 데스크톱, 별도 GPU 고장 상황과 외부 제공자의 실계정 검증은 남았다.
34. **직접 실행**  
    개발 환경에서 npm run dev로 실행한다. 프로젝트 저장 후 Ctrl+Alt+Shift+V → 대본·주제·길이 → 자료 구성 → 영상 제작 → 검토 → 승인 후 출력으로 진행한다. 전체 자동은 시작 전 승인한다. 결과 폴더의 01_Project를 다시 열어 수정한다. [18항목 사용 안내](USER_GUIDE_KO.md) · [내보내기](PRODUCTION_EXPORT.md)
35. **48·49 준비 · 부분 구현**  
    shared/oneclick/report.ts에서 ShortsProductionContext와 08_Reports/Shorts_Context.json을 제공한다. ID, 길이(프레임), 장면, 자막, 마커, 시각 자료와 사용 범위, 주요 문장·제목과 섬네일 후보를 분리한다. 감정 곡선과 오디오 에너지는 빈 배열이며 단어·추적 자료는 입력에 있는 경우만 포함한다. 실제 다중 쇼츠와 섬네일 생성은 후속 단계다.

## 실제 출력과 표본

대표 6개는 모두 30fps, H.264 yuv420p와 AAC 스테레오다. F는 1080×1920, 나머지는 1920×1080이다. CSV와 G는 별도 파일이다.

|영상|길이(초)|프레임|렌더(초)|바이트|저장본과 표본|
|---|---:|---:|---:|---:|---|
|A [OneClick_Offline_Test.mp4](../test-output/OneClick47/OneClick_Offline_Test/02_Video/OneClick_Offline_Test.mp4)|60|1,800|75.729|6,389,187|[프로젝트](../test-output/OneClick47/OneClick_Offline_Test/01_Project/OneClick_Offline_Test.barastudio) · [화면](../test-output/OneClick47/OneClick_Offline_Test/Frame_Offline_Test.png)|
|B [OneClick_Motivational.mp4](../test-output/OneClick47/OneClick_Motivational/Exports/OneClick_Motivational.mp4)|562|16,860|888.204|43,602,380|[프로젝트](../test-output/OneClick47/OneClick_Motivational/01_Project/OneClick_Motivational.barastudio) · [화면](../test-output/OneClick47/OneClick_Motivational/Frame_Motivational.png)|
|C [OneClick_Career_TOP10.mp4](../test-output/OneClick47/OneClick_Career_TOP10/Exports/OneClick_Career_TOP10.mp4)|900|27,000|911.827|29,979,183|[프로젝트](../test-output/OneClick47/OneClick_Career_TOP10/01_Project/OneClick_Career_TOP10.barastudio) · [화면](../test-output/OneClick47/OneClick_Career_TOP10/Frame_Career_TOP10.png)|
|D [OneClick_Documentary.mp4](../test-output/OneClick47/OneClick_Documentary/Exports/OneClick_Documentary.mp4)|1,200|36,000|1,627.811|122,314,098|[프로젝트](../test-output/OneClick47/OneClick_Documentary/01_Project/OneClick_Documentary.barastudio) · [화면](../test-output/OneClick47/OneClick_Documentary/Frame_Documentary.png)|
|E [OneClick_DataVideo.mp4](../test-output/OneClick47/OneClick_DataVideo/Exports/OneClick_DataVideo.mp4)|300|9,000|102.615|36,799,256|[프로젝트](../test-output/OneClick47/OneClick_DataVideo/01_Project/OneClick_DataVideo.barastudio) · [화면](../test-output/OneClick47/OneClick_DataVideo/Frame_DataVideo.png)|
|F [OneClick_Shorts.mp4](../test-output/OneClick47/OneClick_Shorts/Exports/OneClick_Shorts.mp4)|60|1,800|79.327|1,512,341|[프로젝트](../test-output/OneClick47/OneClick_Shorts/01_Project/OneClick_Shorts.barastudio) · [화면](../test-output/OneClick47/OneClick_Shorts/Frame_Shorts.png)|
|E 추가 [CSV 전체 자동](../test-output/OneClick47/CSV/02_Video/OneClick_DataVideo.mp4)|300|9,000|169.721|38,215,451|[프로젝트](../test-output/OneClick47/CSV/01_Project/OneClick_DataVideo.barastudio) · [화면](../test-output/OneClick47/CSV/Frame_CSV.png)|
|G [배치 목록](../test-output/OneClick47/Production_Recovery_Report.json)|15 × 4|450 × 4|개별 기록|개별 기록|[재개 후 화면](../verification/creator47/BatchRecovered.png)|

D의 첫 저장본은 #43의 로컬 생성 이미지 한 장이 검토 대기 상태여서 강화한 권한 검사에서 보류됐다. 공장 내부와 지게차를 그린 삽화를 직접 확인하고 tests/fixtures/review47.ts에서 해당 SHA-256에 한해 테스트 사본의 검토 결과를 기록했다. 변경 전후 렌더 입력 지문이 같고 결과 보고서에 기록된 지문과 일치함을 검사했다. 원본은 유지하며 배포·상업 이용 승인을 의미하지 않는다. 최종 검토 정보는 표의 01_Project 파일에 있다.

H의 취소·일시정지 시험은 [실제 일시정지](../verification/creator47/Paused.png)와 편집 시퀀스 복원을 포함한다. 저장 완료와 영수증 기록이 동시에 중단되면 새 출력 폴더가 하나 더 생길 수 있다. [복구 한계](PRODUCTION_RECOVERY.md)를 참고한다.

## 01~46 기능 조사

분류 범위는 해당 행에 적은 동작이다. ‘검증’은 구현 및 검증 완료, ‘재검증’은 구현 완료 / 실행 검증 필요, ‘부분’은 부분 구현, ‘환경’은 추가 환경 필요, ‘없음’은 미구현이다. 실행 근거는 tests/unit의 같은 이름 테스트와 기존 단계별 보고서다. 원클릭에서 각 도구의 모든 세부 기능을 자동 호출하는 것은 아니다.

|단계|판정|현행 동작과 검증 근거|
|---|---|---|
|01|검증|core와 Electron 홈, 분리된 Main·preload·renderer|
|02|검증|project, files의 저장·재열기와 실제 제작본 복원|
|03|검증|media와 MediaSession, 사진 가져오기와 오프라인 자료 거부|
|04|검증|preview와 실제 검토 캔버스에서 프레임 이동|
|05|검증|timeline, 시퀀스 추가와 영상·음성·그래픽 트랙 보존|
|06|검증|placement와 시퀀스의 프레임 배치|
|07|검증|editing의 자르기 및 트림|
|08|검증|history, historyIntegrity, 생성본 추가 후 취소·재실행|
|09|검증|engineBinary, engineMedia, engineGuards, FFmpeg·FFprobe CPU 경로|
|10|검증|render, engineQueue와 H.264/AAC 실제 출력. 특정 GPU는 별도|
|11|검증|transform, 위치·회전·확대|
|12|검증|animation, 키프레임 평가|
|13|검증|camera, 이미지의 시간별 카메라 동작|
|14|검증|transitions, B와 D의 전환 포함 출력|
|15|검증|titles, 글자와 카드|
|16|검증|subtitles의 큐 및 자막 직렬화|
|17|검증|color의 보정 경로|
|18|부분|별도 18번 지시문은 확인되지 않았다. [2단계 보고서](PHASE_2_TEST_REPORT.md)에 마스크 34개와 실제 출력이 있다. 자동 추적 전 범위는 미검증|
|19|검증|time의 속도·시간 매핑|
|20|검증|integration과 2단계 장편 보고서|
|21|검증|audio, pcmWave의 PCM·클록|
|22|검증|mixer의 믹서 경로|
|23|검증|fx의 오디오 처리|
|24|검증|library의 로컬 자료. 원클릭은 사용자 선택 음원만 사용|
|25|검증|duck, 자동 감쇠와 구간 평가|
|26|검증|tts의 로컬 음성. 한국어 Heami 사용. 외부 합성은 환경 필요|
|27|부분|korean의 발화 정규화와 숫자. 고유명사와 실제 청감은 검토 필요|
|28|검증|speech와 [로컬 인식](SPEECH_TEST_REPORT.md). 새 제작 시 자동 재인식은 생략|
|29|부분|sync의 동기화와 수동 보정. 화자별 입 모양 평가 미검증|
|30|검증|phase3와 [통합 결과](PHASE_3_TEST_REPORT.md)|
|31|검증|ai의 모델 라우팅과 요청 이력|
|32|검증|ollama와 [로컬 실행 기록](OLLAMA_TEST_REPORT.md)|
|33|환경|cloud의 모의 서비스, 결제·실계정은 [별도 조건](CLOUD_AI_TEST_REPORT.md)|
|34|부분|writer의 대본 구성과 검토. 사실 확인된 장문을 항상 자동 생성하지 않음|
|35|부분|research의 근거 상태와 자료 연결. 새 웹 검색과 모든 주장 검증은 수행하지 않음|
|36|검증|storyboard, 원문 분할과 생성된 장면|
|37|검증|visualPrompt, 장면별 시각 문안|
|38|재검증|imageGeneration과 [기존 실모델 기록](IMAGE_GENERATION_TEST_REPORT.md). 이번 경로는 기존 이미지 사용, 신규 모델 호출 미시험|
|39|환경|stock의 로컬 라이선스 검사와 [별도 온라인 조건](STOCK_MEDIA_TEST_REPORT.md)|
|40|검증|production과 [자동 제작 계획](PHASE_4_TEST_REPORT.md). 새 요청에 기존 20단계 재사용|
|41|부분|director와 [연출 결과](DIRECTOR_TEST_REPORT.md). 인물·미술 의미 판단 제한|
|42|부분|cinematic의 카메라와 [CPU 검증](CAMERA_TEST_REPORT_42.md). 수동 영역, 자동 추적 한계|
|43|검증|graphics의 [모션그래픽](GRAPHICS_TEST_REPORT.md)과 편집 가능한 카드|
|44|검증|visualization의 [그래프](DATA_TEST_REPORT.md)와 CSV 780행|
|45|검증|ranking의 [가상 순위 영상](RANKING_TEST_REPORT.md)과 실제 TOP 10 출력|
|46|부분|rhythm의 [신호·규칙 기반 편집](EDITING_TEST_REPORT.md). 음악·감정의 의미 인식은 제한|

프로젝트 v1 호환을 깨는 필수 필드는 도입하지 않았다. 구버전 앱이 새 선택 필드를 거부할 가능성이 있다. 외부 조사·구매·발행의 완전 자동화는 이 경로에 없다.

## 신규 파일 52개

- src/main/production/creator.ts
- src/main/production/document.ts
- src/main/production/package47.ts
- src/shared/oneclick/assemble.ts
- src/shared/oneclick/evidence.ts
- src/shared/oneclick/finish.ts
- src/shared/oneclick/gate.ts
- src/shared/oneclick/ipc.ts
- src/shared/oneclick/layers.ts
- src/shared/oneclick/model.ts
- src/shared/oneclick/plan.ts
- src/shared/oneclick/queue.ts
- src/shared/oneclick/rank.ts
- src/shared/oneclick/report.ts
- src/shared/oneclick/templates.ts
- src/shared/oneclick/tracks.ts
- src/renderer/src/oneclick/Center.tsx
- src/renderer/src/oneclick/creator.css
- src/renderer/src/oneclick/labels.ts
- src/renderer/src/oneclick/post.ts
- src/renderer/src/oneclick/produce.ts
- src/renderer/src/oneclick/Review.tsx
- src/renderer/src/oneclick/runner.ts
- src/renderer/src/oneclick/Script.tsx
- src/renderer/src/oneclick/session.ts
- src/renderer/src/oneclick/Wizard.tsx
- src/renderer/src/oneclick/Workspace.tsx
- docs/BATCH_PRODUCTION.md
- docs/DATA_TO_VIDEO.md
- docs/DOCUMENT_TO_VIDEO.md
- docs/NO_FOOTAGE_PRODUCTION.md
- docs/ONE_CLICK_PRODUCTION.md
- docs/PRODUCTION_ARCHITECTURE.md
- docs/PRODUCTION_CAPABILITIES.md
- docs/PRODUCTION_CONTROL_CENTER.md
- docs/PRODUCTION_COST_MANAGEMENT.md
- docs/PRODUCTION_DEPENDENCIES.md
- docs/PRODUCTION_EXPORT.md
- docs/PRODUCTION_PIPELINE.md
- docs/PRODUCTION_QUALITY_GATE.md
- docs/PRODUCTION_REQUEST.md
- docs/PRODUCTION_TEMPLATES.md
- docs/PRODUCTION_TEST_REPORT.md
- docs/PRODUCTION_WIZARD.md
- docs/SCRIPT_TO_VIDEO.md
- docs/TOPIC_TO_VIDEO.md
- tests/creatorRender.test.ts
- tests/creatorVerify.test.ts
- tests/e2e/creator.spec.ts
- tests/fixtures/habits47.ts
- tests/fixtures/review47.ts
- tests/unit/oneclick.test.ts

## 수정 파일 19개

- src/main/index.ts
- src/preload/index.ts
- src/shared/bridge.ts
- src/main/engine/service.ts
- src/renderer/src/App.tsx
- src/shared/production/model.ts
- src/shared/production/pipeline.ts
- src/shared/production/quality.ts
- src/renderer/src/script/readDocument.ts
- src/renderer/src/components/layout/Home.module.css
- src/renderer/src/components/layout/Home.tsx
- docs/DEVELOPMENT_LOG.md
- docs/PRODUCTION_RECOVERY.md
- docs/PROJECT_FORMAT.md
- docs/ROADMAP.md
- docs/SHORTCUTS.md
- docs/USER_GUIDE_KO.md
- tests/examplePipeline.ts
- README.md
