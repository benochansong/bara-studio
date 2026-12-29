# BARA STUDIO 30단계 검증 보고서

## 1. 전체 개발 현황

Windows 11의 실제 앱과 프로젝트 파일, FFmpeg 출력 엔진으로 검증했다. 촬영물을 편집해 납품한 사례와 구분하기 위해 제작 예제, 합성 부하, 인코더 시험을 각각 기록한다. 최종 판정은 아래 품질 기준을 따른다.

## 2. 21~29단계 기능 상태

21~29의 표에 적은 로컬 핵심 경로는 Implemented and Verified로 분류했다. 23의 독립 피치 시프트는 Missing, 26의 설치되지 않은 추가 공급자와 28의 CUDA 실행은 Blocked by Environment다. 부분 지원 경로는 Partially Implemented로 별도 기록한다.

| 단계 | 확인한 범위 | 제한 |
|---|---|---|
| 21 오디오 | 파일 입력, 파형, 클립 편집, 48 kHz 샘플 시계 | 장치 출력 지연과 청취 환경은 별도 |
| 22 믹서 | 채널 스트립, 센드와 버스, 자동화, 솔로, 마스터, 탭 | 버스와 마스터는 선형 합산을 보장하지 않음 |
| 23 효과 | 필터, EQ, 컴프레서, 게이트, 리미터와 지연 보상 | 독립적인 범용 피치 시프트 랙은 없음 |
| 24 음원 | 로컬 음원 등록, 효과음과 배경음 반복 사용 | 온라인 음원 공급은 시험에서 제외 |
| 25 덕킹 | 발화와 감쇠 곡선, 재적용 및 수동 편집 보존 | 모든 음악에서 자연스러운지는 청취 필요 |
| 26 나레이션 | Windows SAPI 합성, 문장 재생성, 테이크 캐시와 배치 | 다른 공급자 및 신경망 음질 미평가 |
| 27 한국어 | 원문과 읽기 분리, 발음 후보, 사전과 금액 | 중의적 표현은 검토 필요 |
| 28 음성 인식 | 실제 Small, CPU int8, 단어 시각, 재시작, 자막 | CUDA 인식 미검증 |
| 29 자동 편집 | 장면 배치, 길이 맞춤, 잠금, 부분 갱신, 한 번의 실행 취소 | 모든 영상의 내용 적합성을 판단하지 않음 |

## 3. 추가 기능

자동 마스터 게인, 음량 추이와 클리핑 위치, 완성 파일 재측정, 묶음 WAV와 영상 프리셋, 장면·자막 경고, 한영 작업 화면, 성능 모드, 무거운 작업 간 경합 제어를 연결했다. [처리 경로](AUDIO_PIPELINE.md)와 [프로젝트 호환성](PHASE_3_INTEGRATION.md)을 참조한다.

## 4. 발견과 수정

- 기존 덕킹 프리셋의 시정수를 바꿀 때 이전 곡선 검증 3건이 실패했다. 저장된 프리셋을 원래대로 두고 신규 작업의 제작 기본값을 분리했다.
- 장문 자동 자막이 세 줄로 넘어가 하단 일부가 잘렸다. 두 줄 안에서 공백을 기준으로 균형을 맞추고 3분 영상을 다시 출력했다.
- 일부 장면 갱신에서 마커 순서가 달라져 기존 덕킹이 무효화됐다. 원래 순서를 보존하고 같은 장면을 부분 수정해 확인했다.
- 미디어 메타데이터 갱신이 마스터 분석을 무효화했다. 편집 수정 번호와 세션, 입력 변경을 확인하도록 고쳤다.
- 끊어진 짧은 인식문 뒤에 대본 비교 위치가 밀렸다. 배치 시각을 기준으로 후보를 다시 찾아 비교했다.
- 예제 제작 과정의 초기 실패에는 자동 언어 값, 읽기 전용 히스토리 상태, 테스트의 잘못된 출력 구간과 FFprobe 필드 이름도 있었다. 원래 판정 기준으로 다시 검사했다.
- 닫기 직전 아직 분석 중이던 WAV가 접근 권한 회수 뒤 요청되었다. 미디어 요청을 먼저 중단하고 열기 취소 시 대기했던 분석을 재개하도록 수정했다.

