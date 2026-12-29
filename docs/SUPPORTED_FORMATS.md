# 파일 형식과 재생 범위

|종류|등록과 분석 대상|이 PC에서 확인한 예제|
|---|---|---|
|영상|MP4, MOV, WebM, AVI, MKV, M4V|H.264 MP4와 VP9 WebM 길이 및 썸네일, WebM 원본 재생|
|이미지|PNG, JPG, JPEG, WebP, BMP, GIF, SVG|가로 및 세로 PNG 해상도, 썸네일 및 원본 보기|
|오디오|WAV, MP3, AAC, FLAC, OGG, M4A|PCM WAV와 MP3 길이 및 샘플레이트, WAV 재생|
|자막|SRT, VTT|UTF-8 BOM, UTF-8과 CP949 한글, 구간 및 이스케이프된 텍스트|

확장자는 대소문자를 구분하지 않는다. 파일 유형별 헤더, 시그니처, 자막 구문과 실제 디코딩 결과를 확인한다. 컨테이너가 같아도 코덱과 Electron/Chromium 환경에 따라 재생 가능 여부가 달라진다. 인식 가능한 매체지만 디코딩할 수 없는 경우 지원되지 않는 코덱으로 표시한다. 손상되거나 잘못된 유형은 실패 내역에서 확인할 수 있다. 확인되지 않은 프레임 속도, 회전, 비트레이트 등은 빈 값으로 둔다.

SVG는 정적 이미지로만 취급한다. 스크립트, 외부 참조 등 위험 요소가 감지되면 미리보기를 제한한다. 이미지 최대 128 MiB, 6,400만 픽셀, 한 변 32,768 픽셀, SVG 1 MiB, 자막 4 MiB 제한을 적용한다. SRT와 VTT는 일반 텍스트로 표시하고 인코딩을 수동 선택할 수 있다.

위 예제에 없는 형식과 코덱의 전체 조합, 손상된 모든 매체의 판별은 미검증이다. FFmpeg 또는 FFprobe를 앱 실행에 사용하지 않는다. 테스트 영상·음성·이미지는 테스트 전용 FFmpeg 도구의 testsrc, testsrc2, smptebars, sine 필터로 생성했다.

04에서 H.264/AAC MP4 재생, 무음 60fps 세로 영상, 투명 PNG와 48 kHz WAV, PNG/JPEG/WebP 저장을 확인했다. MP4/MOV/M4V는 제한된 범위의 트랙과 stts 표를 읽어 평균 프레임률, 가변 간격 여부와 오디오 존재를 검사한다. 분할 파일, WebM 등 판정 불가 입력은 프로젝트 FPS를 적용한다. [탐색 정밀도](TIMECODE_SYSTEM.md)를 참조한다.

## 09 · FFmpeg와 FFprobe

[실측 표](FFMPEG_ENGINE.md)를 참조한다. 스트림의 재생 가능 여부와 변환 가능 여부는 다르다. H.264, HEVC, VP8, VP9, AV1, MPEG-4와 ProRes 변환 예제 및 WAV, AAC, M4A, OGG, FLAC, Opus, MP3 출력 예제를 확인했다.
