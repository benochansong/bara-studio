# 21 · 오디오 엔진 구현 및 시험 보고서

## 1~6. 구현과 구조, 파일 및 지원 범위

20단계 [조건부 통과](PHASE_2_COMPLETION_REPORT.md) 뒤 Phase 3 첫 개발을 진행했다. 오디오 작업공간, 샘플 단위 클립 편집, PCM 파형, 음량 자동화와 무음 편집, 마커와 자막 연결, 스템과 영상 출력을 하나의 프로젝트에 연결했다. 신규·수정 파일은 문서 끝에 분리했다.

**처리 경로**는 승인한 미디어 → Main에서 FFprobe 스트림 확인 → WAV 부분 읽기 또는 FFmpeg 디코딩·시간 매핑·리샘플링 → Float32 스테레오 → 채널 매핑·클립 게인·페이드·자동화·트랙·팬 → 합산 → Web Audio 예약 재생 또는 FFmpeg 출력이다. 상세 구조는 [엔진](AUDIO_ENGINE.md), [시계](AUDIO_CLOCK.md) 및 [파형](AUDIO_WAVEFORM.md)을 참조한다. Main과 Renderer 사이에는 검증된 IPC를 사용한다.

- 입력 검사에서 WAV, MP3, AAC, M4A, FLAC, OGG, OPUS, AIFF, WMA 및 MKV 이중 오디오를 로컬 엔진으로 조사하고 48 kHz PCM으로 읽었다. 총 38개 스트림과 임펄스 샘플 번호 12,345를 확인했다. 영상 음성은 보관함에서 추출하거나 오디오만 배치할 수 있다. 이중 스트림은 언어별로 좌·우 무음 채널이 다른 신호로 검증했다. 근거는 verification/audio/formats.json이다.
- 한글과 공백이 있는 파일명으로 8/16/22.05/32/44.1/48/88.2/96/192 kHz × PCM 16/24비트·32비트 Float 27종을 검사했다. 같은 레이트의 지원 RIFF WAV는 부분 읽기, 다른 형식은 FFmpeg 경로다. 프로젝트는 44.1/48/96 kHz, 기본 믹스는 스테레오다. 다채널 입력은 지원 레이아웃을 스테레오로 변환한다. 독립 서라운드 버스는 없다.

## 7~17. 편집과 재생 검증

- Electron에서 Ctrl+Shift+A로 전환하고 A2 선택, 파형 표시·PCM 확대, 영역 설정, 재생 미터 갱신, 분석·정규화 미리보기와 취소·이력, 1920×1080 영어 및 1366×768 한국어 화면을 확인했다. 측정치는 아래 앱 기록을 참조한다.
- 소스 WAV를 가져와 [123, 185008)만 남기고 상대 위치 96,001에서 분할했다. −6 dB 게인, 페이드 인, −3 dB 제어점, 중앙 크로스페이드를 적용했다. Ctrl+S 후 저장본의 제어점·전환 ID와 다시 연 시작 샘플 123, 게인을 확인했다. 단위 검사에서 같은 프레임 안의 1샘플 트림과 1샘플 음량 변경을 확인했다.
- 페이드 6가지의 양 끝, 반대편과의 길이 제한, 일정 게인 합과 일정 전력 제곱합, 12,001샘플 겹침, 여유분 부족과 세 정렬의 전환 제거를 검사했다. 클립 보간 6종과 채널 매핑·팬·극성·게인 조합도 검사했다.
- 기준 신호는 직접 만든 1 kHz 펄스다. 60초 원본의 샘플 피크 0.6200, RMS 0.05429, 통합 −20.1 LUFS, 트루 피크 −3.1 dBTP, 마지막 단기 −24.1 LUFS, 순간 −20.1 LUFS를 기록했다. 기본 조건에서 무음 47개를 검출했다. A1의 45~50초는 원본 피크 기준 −5 dBFS를 적용했다. 실제 사람의 발화 자연스러움은 검증 대상 밖이다.
- 미터는 선택 클립의 트랙 처리 전 PCM, 선택 트랙, 전체 믹스, 모니터 음량을 구분한다. 4초 근처 버퍼 경계에서 정·역방향 피치 유지와 가변 피치의 RMS, 뮤트 0, 트랙 −6 dB 적용 전후 피크 비율을 확인했다. verification/audio/boundary.json에 남겼다.
- 자동 편집 계획에 16,000샘플 삭제를 적용한 단위 검사에서 연결된 추정 자막이 75→65프레임으로 이동하고 수동 자막은 98프레임에 남았다. 리비전이 달라진 계획을 거부했다. 데모의 자막은 시간 검사용이며 영상에 굽지 않았다. 마커 및 동기화 사용법은 [오디오 동기화](AUDIO_SYNC.md)를 참조한다.