## 5. 오디오 엔진

44,100·48,000·96,000 Hz 혼합 입력에서 모노와 스테레오, PCM 16·24비트와 Float32의 조합 18개를 출력했다. FFprobe의 코덱, 샘플레이트, 채널과 2초 샘플 수, 실제 비무음 여부와 클리핑을 검사했다. FFmpeg 파일 추출 11종과 무음, 오디오 스트림이 없는 비디오의 오류 경로도 확인했다.

## 6. 믹서

mixer 단위 검사는 채널 복원, 버스 순환·중복 거절, 팬, 다중 경로 지연, 센드와 자동화를 포함한다. 개별 탭과 스템의 실출력은 18절을 참조한다.

## 7. 이펙트

fx 검사는 EQ 밴드별 응답, 필터 기울기, 컴프레서, 피크 제한, 게이트, 디에서, 딜레이, 에코, 리버브, 바이패스·지연 보상, 비정상 수치, 순서와 재생 위치 이동을 포함한다. 음성 채널에 하이패스와 컴프레서를 넣어 두 제작본을 출력했다. 피치와 재생 속도는 공급자 설정과 시간 매핑 지원 범위에 따른다.

## 8. 덕킹

제작 기본값은 음악 12 dB 감쇠, 어택 200 ms, 유지 250 ms, 릴리스 600 ms, 선행 100 ms다. 3분과 20분에서 각각 30개와 300개 발화 구간을 계산했다. 수동 자동화, 발화 병합과 재분석 경로를 별도로 검사했다.

## 9. 음성 생성

로컬 Heami로 30문장과 300문장을 합성해 원음과 가공본 각각 한 쌍씩 등록했다. 생성과 연결까지 각각 106.95초, 842.59초였다. 영어 음성도 별도로 생성했다. 엔진 종료로 진행 중인 합성을 중단하고 앞 문장 파일 바이트와 재시작 후 캐시 적중을 확인했다. 실제 앱 프로세스의 전원 차단과는 구별한다.

## 10. 한국어 발음

지정 문장 15개로 금액, 소수, 날짜와 시각, 단위, 영문 약어, 자격명, 브랜드명과 RX 9070 XT를 검사했다. [읽기와 표기 결과](../test-output/Phase3_Pronunciation/Reports/Pronunciation.json)에 원본과 생성 입력을 구분한다. 금액 동치, 금액 불일치, 내부 반복과 누락 분류는 단위 시험으로 검증했다.

## 11. Whisper와 대본 비교

기존 faster-whisper Small을 CPU int8로 실행했다. 3분은 3청크, 29구간, 218단어, 22.95초였다. 20분은 20청크, 320구간, 1,228단어, 153.83초였다. 별도 75초 시험에서 첫 청크가 끝난 시점에 실제 Worker를 중단했다. 다음 실행은 2개 중 1개, 같은 작업 반복은 2개를 모두 재사용했다. [복구 측정](../test-output/Phase3_Recovery/Resume.json)

| 재비교 | 일치 | 신뢰도 낮음 | 검토 | 삽입 | 누락 의심 | 반복 | 용어 | 연결 안 된 대본 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 3분 | 19 | 4 | 5 | 1 | 0 | 0 | 0 | 2 |
| 20분 | 90 | 161 | 29 | 8 | 16 | 15 | 1 | 3 |

이전 일치 수는 10개와 11개였다. 같은 인식 결과로 비교 기준을 바꾼 수치이며 인식 정확도나 발음의 합격률이 아니다. 짧은 인식 조각과 빠진 대본은 청취가 필요하다.

## 12. 자동 자막

