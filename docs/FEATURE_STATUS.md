# 60단계 · 1.0 기능 점검표

시험 빌드 0.10.0-alpha.0 · 20261229014716 · Windows x64

개발 요청 60의 4절에서 정한 12개 그룹 103행을 그대로 배열했다. 자동 자막은 두 그룹에서 각각 다룬다. 01–58 단계의 세부 요구 총수는 별개다. 18번 위치에 17번 문서가 중복 제출돼 전체 원문 기준의 총수는 산출할 수 없다.

|분류|행 수|해석|
|---|---:|---|
|Verified|76|명시한 동작을 단위, 통합, UI 또는 실제 출력에서 확인했다. 모든 기능을 설치본에서 재현했다는 의미는 아니다.|
|Partial|21|일부 경로만 구현됐거나 실험하지 못한 주요 동작이 있다.|
|Requires External Dependency|6|별도 프로그램, 모델 또는 음성이 필요하다. 단위 시험만으로 실서비스를 인증하지 않는다.|
|Unsupported|0|전체 행 단위로 제외한 항목은 없다. 부분 기능의 미지원은 행에 명시했다.|
|Missing|0|구현 흔적이 전혀 없는 독립 행이 확인되지 않았다. 필수 세부 기능이 모두 갖춰졌다는 판정은 보류한다.|
|Blocked|0|전체 행 단위로 조사할 수 없는 항목은 없다. 환경별 차단은 별도 기록한다.|

지정한 동작을 확인한 비율은 76/103, 73.79%다. 나머지 27행에는 미검증 범위가 있다. 기능별 가중치는 주지 않았다. 외부 계정 실호출과 완전 자동 생성, 미지원 장치와 미검증 경로는 정식 지원 범위로 세지 않는다.

## 01 — Project Management

|기능|판정|근거 또는 제한|
|---|---|---|
|프로젝트 생성|Verified|설치본 한글 새 프로젝트|
|프로젝트 열기|Verified|설치본과 예제 다시 열기|
|프로젝트 저장|Verified|마커를 저장한 파일을 재파싱|
|자동 저장|Verified|recovery54 자동 복사본|
|프로젝트 백업|Verified|이전 저장본과 손상 보호|
|프로젝트 복원|Verified|crash54 · 복구 사본 검증|
|프로젝트 패키징|Partial|선택한 로컬 원본 묶음, 모든 외부 참조 동봉 미확인|
|다중 시퀀스|Verified|large53 · 다중 시퀀스 직렬화|

## 02 — Media Management

|기능|판정|근거 또는 제한|
|---|---|---|
|영상 가져오기|Verified|설치본 MP4|
|이미지 가져오기|Verified|editor 및 CANVAS 그래픽|
|오디오 가져오기|Verified|Growth·Pulse WAV와 오디오 시험|
|미디어 라이브러리|Verified|editor · 미디어 등록 및 선택|
|미디어 검색|Verified|library·media · 한영 질의와 태그 필터|
|미디어 재연결|Verified|media · 원본 다시 연결 후 ID 보존|
|프록시|Verified|proxy52 · 원본과 대체본 선택|
|캐시 관리|Verified|cache52 · 한도와 보존 로직|

## 03 — Professional Video Editing

|기능|판정|근거 또는 제한|
|---|---|---|
|멀티트랙 타임라인|Verified|timeline · 여러 트랙|
|영상 자르기|Verified|timeline · 연결 클립 자르기|
|클립 이동|Verified|timeline · 배치·트림|
|속도 조절|Verified|시간 매핑과 원본 범위 계산|
|정지 화면|Verified|고정 프레임과 소리 정책|
|오디오 연동|Verified|편집에서 연결된 소리 유지|
|클립 복제|Verified|클립 복제와 새 식별자|
|중첩 시퀀스|Verified|large53 · 중첩 길이·오프셋 계산|
|실행 취소 및 다시 실행|Verified|편집 기록과 다시 실행|

## 04 — Motion Graphics