## 18~22. 실제 출력과 AV 동기화

상대 경로의 기준은 BARA Studio 프로젝트 루트다. test-output/BARA_AUDIO_ENGINE_DEMO 및 test-output/BARA_AUDIO_LONGFORM_20MIN에 폴더와 같은 이름의 .barastudio 파일, Media 원본, Exports 결과와 Reports 보고서가 있다. 각 WAV는 0에서 시작하며 첫 신호 전에는 무음이다.

| 60초 Exports 파일 | 첫 검출 샘플 | 최대 절댓값 | 작업 시간 |
|---|---:|---:|---:|
| Narration.wav | 240000 | 0.43841 | 2.361초 |
| Background_Music.wav | 14 | 0.05554 | 2.201초 |
| Sound_Effects.wav | 720001 | 0.23792 | 0.936초 |
| Ambient_Sound.wav | 960014 | 0.02309 | 1.690초 |
| Master_Mix.wav | 14 | 0.69420 | 4.772초 |

모두 48 kHz·24비트 PCM 스테레오, 채널당 2,880,000샘플, 각 17,280,102바이트다. 신호가 들어오는 위치, 구간별 무음·게인·페이드·자동화와 트랙 분리를 비교했다. 네 WAV를 시간 0에서 합친 신호와 마스터의 전 구간 차이는 최대 3 LSB, RMS 0.61783 LSB였다. 실제 재생용 믹서의 9개 반초 구간과 마스터의 최대 차이는 1.49×10⁻⁷, 같은 믹서에 4개 WAV를 다시 넣은 경우 3.58×10⁻⁷이었다. 측정은 장치로 보내기 전이다. verification/audio/monitor.json과 BARA_AUDIO_ENGINE_DEMO.json을 참조한다.

별도로 처음 2초를 Mono_44100.wav(16비트 PCM 모노, 88,200샘플, 0.989초)와 Float_96000.wav(32비트 Float 스테레오, 채널당 192,000샘플, 0.982초)로 출력해 FFprobe로 확인했다.

| 출력 | 길이·규격 | 처리 시간 |
|---|---|---:|
| BARA_AUDIO_ENGINE_DEMO.mp4 | 60초, 1,800프레임, AAC 218,581 bps | 19.690초 |
| 장편 Master_Mix.wav | 1,200초, 채널당 57,600,000샘플, 48 kHz PCM24 스테레오 | 86.131초 |
| BARA_AUDIO_LONGFORM_20MIN.mp4 | 1,200초, 36,000프레임, AAC 255,980 bps | 600.474초 |

두 MP4는 1920×1080 H.264 30 fps와 48 kHz 스테레오 AAC다. 60초는 음악 도입, 5초 기준음, 10초 감쇠, 15초 효과, 20초 환경음, 25초 자동화, 32초 교차, 좌우 이동, 무음, 정규화, 합산과 끝 페이드를 포함한다. 장편은 4개 레인, 효과음 100개, 트랙 제어점 601개, 600초 중앙의 2초 교차, 연결 자막 20개다.

전 구간 디코딩과 영상 밝기·PCM·AAC 기준음 비교에서 유효 지점 46/46 및 1,200/1,200이 일치했다. [시점별 표](AUDIO_SYNC.md)의 최대 오차는 두 파일 모두 0샘플(0ms)이었다. 20단계의 별도 영상과 측정 신호가 다르다.

## 23. 성능과 메모리

Windows 10.0.26300, Ryzen AI 9 365 논리 20개, RAM 약 33.3 GB, Node 24.24.0, Electron 45.8.2, 로컬 FFmpeg 9.1에서 측정했다. tests/audioBench.test.ts에서 동일 조건으로 WAV 부분 읽기 적용 전후를 한 번씩 실행했다. 원자료는 verification/audio/before.json과 after.json이다.