주 제작본은 테이크 시각과 화면용 원문을 사용했다. 음성 인식 뒤 효과를 바꾸면서 이전 결과를 시각 입력에서 제외한 사실을 확인했다. 별도 검증에서는 믹서 구성 뒤 인식 결과를 연결하고 동기화를 다시 실행했다. [3분](../test-output/Phase3_Word_Check/Review.json)은 28개 자막에 202단어, [20분](../test-output/Phase3_Word_Long/Review.json)은 296개 자막에 1,114단어가 연결됐다. [3분 강조 영상](../test-output/Phase3_Word_Check/Exports/Whisper_Captions.mp4)을 추가 출력했다. 20분 강조본은 편집 프로젝트로 저장했다. SRT·WebVTT·JSON을 다시 읽고 문구와 시작·종료 프레임을 대조했다. TXT는 문구만 보존한다.

## 13. 영상과 음성 오차

| 실출력 | AAC 대 WAV 최대 오차 | 프레임 환산 | 자막 시작 / 종료 최대 오차 |
|---|---:|---:|---:|
| 3분 | 11 샘플 | 0.006875 | 0.481875 / 0.498750 |
| 20분 | 7 샘플 | 0.004375 | 0.499375 / 0.496875 |

각각 9개 위치에서 음성 파형의 상관을 이용했다. 자막은 샘플 기준 배치와 프레임 양자화 차이다. 별도로 64×36 마커 영상에서 23.976, 24, 25, 29.97, 30, 50, 59.94, 60 fps와 세 샘플레이트를 조합했다. 시작, 10초, 30초, 1분, 3분, 5분, 10분, 15분과 20분 직전까지 216지점의 최대 절대 오차가 0.000639프레임 이내였다. AAC 첫 패킷 −1,024와 건너뛴 1,024샘플을 고려해 디코딩 길이를 확인했다. [24개 조건](../test-output/Phase3_Markers/Results.json)

## 14. 마스터링

| 길이 | 적용 전 LUFS / dBTP | 적용 게인 | MP4 및 마스터 WAV LUFS / dBTP | LRA | 클리핑 |
|---|---|---:|---|---:|---:|
| 3분 | −22.6 / −8.6 | +6.6 dB | −16.0 / −2.0 | 4.7 LU | 0 |
| 20분 | −23.5 / −7.8 | +5.9 dB | −17.6 / −1.9 | 3.4 LU | 0 |

Documentary의 목표는 −16 LUFS와 −1.5 dBTP다. 20분은 피크 보호를 우선해 목표보다 1.6 LU 낮게 출력했다. [계산과 사용자 승인](AUDIO_MASTERING.md)

## 15. 3분 제작

미래를 바꾸는 5가지 산업 기술을 일곱 장면으로 구성했다. 오프닝과 마무리는 15초씩, 본문은 각 30초다. 영상 5개, 이미지 7개, 텍스트 10개, 오디오 57개, 전환 5개와 자막 30개다. 75개 등록 자료 중 45개가 클립에 사용됐다. [프로젝트](../test-output/Production_Demo_03M/Production_Demo_03M.barastudio) · [전체 검사](../test-output/Production_Demo_03M/Reports/OutputSync.json)

## 16. 20분 제작

미래 산업과 기술직의 변화를 도입과 마무리 각 1분, 본문 6개 각 3분으로 구성했다. 20개의 1분 묶음에 300개 문장과 장면을 배치했다. 등록 자료 628개 중 328개를 참조해 영상 150개, 이미지 150개, 자막 300개, 모션 제목 60개, 오디오 470개, 전환 299개를 만들었다. 사진과 영상은 반복 사용한다. 저장본을 다시 열고 152번째 장면의 영상을 교체해 부분 동기화와 실행 취소·다시 실행을 검사했다. [프로젝트](../test-output/Production_Demo_20M/Production_Demo_20M.barastudio) · [편집 전](../test-output/Production_Demo_20M/Before_edit.barastudio) · [부분 갱신](../test-output/Production_Demo_20M/Reports/Partial.json) · [전체 검사](../test-output/Production_Demo_20M/Reports/OutputSync.json)