|기능|판정|근거 또는 제한|
|---|---|---|
|Transform|Verified|transform · 크기와 위치|
|Keyframe|Verified|설치본 확대와 회전 키|
|Animation|Verified|animation · 보간과 렌더링|
|Camera Motion|Verified|데모 90–110초 카메라 이동|
|Parallax|Verified|Cinematic · 전경과 배경 레이어|
|Transition|Verified|Welcome · 두 이미지 사이 전환|
|Text Animation|Verified|데모 30–50초 한영 타이틀|
|Motion Presets|Verified|공장 프리셋 적용과 저장|
|Logo Animation|Partial|로고 포함 이미지의 확대, 전용 로고 도구 미확인|

## 05 — Text & Subtitles

|기능|판정|근거 또는 제한|
|---|---|---|
|한글 및 영어 텍스트|Verified|데모 한영 그래픽|
|자동 자막|Requires External Dependency|Whisper 실행 환경과 모델 별도|
|수동 자막|Verified|직접 만든 자막 큐와 시간 편집|
|이중 언어 자막|Verified|두 언어 트랙 보존과 출력|
|단어 강조|Partial|단어 시각 일치 의존, 전체 스타일 미검증|
|SRT|Verified|subtitles · SRT 타이밍|
|WebVTT|Verified|subtitles · WebVTT 설정과 화자|
|영상 자막 합성|Verified|완성 MP4의 자막 합성|

## 06 — Color & Compositing

|기능|판정|근거 또는 제한|
|---|---|---|
|기본 색보정|Verified|color · 노출과 채도|
|고급 색보정|Verified|color · 휠과 선택 색상|
|LUT|Verified|color · 1D·3D 보간 및 재가져오기|
|Mask|Verified|데모 110–130초 타원 블러|
|Blend Mode|Partial|일반 미디어 합성 범위, 트랙 매트 제한|
|Chroma Key|Partial|일부 색과 투명도 검사, 실사 전수 미검증|
|Privacy Mask|Partial|59에서 마스크 90프레임 픽셀 검사, 60에서 같은 장면의 가림 성능 미재인증|

## 07 — Audio Production

|기능|판정|근거 또는 제한|
|---|---|---|
|오디오 믹서|Verified|mixer · 라우팅과 솔로|
|오디오 파형|Verified|pcmWave · 파형 및 캐시|
|음량 조절|Verified|페이더와 피크|
|EQ|Verified|fx · 대역과 자동화|
|Compressor|Verified|fx · 어택, 릴리스, 니|
|Limiter|Verified|fx · 임계값·지연|
|Noise Reduction|Partial|처리 로직, 다양한 실녹음 청취 결과 미확인|
|Audio Ducking|Verified|duck · 감지와 감쇠|
|오디오 자동화|Verified|mixer · 기록과 재생|
|개별 트랙 WAV 출력|Verified|combinations59 · post-pan WAV 4개|

## 08 — AI Production

|기능|판정|근거 또는 제한|
|---|---|---|
|AI 대본 작성|Requires External Dependency|로컬 Ollama와 모델 별도, 59에서 실추론|
|자료 조사|Partial|출처 관리, 외부 실시간 검색 미검증|
|스토리보드|Verified|스토리보드 데이터와 장면 구성 단위 시험|
|이미지 프롬프트|Verified|장면별 문안 생성과 어댑터 단위 시험|
|AI 이미지 생성|Requires External Dependency|ComfyUI와 체크포인트 별도, 59에서 실생성|
|내레이션|Requires External Dependency|설치된 Windows 음성 또는 별도 제공자 필요|
|음성 인식|Requires External Dependency|Python 및 Whisper 모델 별도|
|자동 자막|Requires External Dependency|인식 환경 필요, 편집은 수동 가능|
|자동 동기화|Verified|sync · 자동 타이밍 계획과 충돌 보호|
|캐릭터 일관성 관리|Partial|인물 참조와 기록, 장면 간 동일성 미인증|

## 09 — AI Director