| 항목 | 적용 전 | 적용 후 |
|---|---:|---:|
| 10트랙 첫 0.5초 디코드 및 합산 | 405.47ms | 48.47ms |
| 캐시된 탐색·합산 6회 | 5.38~8.34ms | 4.74~5.79ms |
| 500클립 계획·적용·검사 | 16.80ms | 19.73ms |
| 3,601초 16 kHz 파형 첫 생성 | 751.93ms | 917.78ms |
| 디스크 캐시 재사용 | 6.17ms | 4.73ms |
| Node 프로세스 CPU 사용률 | 5.48% | 6.63% |
| 최대 RSS | 190,232 KiB | 220,300 KiB |
| 시험 경과 | 1,354.57ms | 1,142.48ms |

CPU는 Node 사용자·시스템 CPU 시간을 경과 시간과 논리 프로세서 수로 나눈 값이다. FFmpeg 자식 프로세스나 시스템 전체를 포함하지 않는다. 첫 믹스는 단축됐고 최대 RSS와 일부 작업 시간은 늘었다. 파형 파일은 8,401,920바이트였다. 삭제 후 0바이트와 원본 지문 유지, 분석 시작 후 취소 처리를 검사했다. PCM 풀은 64 MiB 한도에서 읽기 10회, 재사용 60회, 30,720,000바이트를 보유했다. 렌더 풀은 별도 96 MiB다. 풀 해제와 OS의 RSS 회수는 별개이며 장기 누수 부재를 입증하지 않는다.

### 실제 앱 측정

verification/audio/measurements.json은 아래 측정 시점의 기록이다. 이후 전체 회귀 시 개별 JSON과 화면은 새로 기록될 수 있다. Playwright의 작업시간에는 화면 그리기·입력·상태 확인 시간이 포함된다. 장치에서 첫 소리가 난 시각은 측정하지 않았다.

| 10트랙·500클립 1회씩 | 첫 미터 | 39초로 탐색 | 재생 재개 미터 | 일괄 변경 | 누적 예약 지연 |
|---|---:|---:|---:|---:|---:|
| 초기 | 1,905ms | 5,264ms | 1,826ms | 3,442ms | 7 |
| 화면에 표시된 파형 타일 공유 | 1,164ms | 3,698ms | 1,144ms | 2,163ms | 10 |
| 타일 공유와 2초 PCM 블록·4초 선행 예약 | 882ms | 3,933ms | 872ms | 2,273ms | 0 |

마지막 조건에서 초기/두 차례 재생 후 Tab 작업 집합은 264,364/373,244 KiB, Browser는 179,088/179,748 KiB, GPU 프로세스는 1,075,212/663,860 KiB다. 두 번째 표본의 프로세스 CPU 값은 각각 5.50%, 0.88%, 1.17%다. GPU 프로세스의 CPU와 그래픽 장치 자체의 연산 사용률을 구분한다. 동시 작업 등 환경은 통제하지 못했으므로 반복 측정 평균이나 성능 보장은 아니다. 같은 음원을 짧게 잘라 반복한 10개 동시 레인이다. 서로 다른 열 개 음원 검사는 별도 Node 벤치마크에 있다. 음향 장치에서 유실된 샘플 수는 측정하지 않았다.

- 60초 샘플에서 A2 선택부터 파형 확인까지 2,368ms, Space부터 미터 반응까지 2,154ms였다. 20분 프로젝트는 각각 7,998ms, 2,088ms였다. 1분 연속 재생과 9분 59초 및 19분 57초 탐색 후 구간 재생에서 Late 0을 확인했다. 두 지점 영상 표시 94/141ms, 재생 재개 미터 271/177ms였다. 20분 파일 전체를 검사했으며 앱을 통해 20분 연속 청취한 시험은 수행하지 않았다.
- 네 WAV 포함 총 43개 파일로 실행·생성·가져오기·저장까지 6.73초였다. 새 프로젝트 A1~A4에 시작 프레임 0으로 정렬한 저장값을 확인했다. 반복 재생 시작 미터는 962/116/123ms였고 Late 0이었다.
- 별도 39개 WAV를 동시 처리 4개씩 파형 생성한 시간은 2,084ms였다. 생성 파일 합계는 817,860바이트였다. 새 캐시 인스턴스에서 전부 재사용해 타일을 읽고 유한값을 확인하기까지 71.6ms가 걸렸다. 검사 후 해당 시험 캐시를 해제했다.
- 500개 게인을 −24에서 −30 dB로 바꾸고 한 번의 실행 취소와 다시 실행을 확인했다. WAV 출력의 실행 상태에서 취소 후 취소 상태와 최종 파일 미생성을 확인했다. 별도 앱 시험에서 양방향 스크럽, 한글 클립 마커와 연결 자막, 선택 구간 무음 저장을 확인했다.