## 17. 실제 MP4 출력

기존 Render Engine과 작업 큐를 사용했다. 두 파일 모두 1920×1080, 30 fps, libx264와 AAC 48 kHz 스테레오다. [180초](../test-output/Production_Demo_03M/Exports/Production_Demo_03M.mp4)는 5,400프레임, 16,761,625바이트, 123.116초였다. [1,200초](../test-output/Production_Demo_20M/Exports/Production_Demo_20M.mp4)는 36,000프레임, 117,873,202바이트, 1,339초였다. 최종 보고서 경고는 두 건 모두 비어 있다. [프리셋 시험](../test-output/Phase3_Presets/Exports/)에서는 Full HD 30·60, 4K 30, 세로형 30, 720p 초안의 3초 구간과 오디오 마스터를 출력했다. 4K 장시간 시험은 수행하지 않았다.

## 18. 개별 WAV

[3분 출력 폴더](../test-output/Production_Demo_03M/Exports/)와 [20분 출력 폴더](../test-output/Production_Demo_20M/Exports/)에 Narration, Background_Music, Sound_Effects, Ambient, Master_Mix WAV와 같은 이름의 프로젝트별 SRT, VTT, TXT, JSON이 있다. 각 WAV는 48 kHz 스테레오 PCM 24비트이며 채널당 각각 8,640,000개와 57,600,000개 샘플이다. 네 스템을 합쳐 승인 게인을 반영한 뒤 전체 채널과 모든 샘플을 대조했다. 정규화된 최대 절대 오차는 각각 9.83×10⁻⁷과 8.95×10⁻⁷이었다. [번호가 붙은 기본 스템과 형식 시험](../test-output/Phase3_Mix_검증/Exports/)

## 19. 성능과 메모리

[측정 방법과 결과](PERFORMANCE_REPORT.md)에 실제 제작, 편집 밀도, UI 지연과 메모리를 구분했다. 스트레스 프로젝트의 3만 단어는 합성 입력이다.

## 20. AMD 및 CPU

[Ryzen·Radeon 880M·RTX 5060 Laptop 환경의 실인코딩](../test-output/Phase3_Mix_검증/Hardware.json)에서 H.264·HEVC·AV1의 AMF와 NVENC를 확인했다. QSV는 실패했고 libsvtav1은 없다. CPU libx264·libx265·libvpx-vp9·libaom-av1을 확인했다. CPU 대체 경로로 두 제작본을 출력했다. RX 9070 XT와 Intel 실기기는 이 PC에 없다.

## 21. Windows

Windows 11 Pro 10.0.26300, 한국어 폴더와 공백이 포함된 프로젝트 경로에서 Electron, FFmpeg, FFprobe, Python, SAPI, Small을 실행했다. 한국어 이름의 WAV도 열고 출력했다. 281자 한글·공백 경로에 WAV를 복사하고 FFprobe로 PCM 16비트, 48 kHz, 모노를 읽었다. 계정명 자체는 영문이다. USB 실제 탈착, Intel 장치와 긴 경로에서 전체 편집 과정은 확인하지 않았다. 임시 폴더 이름 변경으로 저장소 접근 실패를 모의했다.

## 22. 자동화 검사와 재현

`npm ls --depth=0`, `npm run typecheck`, `npm run lint`, `npm test -- --maxWorkers=2`, `npm run build`, `npm run test:e2e`, `npm run dev`를 사용한다. 개발 실행은 사용자 설정과 현재 테스트 앱에 영향을 주지 않도록 별도 사본과 임시 프로필에서 확인했다. 실행 성공 시 창 준비 로그를 남기고 해당 테스트 창만 닫았다.

로컬 제작 검증은 저장소 루트에서 아래 순서로 실행한다. 기존 Windows 음성, FFmpeg와 Small 모델이 필요하며 파일을 자동으로 다운로드하지 않는다. 생성 파일이 있을 때 같은 이름으로 덮어쓰지 않고 재검사하는 시험이 있으므로 새 출력이 필요하면 먼저 별도 경로에 보관한다.