|기능|판정|근거 또는 제한|
|---|---|---|
|자동 영상 구성|Partial|자동 배치와 잠금, 전체 재구성 제한|
|카메라 연출|Partial|카메라 계획과 실제 모션, 자동 콘티 전수 미검증|
|장면 전환|Partial|전환 계획과 컷 출력, 예외 조합 잔여|
|모션그래픽 연출|Partial|그래픽 생성과 적용, 전 자동 연출 미검증|
|차트 생성|Verified|뉴스 예제와 데모의 차트 및 카운터|
|순위 영상 제작|Verified|Career 편집과 순위 영상 출력 표본|
|자동 영상 제작|Partial|로컬 작업·체크포인트, 실계정 일괄 실행 제외|
|쇼츠 제작|Partial|세로 영상 출력, 자동 얼굴 추적은 제한|
|썸네일 제작|Verified|thumbnail · 편집 가능한 디자인과 출력 로직|

## 10 — BARA Integration

|기능|판정|근거 또는 제한|
|---|---|---|
|BARA CANVAS|Partial|표준 이미지·선택 레이어 교환, 직접 동기화 미지원|
|BARA ENGINE|Partial|장면 일부와 카메라 교환, 외부 렌더 명령 미지원|
|연결된 에셋|Verified|canvas56 · 잠금, 누락, 버전|
|3D 장면|Verified|scene57 · 기본 장면과 미리보기|
|시네마틱 카메라|Verified|카메라 데이터 및 렌더링한 장면|
|물리 시뮬레이션 캐시|Partial|제한된 베이크·렌더 영상, 실시간 물리 왕복 미지원|
|그래픽 및 영상 교환|Verified|CANVAS 파일 전달과 ENGINE 영상 사용|

## 11 — Rendering

|기능|판정|근거 또는 제한|
|---|---|---|
|MP4|Verified|설치본 MP4 디코딩|
|H.264|Verified|H.264, 프레임 수와 길이|
|지원되는 추가 영상 코덱|Verified|HEVC·AV1 각 1초 단편|
|Full HD|Verified|1920×1080 · 30fps|
|4K|Verified|3840×2160 · 10초|
|세로 영상|Verified|1080×1920 · 30초|
|오디오 출력|Verified|AAC 스테레오와 WAV|
|GPU 가속|Partial|시험 PC 인코더 검사, Intel QSV 미확인|
|렌더링 대기열|Verified|출력 작업 완료와 실패 상태|
|렌더링 복구|Partial|설정 복원 후 처음부터 재시작, 중단점 이어쓰기 미지원|

## 12 — Application

|기능|판정|근거 또는 제한|
|---|---|---|
|영어 및 한국어|Verified|en·ko 키와 locale55 UI|
|환경 설정|Verified|언어와 지역·복구 설정 보존|
|사용자 단축키|Partial|일부 단축키 변경, 모든 명령 재지정 미확인|
|안전 모드|Verified|설치본 --safe-mode|
|프로그램 설치|Verified|격리 HKCU 시험 설치|
|버전 관리|Verified|실제 표시 버전·메타데이터와 소스 지문|
|프로그램 제거|Verified|시험 제거와 원본 보존|
|도움말|Verified|홈·편집 F1과 빠른 시작, 진단 이동|

## 확인 자료

각 시험명은 tests/unit, tests/e2e, tests 내 파일을 뜻한다. qa-results/unit/tests.json에서 개별 단위 항목을, qa-results/reports/QA_SUMMARY.json에서 소스와 실행 범위를 확인할 수 있다. 앱 설치본 결과는 release/reports/Installed60-*.json, PACKAGED_TEST.json, LIFECYCLE.json에 따로 기록한다. 이전 결과의 전수 표본은 docs/qa/FEATURE_TRACEABILITY_MATRIX.md와 QA59_REPORT.md에서 확인한다.

## 지원 범위 결정 보류

제품 요구 자체는 유지한다. 파일 교환을 앱 간 전체 실시간 통신으로 분류하지 않는다. 기어 영상은 물리 엔진이 실시간으로 동작한 결과로 계산하지 않는다. 로컬 모델 59단계 실측은 별도 이력이다. AI 실계정과 요금 검증, 모든 글꼴·효과·기기 조합, 전체 명령 단축키 재지정, 원격 자동 업데이트는 현재 공개 지원 대상에서 제외하고 결정 근거를 추가로 확인한다.