## 24~25. 실행 검증과 발견한 문제

- 개발 실행에서 BARA STUDIO — Untitled Project 창과 정상 종료를 확인했다. npm run build로 Main·preload·Renderer를 만들고 Playwright로 생성한 앱을 실행했다.
- 최초 전체 E2E 65개 중 64개가 통과했다. 별도 20단계 장편의 48번째 프레임 대기가 시간 초과됐다. 디코더 이벤트가 정지한 경우 현재 상태를 다시 확인하고 준비되지 않은 미디어만 한 번 재로딩하도록 했다. 원인이 OS 부하인지 디코더 자체인지는 확정할 수 없다. 같은 장편 단독 포함 재시험에서 통과했다.
- 오디오 전용 경로에서도 영상 시간 프록시와 오프라인 검사를 거치게 했다. 별개로 3분 샘플의 4,140프레임을 대조하면서 PNG 크기만 알려지고 배경이 그려지지 않는 문제를 찾았다. 모든 이미지의 로딩 완료를 기다리자 같은 프레임 평균 절대오차가 28.51에서 4.01로 줄었다. 기준 12는 변경하지 않았다.
- 모니터가 접히는 레이아웃, 엔진 검사 중 파형 요청, 음원 배치 후 작업공간 전환을 수정했다. 테스트용 복제 프로젝트는 미디어를 임시 프로젝트 내부로 복사해 정상 권한으로 열었다.
- 시간 측정의 이름 충돌, 큰 순간음을 흡수하던 무음 검출, 임시 믹스 파일 정리, 스트림 검사 취소, 반복 경계의 과대 디코드 요청, 피치 유지 블록의 페이드와 준비 구간을 고쳤다. 장편과 데모 출력은 초기 검증 시 생성한 결과이며 후속 재생 최적화 뒤에는 재생 믹서와 보존된 WAV를 재대조하고 임시 프로젝트에서 WAV·MP4 출력을 다시 확인했다.

## 26~27. 한계와 미검증 항목

- 스피커 청취 품질, 물리 출력 지연·언더런, 오디오 장치 분리·교체, 여러 장치 샘플레이트 전환과 실제 한글 IME 조작은 확인하지 않았다. 가상 입력과 PCM·미터·파일 검증을 구분한다.
- 전체 소스 캐시 크기 및 초기 파형 대기, 대형 타임라인 응답, 마커가 걸친 원본의 재사용, 무음 제거 경계 자막, 시간 변형 클립 직접 트림과 크로스페이드에 제한이 있다. 자동 무음 검출은 발화 인식이 아니다.
- 채널 독립 정규화, 출력단 2패스 목표 보정, 별도 서라운드 믹서, 모든 시간 변형·기기·포맷 조합의 완전 일치, 실제 음성을 사용한 품질 평가는 제공하지 않는다. 기존 시간 변형의 피치 유지 방식에는 신호에 따른 음질 차이가 있을 수 있다. 역방향 모니터 J는 영상 중심이다.
- 대량 스템의 일부 작업 실패 시 개별 파일 단위로 완료와 실패를 확인해야 한다. 한 번에 전체 파일을 롤백하지 않는다. 프로젝트의 편집 계획은 일괄 적용 또는 취소된다.

## 28~30. 실행, 재현과 다음 개발

1. 이 Windows 작업 폴더의 START_BARA_STUDIO.bat을 실행한다. Ctrl+O로 위 .barastudio를 열고 Ctrl+Shift+A로 전환한다. A2를 선택하고 파형을 드래그한 뒤 PCM을 누른다. Space와 선택 재생, G·F와 음량 탭을 사용한다. Ctrl+Z로 되돌리고 다른 이름으로 저장한다.
2. Ctrl+M → 오디오만 → 역할별 스템으로 WAV를 만들고 전체 믹스를 별도로 저장한다. 영상 탭에서 H.264와 AAC로 MP4를 만든다. 다른 폴더를 선택해 기준 예제를 보존한다. [사용 설명](AUDIO_WORKSPACE.md)과 프로젝트 루트 verification/index.html의 21번을 참조한다.
3. 개발자 재현 명령은 npm run typecheck, npm run lint, npm run test, npm run build, npm run test:e2e, npm run dev다. 예제 생성기는 node tests/fixtures/audio.mjs, npx vitest run tests/audioRender.test.ts, node tests/fixtures/verifyAudio.mjs, npx vitest run tests/audioBench.test.ts 순이다. 예제 렌더러는 이미 존재하는 출력 파일을 건너뛴다. 처음부터 재생성하려면 별도 깨끗한 작업 사본에서 실행한다.
4. 22단계에서 [공통 처리 지점](AUDIO_ENGINE.md), 트랙 자동화, 개별·역할별 출력과 PCM 미터를 재사용할 수 있다. 전용 믹서 UI와 신호 분기, 플러그인 지연 보상과 마스터 보호, 장치 시험이 남았다.