```powershell
.tools\speech\runtime\Scripts\python.exe -B python\speech\test_worker.py -v
node_modules\.bin\vitest.cmd run tests/phaseVoice.test.ts
node_modules\.bin\vitest.cmd run tests/phaseProduction.test.ts
node tests/fixtures/verifyPhase3.mjs Production_Demo_03M
node tests/fixtures/verifyPhase3.mjs Production_Demo_20M
node_modules\.bin\vitest.cmd run tests/phaseMarkers.test.ts tests/phaseMix.test.ts tests/phaseStress.test.ts
node_modules\.bin\vitest.cmd run tests/phaseHistory.test.ts tests/phaseReview.test.ts tests/phasePresets.test.ts
node_modules\.bin\vitest.cmd run tests/phaseResilience.test.ts tests/asrFiles.test.ts
```

### 회귀 요구 60개와 근거

묶음 번호는 프롬프트의 항목 번호다. 서로 다른 시험에서 같은 동작을 확인했더라도 독립적인 통과 건수로 합산하지 않는다.

| 번호 | 실제 검사 | 주된 근거 |
|---|---|---|
| 01~04 | 파일 가져오기, 파형, 채널·레이트 변환 | audio.spec, audio, phaseMix, asrFiles |
| 05~09 | 분할·트림·크로스페이드·볼륨·팬 | audio.spec, audio-tools.spec, mixer, phaseHistory |
| 10~12 | Mute, Solo, 버스 경로 | mixer, console.spec, mixer.spec |
| 13~17 | EQ, Compressor, Limiter, Noise Gate, Bypass | fx, mixer, fx.spec |
| 18~20 | LUFS, True Peak, 마스터 제안 | phase3, phase3.spec, phaseProduction |
| 21~22 | 자동 감쇠와 중복 방지 | duck, duck.spec, sync |
| 23~25 | 문장 분리·부분 생성·캐시 | tts, phaseVoice, phaseResilience |
| 26~28 | 표기, 숫자·금액, 사용자 사전 | korean, phaseVoice, korean.spec |
| 29~31 | 공급자, 변환, 단어 시각 | speech, phaseVoice, phaseReview |
| 32~35 | 생성, 줄바꿈, 내보내기, 대본 비교 | subtitles, speech, phase3, phaseReview |
| 36~41 | 화면 배치·영상과 이미지 길이·부분 갱신·잠금·수동 자막 보호 | sync, phase3, phaseProduction |
| 42~45 | 실행 취소·다시 실행·저장·재실행 | history, project, phaseHistory, phase3Recovery.spec |
| 46~49 | WAV, MP4, 시간 오차, 장시간 제작 | phaseProduction, phaseMarkers, phaseMix, verifyPhase3 |
| 50~54 | 취소, Worker 종료, 누락 미디어, 캐시, 수정 충돌 | engineQueue, engine.spec, asrFiles, phaseResilience, sync, history |
| 55~58 | 메모리, 임시 파일, 기존 출력 보호, 한글 경로 | phase3Recovery.spec, phaseResilience, engineGuards, phaseMix |
| 59~60 | 미리보기 대 출력, PHASE 1·2 유지 | camera.spec, color.spec, animation.spec, phase2.spec, render.spec 및 전체 회귀 |

### 23~24. 생성·수정 파일

아래 파일 목록은 시작 시점과 최종 작업 폴더를 비교해 작성했다. 작업 시작 전부터 Git main에 커밋이 없고 원격 추적 참조가 사라진 상태라 Git의 미추적 목록 전체를 이번 변경으로 계산하지 않았다. 제작물과 측정 기록은 본문 링크를 따른다.

## 25. 알려진 문제

[제약과 대처](KNOWN_ISSUES.md)를 참조한다. 구조 검사만으로 검은 프레임·발화 누락·모든 글자 경계 문제를 잡을 수 없다. 자동 대본 비교는 청취 후 검토한다.

