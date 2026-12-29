# 09 · 미디어 처리 엔진 개발 보고서

## 실행과 구현

Windows x64 10.0.26300, Node 24.24.0, npm 11.21.3, Electron 45.8.2로 작업했다. 시스템 PATH에 FFmpeg와 FFprobe가 없었다. 이전 시험용 영상 생성기는 FFprobe가 없는 오래된 별도 도구였다. 새 npm 의존성 없이 [Gyan Windows 빌드](https://www.gyan.dev/ffmpeg/builds/) 9.1 essentials의 ffmpeg.exe와 ffprobe.exe를 resources/ffmpeg/win32-x64에 두고 동일한 배포본과 실행 파일의 해시를 검사했다. 실제 진단 결과 인코더 222개, 디코더 546개, 출력 형식 목록 188개 이름과 필터 530개가 탐지됐다. [설치](FFMPEG_INSTALLATION.md) · [GPL 및 배포 검토](FFMPEG_LICENSE.md) · [고지](../THIRD_PARTY_NOTICES.md)

- src/shared/engine.ts가 옵션과 요청을 검증한다. src/main/engine/binary, runner, probe, codec, process, output, validate, queue, service가 로컬 도구와 작업을 관리한다. renderer는 옵션 객체와 승인된 미디어 ID만 전달한다. Main이 입력 경로와 세대를 검사하고 셸 없이 옵션 배열로 실행한다. 네트워크 프로토콜, 스크립트 입력과 재생 목록을 허용하지 않는다.
- src/main/media/session.ts의 기존 승인 경로와 범위 스트리밍을 확장했다. src/preload/index.ts는 상태와 미리보기 확인만 중계한다. components/engine이 변환기, 미디어 정보, 하드웨어와 큐를 표시한다. 영어 기본과 한국어 전환을 유지한다.
- [분석](FFPROBE_ANALYSIS.md), [변환](MEDIA_CONVERSION.md), [음원](AUDIO_EXTRACTION.md), [프레임](FRAME_EXTRACTION.md), [프록시](PROXY_MEDIA.md), [실행 가속](HARDWARE_ACCELERATION.md), [큐](PROCESSING_QUEUE.md), [결과 검증](OUTPUT_VALIDATION.md), [오류 처리](MEDIA_ENGINE_TROUBLESHOOTING.md)를 참조한다.
- src/shared/render.ts가 다음 단계의 고정 프로젝트 복제, 시퀀스 출력 범위와 레이어 타입을 정의한다. 편집 화면의 확대율, 커서, 선택과 가이드 상태는 포함하지 않는다.

## 측정과 검증

tests/fixtures/engine.ps1로 10초 1080p30, 720p60, 1080×1920 30fps, 무음, 다중 음성 및 투명 PNG와 48kHz WAV를 생성했다. 한글·공백·괄호를 포함한 파일을 사용했다. tests/unit/engineMedia.test.ts 실행 중 한 차례의 측정이다. 작업 준비와 출력 검증을 포함한다. 이미 분석했던 파일은 캐시를 사용한다. 다른 앱 시험과 실행 시점이 일부 겹쳤으므로 기기 간 순위로 해석하지 않는다.

|처리|시간 ms|출력 바이트|
|---|---:|---:|
|1080p30 기본 분석|80|—|
|720p60 타임스탬프 분석|850|—|
|1080p→720p H.264|1843|2346578|
|60→30fps H.264|2041|3733026|
|640×360 VP9 WebM|4787|705348|
|WAV 스테레오 48kHz|177|1920078|
|MP3|247|241389|
|다중 음성 중 영어 2~5초, 모노 16kHz|216|96078|
|2초 위치 PNG|228|345122|
|1초 간격 PNG 10장|616|3523133|
|대표 썸네일|187|3157|
|필름스트립 첫 요청 / 캐시|243 / 49|1509|
|720p 프록시|1042|2017364|
|미리보기용 MP4|1358|4696957|
|MOV → MP4 스트림 복사|331|14144420|
|1440p24 / 4K30 단일 프레임|300 / 439|525943 / 1212687|
|1080p30 8Mbps CPU libx264|1867|10233128|
|동일 설정 NVIDIA NVENC|3905|11758719|
|동일 설정 AMD AMF|1477|10297046|

원본 17,599,427바이트의 10초 1080p 영상에서 위 세 출력은 각각 10초였다. QSV는 합성 런타임 검사 실패로 이 비교에서 제외했다. 로컬 측정 원본은 verification/engine/outputs/4849d3fb-02e0-4ae8-907a-ba8da37770b6/benchmark.jsonl에 있다. 별도 시험으로 가변 타임스탬프가 있는 실제 45프레임 입력, 분수 FPS와 오디오 기본값, 비정상 입력 거부를 확인했다.

Electron에서 720p 변환과 검증 후 등록, 실행 취소 후 파일 유지, 다시 실행, Source와 Program 실제 시간 진행, 프록시·호환본 재생 확인과 원본 전환, 저장 및 재시작 복원에 성공했다. 4K 작업 취소 후 원본 바이트와 출력 폴더를 비교했다. JPEG 검증 시 불필요한 0초 탐색을 제거했고, 작업 생성 직후 이전 항목이 선택되던 문제를 큐 상태를 즉시 반환해 수정했다.

## 제한

Windows x64 개발 빌드에서 검증했다. 설치형 배포, 다른 운영체제, QSV 동작, 장시간 과열, 강제 전원 차단, 모든 코덱과 다채널 조합은 미검증이다. 표준 Chromium 플레이어는 컨테이너가 선택한 기본 음성으로 재생할 수 있다. 비기본 스트림을 확실하게 미리 들으려면 해당 스트림으로 호환본을 생성한다. 프레임 단위 묶음 디코딩, 자동 흑화면 검출, 무손실 품질 인증, 작업 도중 인코더를 멈췄다가 재개하는 기능은 제공하지 않는다. 설정의 임시 위치는 장치 검사에서만 사용하고 실제 변환은 안전한 마무리를 위해 출력과 같은 볼륨에서 진행한다.

npm run dev 실행과 정상 종료, 타입 검사, ESLint, 빌드가 통과했다. Vitest 전체 377건 통과, 실제 작동하지 않은 QSV 1080p 성능 비교 한 건을 건너뛰었다. 추가한 오류와 VFR 시험 13건은 별도 실행해 모두 통과했다. 프로덕션 빌드 기반 Electron 시나리오 21건 전부가 4.4분에 통과했다. 앱에 도구가 없는 경우와 미디어 변환부터 재시작까지 포함한다.

## 10 · 시퀀스 출력

파일 처리 대기열과 출력 보호, 프로브 결과, 진행률을 [시퀀스 엔진](RENDER_ENGINE.md)에서도 사용한다. 다중 입력을 합성하는 코드는 main/render에 분리했다.