## 최종 통합 검사

- npm run typecheck와 npm run lint에서 오류가 없었다. npm run test 결과 25개 파일에서 1,164개 통과, 1개 생략이다. 이 중 오디오 단위 검사는 40개다. 직접 실행한 audioBench의 디코딩·마스터 비교·버퍼 경계·성능·일괄 파형 5종 및 audioRender의 60초·20분·추가 출력 3종은 항목별로 실행해 확인했다.
- 후속 전체 npm run test:e2e에서 새로 빌드한 앱을 사용해 68개 중 67개가 한 번에 통과했다(16.6분). 목록은 verification/audio/regression.txt에 있다. 20단계의 5개 프로젝트 28개 프레임에서 평균 색상 오차 4.4943/255, 최대 5.6181/255를 확인했다. 20분 프로젝트의 첫 탐색과 3분 프로젝트의 배경 레이어를 포함한다. 재시작과 복원, 파일 가져오기, 영상·타임라인, 변형·키프레임·카메라·시차·전환·제목·자막·색보정·마스크·합성·시간 매핑·이력·출력을 검사했다.
- 오디오 관련 앱 사례 6개는 모두 통과했다. 장편에서 1분 연속 재생, 599초와 1,197초 두 지점 탐색 표시 72.3ms와 70.1ms, 재생 재개 시 미터까지 257.7ms와 162.6ms였다. 10트랙 500클립의 두 차례 재생에서도 지연 예약 0회였다. 다시 가져온 43개 자산과 4개 스템은 재생 3회에서 지연 예약 0회였다.
- 한 건은 기존 BARA_STUDIO_FIRST_RENDER의 75번 프레임을 비교할 때 로딩 중인 화면을 읽어 13.93/255가 나왔다. 기존 밝기 픽셀 확인과 650ms 대기만으로는 미디어 분석에 따른 재로딩 시점을 피할 수 없었다. 비교하기 전에 캔버스의 data-presented-frame이 요청한 프레임인지 확인하도록 시험을 수정했다. 허용 오차 12와 비교할 프레임은 유지했다.

- 수정 후 npx playwright test render.spec.ts --repeat-each=2로 영상 저장·큐·가져오기 및 미리보기·출력·취소를 각각 두 번 실행해 4/4 통과했다. 75번 프레임은 두 번 모두 3.1257/255, 비교한 9개 지점 최대 4.0991/255였다. 서로 다른 68개 사례에 통과 근거가 있으며 하나의 실행에서 전부 통과한 결과와 구분한다.

## 46개 완료 기준 대조

확인은 아래 근거의 범위에서 동작을 검사한 경우다. 부분 확인은 구현 또는 검증 한계가 있는 항목이다. 모든 조합을 시험했다는 의미는 아니다.