## 26. 미완성 및 시험 한계

모든 작업의 정지·재개, 개별 오류 재시도, 예상 시간과 우선순위는 부분 지원이다. 독립 피치 시프트 랙, 장치별 오디오 모니터 보정과 전체 효과의 모든 조합에 대한 미리보기·출력 일치 검사는 완료되지 않았다. 하드웨어 전원 차단, 실제 저장 매체 제거와 비정상 종료 이후의 모든 상태 복원은 보증하지 않는다.

## 27. 설치 항목

현재 PC에서는 기존 프로젝트 내 Node, Electron, FFmpeg, FFprobe, Windows 음성, Python의 faster-whisper와 CTranslate2, 사용자가 승인한 로컬 Small을 재사용했다. 30단계에서 추가 패키지, 유료 키나 새 모델은 필요하지 않았다. 다른 PC는 [Small 준비](WHISPER_INSTALLATION.md)와 Windows 한국어·영어 음성 설치 상태를 확인한다.

## 28. 실행 방법

프로젝트 루트의 [START_BARA_STUDIO.bat](../START_BARA_STUDIO.bat)를 실행하고 Ctrl+O를 누른 뒤 위 예제를 고른다. Ctrl+Shift+A → 마스터링에서 측정한다. Ctrl+M → 전문 오디오 스템을 선택하면 출력할 파일을 확인할 수 있다. [한국어 실습](USER_GUIDE_KO.md)

## 29. 청취와 기기별 확인

최종 납품 전에는 대본 금액과 고유명사, 낮은 신뢰도 발화, 노이즈와 호흡 사이의 덕킹, 색과 자막 안전 영역을 확인한다. 사용 중인 스피커의 지연과 실제 대상 편집기로 WAV를 가져온 결과는 해당 환경에서 별도로 확인한다.

## 30. PHASE 4 진입 판정

로컬 제작 경로의 다음 단계 개발에 진입할 수 있다. 검증 범위 밖의 장치와 장애 유형 때문에 PHASE 3 전체 검증 완료나 배포 인증으로 표시하지 않는다. 다음 작업은 [기존 경계](PHASE_4_PREPARATION.md)를 바탕으로 진행한다.

### 24개 품질 기준

| 번호 | 상태 | 근거 |
|---|---|---|
| 01 | PASS | npm run dev 격리 실행, 프로덕션 Electron 실제 창 |
| 02 | PASS | 새 프로젝트, 저장, 최근 목록과 복원 |
| 03 | PASS | 로컬 오디오 가져오기, 다시 가져오기 및 다중 레이트 |
| 04 | PASS | 파형과 샘플 선택 표시 |
| 05 | PASS | 10트랙, 500클립 재생·탐색 |
| 06 | PASS | 믹서, 버스 경로, 스냅샷, WAV |
| 07 | PASS | 핵심 DSP와 짧은·긴 효과 세션 |
| 08 | PASS | 자동 믹스, 미리듣기, 긴 프로젝트에서 제거·복원 |
| 09 | PASS | 실제 Windows 로컬 음성 생성, 문장 재생성, WAV |
| 10 | PASS | 한국어 표기 15개, 사전 미리듣기와 실제 배치 |
| 11 | PASS | 설치된 Small CPU int8 실제 실행 |
| 12 | PASS | 자동 자막, 형식별 재입력, 72프레임 영상 대조 |
| 13 | PASS | 기존 54프레임과 최초 생성 14프레임의 비교, 장시간 샘플 검사 |
| 14 | PASS | 마스터링 제안, A/B, 승인·취소, 최종 음량 |
| 15 | PASS | 1080p MP4 두 편과 각 프리셋 구간 |
| 16 | PASS | 역할별 WAV, 전체 믹스, 18개 형식 |
| 17 | PASS | 3분 5,400프레임, 채널당 8,640,000샘플 |
| 18 | PASS | 20분 36,000프레임, 채널당 57,600,000샘플 |
| 19 | PASS | 저장, 닫기, 다시 열기, 백업과 복구 시험 |
| 20 | PASS | 프로젝트 단위 17개 편집 전후, 대규모 동기화, 히스토리 UI |
| 21 | PARTIAL | 시험한 장애에서 손실이 없었으나 물리적 정전, USB 분리와 모든 강제 종료 경로 미확인 |
| 22 | PASS | 빌드와 핵심 시험 성공, 최초 실패와 재시도는 아래 집계 |
| 23 | PASS | 실행한 범위에서 미해결 Critical 오류를 발견하지 않음 |
| 24 | PASS | 이전 단계 편집, 자막, 색, 카메라, 속도, 전환, 재생과 출력 시나리오 |