| 번호 | 기준 | 결과 | 근거와 범위 |
|---:|---|---|---|
| 1 | Audio Engine | 확인 | 공통 PCM 처리와 실제 출력 |
| 2 | Audio Workspace | 확인 | 영어·한국어 화면에서 사용 |
| 3 | Multi-track Audio Timeline | 확인 | 영상을 보며 트랙과 클립 편집 |
| 4 | 독립 오디오 트랙 4종 | 확인 | 4개 스템 개별·합산 검사 |
| 5 | 오디오 파일 가져오기 | 확인 | 일괄 43파일 등록·저장 |
| 6 | 영상에서 오디오 추출 | 부분 확인 | 기존 변환기와 오디오 스트림 선택, 모든 컨테이너·코덱 조합은 미검증 |
| 7 | PCM Audio Decoding | 확인 | 38개 스트림 |
| 8 | Audio Clock | 확인 | 분수 프레임률과 샘플 예약 |
| 9 | 영상과 오디오 동기화 | 확인 | 60초·20분 펄스 실측 |
| 10 | 실제 Waveform | 확인 | 소스 PCM과 입력 신호 검사 |
| 11 | Multi Resolution Waveform | 확인 | 해상도 전환·PCM 확대 |
| 12 | Waveform Cache | 확인 | 한 시간 소스 생성·재사용·취소·해제 |
| 13 | 확장 Waveform Editor | 확인 | 클립 및 선택 구간 확대 |
| 14 | Sample Accurate Editing | 확인 | 한 샘플 트림·게인 |
| 15 | Audio Split | 확인 | 96,001에서 분할 |
| 16 | Audio Trim | 확인 | 123~185,008 유지 |
| 17 | Silence Selection | 확인 | 양쪽 소리 사이의 선택 구간을 음소거 |
| 18 | Zero Crossing | 확인 | 양 채널과 방향 단위 검사 |
| 19 | Clip Gain | 확인 | 저장 후 −6 dB 확인 |
| 20 | Volume Envelope | 확인 | 보간 6종·저장·장편 트랙 점 601개 |
| 21 | Fade In | 확인 | 곡선 6종과 파일 신호 |
| 22 | Fade Out | 확인 | 끝점과 파일 신호 |
| 23 | Audio Crossfade | 확인 | 단위 검사와 실제 겹침·제거 |
| 24 | Pan 및 Balance | 확인 | 클립과 트랙 처리 및 좌우 신호 |
| 25 | Channel Mapping | 확인 | 모노·좌·우·교환·극성 |
| 26 | Silence Detection | 확인 | 47개 감지·순간음 유지 |
| 27 | 무음 구간 자동 편집 | 부분 확인 | 조각 편집·리플·계획 검사, 실발화 호흡 품질 미검증 |
| 28 | Audio Normalization | 부분 확인 | 피크 출력·RMS·LUFS 분석, 채널 독립 보정 미구현 |
| 29 | Audio Meter | 확인 | 실제 PCM 피크·레벨 표시 |
| 30 | Audio Scrubbing | 확인 | 양방향 드래그와 미터 갱신 |
| 31 | Audio Marker | 부분 확인 | 클립 마커 샘플·한글 이름 저장, 모든 JSON 왕복 미검증 |
| 32 | Subtitle 연동 | 부분 확인 | 파형 선택 연결, 추정·수동 구분, 삭제 경계 수동 검토 |
| 33 | Time Remapping 연동 | 부분 확인 | 피치·역방향·무음·매핑, 가변속 전 구간의 누락·중복 전수검사 미실시 |
| 34 | 기본 오디오 믹싱 | 확인 | 네 신호 합과 마스터 측정 |
| 35 | 개별 WAV 출력 | 확인 | 네 파일 길이·위치·게인 확인 |
| 36 | Stem Export | 확인 | 역할별 출력과 0프레임 재배치 |
| 37 | 실제 MP4 출력 반영 | 확인 | 두 파일 전 구간 디코드 |
| 38 | AudioEditPlan | 확인 | 직렬화·리비전·재생성·취소 |
| 39 | 일괄 오디오 편집 | 확인 | 500건 미리보기와 적용 |
| 40 | Undo 및 Redo | 확인 | 500건 한 번에 취소·재실행 |
| 41 | 프로젝트 저장 및 복원 | 확인 | 샘플 시작·전환·자동화 복원 |
| 42 | 영어 및 한국어 UI | 부분 확인 | 작업공간 2개 해상도, 실제 IME 미검증 |
| 43 | 장시간 음향 테스트 | 부분 확인 | 20분 파일 전체 및 앱 구간 재생, 실시간 20분 연속 청취 미실시 |
| 44 | 성능 및 메모리 검사 | 부분 확인 | 전후 측정·대량 처리, 장기 누수 및 물리 장치 언더런 미검증 |
| 45 | 기존 영상 편집 회귀 테스트 | 확인 | 회귀와 수정 후 재시험 결과 참조 |
| 46 | 빌드 및 실행 검증 | 확인 | 프로덕션 빌드와 실제 개발 창 실행 |

## 2~3. 신규·수정 파일 목록

20단계 종료 직후와 비교한 로컬 경로다. Git에 아직 최초 커밋이 없어 작업 전 경로와 수정 시각을 사용했다. 포맷 변경도 포함할 수 있다. node_modules와 도구·빌드 캐시, 자동 생성된 원본 및 대용량 출력은 제외했다. 실물 자료는 앞서 기록한 test-output과 verification/audio에 있다.

### 신규 (45)

- `src/main/audio/mix.ts`
- `src/main/audio/service.ts`
- `src/main/audio/wav.ts`
- `src/main/audio/waveform.ts`
- `src/renderer/src/audio/Analyze.tsx`
- `src/renderer/src/audio/audio.css`
- `src/renderer/src/audio/Clip.tsx`
- `src/renderer/src/audio/controls.tsx`
- `src/renderer/src/audio/Detail.tsx`
- `src/renderer/src/audio/Envelope.tsx`
- `src/renderer/src/audio/Inspector.tsx`
- `src/renderer/src/audio/Levels.tsx`
- `src/renderer/src/audio/playback.ts`
- `src/renderer/src/audio/Sources.tsx`
- `src/renderer/src/audio/state.ts`
- `src/renderer/src/audio/Sync.tsx`
- `src/renderer/src/audio/Wave.tsx`
- `src/shared/audio/clock.ts`
- `src/shared/audio/dsp.ts`
- `src/shared/audio/edit.ts`
- `src/shared/audio/ipc.ts`
- `src/shared/audio/model.ts`
- `src/shared/audio/plan.ts`
- `src/shared/audio/wave.ts`
- `tests/audioBench.test.ts`
- `tests/audioRender.test.ts`
- `tests/e2e/audio-tools.spec.ts`
- `tests/e2e/audio.spec.ts`
- `tests/e2e/sound.spec.ts`
- `tests/fixtures/audio.mjs`
- `tests/fixtures/verifyAudio.mjs`
- `tests/unit/audio.test.ts`
- `docs/AUDIO_AUTOMATION.md`
- `docs/AUDIO_CLOCK.md`
- `docs/AUDIO_EDITING.md`
- `docs/AUDIO_ENGINE.md`
- `docs/AUDIO_EXPORT.md`
- `docs/AUDIO_NORMALIZATION.md`
- `docs/AUDIO_SYNC.md`
- `docs/AUDIO_TEST_REPORT.md`
- `docs/AUDIO_TIMELINE.md`
- `docs/AUDIO_WAVEFORM.md`
- `docs/AUDIO_WORKSPACE.md`
- `docs/SILENCE_DETECTION.md`
- `docs/STEM_EXPORT.md`

### 수정 (43)

- `src/main/engine/output.ts`
- `src/main/engine/runner.ts`
- `src/main/index.ts`
- `src/main/media/analysis.ts`
- `src/main/render/engine.ts`
- `src/main/render/graph.ts`
- `src/main/services/files.ts`
- `src/main/time/audio.ts`
- `src/preload/index.ts`
- `src/renderer/src/components/engine/Common.tsx`
- `src/renderer/src/components/engine/Encoding.tsx`
- `src/renderer/src/components/engine/Export.tsx`
- `src/renderer/src/components/layout/Editor.tsx`
- `src/renderer/src/components/layout/Workspaces.tsx`
- `src/renderer/src/components/preview/Monitor.tsx`
- `src/renderer/src/components/timeline/Timeline.tsx`
- `src/renderer/src/components/timeline/Tracks.tsx`
- `src/renderer/src/features/commands.ts`
- `src/renderer/src/features/media.ts`
- `src/renderer/src/history/content.ts`
- `src/renderer/src/hooks/usePlayback.ts`
- `src/renderer/src/preview/engine.ts`
- `src/renderer/src/preview/provider.ts`
- `src/renderer/src/preview/transport.ts`
- `src/renderer/src/stores/editor.ts`
- `src/renderer/src/timeline/actions.ts`
- `src/renderer/src/timeline/editing.ts`
- `src/renderer/src/timeline/placement.ts`
- `src/renderer/src/timeline/ranges.ts`
- `src/shared/bridge.ts`
- `src/shared/engine.ts`
- `src/shared/project.ts`
- `src/shared/render.ts`
- `tests/e2e/render.spec.ts`
- `docs/ARCHITECTURE.md`
- `docs/DEVELOPMENT_LOG.md`
- `docs/PROJECT_FORMAT.md`
- `docs/RENDER_PIPELINE.md`
- `docs/ROADMAP.md`
- `docs/SHORTCUTS.md`
- `docs/USER_GUIDE_KO.md`
- `README.md`
- `verification/index.html`