### 횟수, 실패와 재검증

- 의존성 확인, TypeScript, ESLint, 프로덕션 빌드 및 별도 소스 사본에서 npm run dev의 창 준비를 확인했다. Python Worker 4개 통과.
- 병렬 단위 시험은 실제 FFmpeg VFR 45프레임 검사가 5초를 넘겼다. 이 시험을 단독으로 재검증했다. 줄바꿈 호환 시험을 추가한 최종 `npm test -- --maxWorkers=1`은 36개 파일에서 2,105개 통과, 0개 실패, QSV 1개 건너뜀이다. 실행 시간은 396.72초다.
- 전체 Electron 88개 최초 실행은 83개 통과, 5개 실패였다. 첫 4개는 시간 초과였다. 제한 변경 없이 별도 프로필에서 오디오 편집 30.5초, 믹서 기록 40.8초, 이력 관리 53.8초, 500클립 재생과 PCM 취소 39.5초로 각각 통과했다.
- 다섯 번째는 기존 프로젝트를 다시 계산할 때 자동 줄바꿈이 바뀌어 발생한 실제 화면 불일치였다. 동일 프리셋과 문구에서는 저장된 줄바꿈을 유지하도록 수정했다. [기존 54프레임](../verification/sync/comparison.json)의 최대 전체 평균 절대 차이는 4.565, 하단은 5.140이었다. [첫 생성 14프레임](../verification/sync/initial.json)도 통과했다. 비교 기준 8과 12를 그대로 사용했다.
- 별도 신규 UI 시험 두 건에서 성능 모드와 10회 반복 해제를 검증했다. 초기에는 프로젝트 열기 확인 대화상자와 축소 상태가 시험을 막았다. 테스트 프로젝트만 승인하고 화면을 확대한 뒤 확인했다. 닫기 시점의 미디어 404 오류 두 건을 추적해 분석 종료 순서를 수정했다. 수정 후 열기·닫기 10회 오류 0건을 확인했다. 88개를 같은 빌드에서 한 번에 모두 재실행했다는 의미는 아니다.
- 별도 제작 시험은 phaseVoice 3건, phaseProduction 2건, phaseMarkers의 24가지 조합, phaseMix 2건, phasePresets 1건, phaseReview 2건, phaseHistory 1건, phaseStress 1건, phaseResilience 3건, asrFiles 1건이 각각 최종 통과했다. 같은 자료 재활용과 필터 재실행은 중복 집계하지 않았다.

## 신규 파일

- `src/shared/renderPresets.ts`
- `src/main/engine/workload.ts`
- `src/main/mixer/measure.ts`
- `src/shared/mixer/mastering.ts`
- `src/shared/mixer/preflight.ts`
- `src/shared/mixer/stems.ts`
- `src/renderer/src/audio/master.css`
- `src/renderer/src/audio/Master.tsx`
- `src/renderer/src/audio/MeterReport.tsx`
- `src/renderer/src/audio/work.ts`
- `src/renderer/src/audio/WorkList.tsx`
- `src/renderer/src/components/engine/Performance.tsx`
- `tests/phaseHistory.test.ts`
- `tests/phaseMarkers.test.ts`
- `tests/phaseMix.test.ts`
- `tests/phasePresets.test.ts`
- `tests/phaseProduction.test.ts`
- `tests/phaseResilience.test.ts`
- `tests/phaseReview.test.ts`
- `tests/phaseStress.test.ts`
- `tests/phaseVoice.test.ts`
- `tests/e2e/phase3.spec.ts`
- `tests/e2e/phase3Modes.spec.ts`
- `tests/e2e/phase3Recovery.spec.ts`
- `tests/fixtures/correlation.mjs`
- `tests/fixtures/phaseMedia.ts`
- `tests/fixtures/phaseScript.ts`
- `tests/fixtures/verifyPhase3.mjs`
- `tests/unit/phase3.test.ts`
- `docs/AI_VOICE_WORKFLOW.md`
- `docs/AUDIO_MASTERING.md`
- `docs/AUDIO_PIPELINE.md`
- `docs/KNOWN_ISSUES.md`
- `docs/PERFORMANCE_REPORT.md`
- `docs/PHASE_3_INTEGRATION.md`
- `docs/PHASE_3_TEST_REPORT.md`
- `docs/PHASE_4_PREPARATION.md`

## 수정 파일

- `README.md`
- `src/preload/index.ts`
- `src/shared/bridge.ts`
- `src/shared/engine.ts`
- `src/shared/integrations.ts`
- `src/shared/project.ts`
- `src/main/audio/mix.ts`
- `src/main/audio/service.ts`
- `src/main/engine/service.ts`
- `src/main/mixer/loudness.ts`
- `src/main/render/engine.ts`
- `src/main/render/plan.ts`
- `src/main/speech/service.ts`
- `src/main/tts/service.ts`
- `src/shared/audio/ipc.ts`
- `src/shared/duck/presets.ts`
- `src/shared/mixer/board.ts`
- `src/shared/mixer/engine.ts`
- `src/shared/mixer/schema.ts`
- `src/shared/speech/compare.ts`
- `src/shared/speech/transcript.ts`
- `src/shared/sync/audio.ts`
- `src/shared/sync/draft.ts`
- `src/shared/sync/engine.ts`
- `src/shared/sync/subtitles.ts`
- `src/shared/tts/plan.ts`
- `src/renderer/src/audio/audio.css`
- `src/renderer/src/audio/Inspector.tsx`
- `src/renderer/src/audio/playback.ts`
- `src/renderer/src/audio/Sources.tsx`
- `src/renderer/src/audio/Wave.tsx`
- `src/renderer/src/duck/Panel.tsx`
- `src/renderer/src/features/commands.ts`
- `src/renderer/src/features/media.ts`
- `src/renderer/src/features/projects.ts`
- `src/renderer/src/hooks/usePlayback.ts`
- `src/renderer/src/i18n/en.json`
- `src/renderer/src/i18n/ko.json`
- `src/renderer/src/mixer/MixCheck.tsx`
- `src/renderer/src/preview/provider.ts`
- `src/renderer/src/preview/render.ts`
- `src/renderer/src/speech/jobs.ts`
- `src/renderer/src/stores/preferences.ts`
- `src/renderer/src/subtitles/jobs.ts`
- `src/renderer/src/sync/Workspace.tsx`
- `src/renderer/src/tts/jobs.ts`
- `src/renderer/src/components/engine/Common.tsx`
- `src/renderer/src/components/engine/Export.tsx`
- `src/renderer/src/components/engine/Panels.tsx`
- `src/renderer/src/components/engine/Presets.tsx`
- `src/renderer/src/components/engine/state.ts`
- `src/renderer/src/components/preview/Settings.tsx`
- `tests/examplePipeline.ts`
- `tests/fixtures/verifySync.mjs`
- `tests/unit/sync.test.ts`
- `docs/AUDIO_STEM_EXPORT.md`
- `docs/AUTO_SYNC_ENGINE.md`
- `docs/DEVELOPMENT_LOG.md`
- `docs/ROADMAP.md`
- `docs/SHORTCUTS.md`
- `docs/SPEECH_RECOGNITION.md`
- `docs/USER_GUIDE_KO.md`
