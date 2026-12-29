# 24단계 음원 라이브러리 구현과 검증

Windows 로컬 개발 환경에서 만든 테스트 전용 데이터입니다. 개인 음원은 수집하지 않았습니다. 결과물은 프로젝트 루트의 `test-output`, 원시 측정값과 캡처는 `verification/library`에 있습니다. 두 경로는 로컬 산출물로 관리합니다.

## 1~4. 구현과 파일 구조

개인 음원과 폴더, 프로젝트 오디오, 합성 WAV를 기존 미디어 권한, 디코더, 타임라인, 히스토리, 믹서와 렌더 큐에 연결했습니다. 새 파일과 수정 경로는 이 문서 끝에 구분해 수록했습니다.

| 모듈 | 책임 |
| --- | --- |
| Main의 library | 사용자가 선택한 파일 확인, 메타데이터 추출, 변경 감시, 중복 검사, 생성, 캐시, PCM 전송, 증빙 및 내보내기 |
| Shared의 library | Item, Note, 권한과 선택적 미디어 참조, 정규화 검색, 합성·신호 분석, 추천 및 편집 계획 |
| Renderer의 library | 영어·한국어 UI, 워커 검색, 가상 목록 4종, 미리듣기, 태그, 즐겨찾기, 모음, 박자와 배치 편집 |
| 기존 시퀀스 및 믹서 | 드래그·스냅, 19단계 속도 조절, 21단계 샘플 편집, 22단계 채널과 버스, 23단계 효과 랙, 임시 믹스와 최종 출력 |

앱 전역 레지스트리와 분석 캐시를 분리했습니다. 개인 태그, 수동 보정, 원본, 권한과 모음은 캐시 정리 대상에서 제외됩니다. 프로젝트에는 선택적인 `MediaAsset.audioLibrary` 버전 1과 기존 클립·믹서 정보가 남습니다. 이전 미디어의 새 필드가 비어 있으면 파일 정보와 미확인 권한을 기본으로 표시합니다. [구조와 사용법](AUDIO_LIBRARY.md)과 [공급원 계약](AUDIO_PROVIDER.md)을 참고하세요.

## 5~7. 형식, 등록, 검색과 분류

실제 1.5초 파일을 9개 형식으로 만들고 파일별 메타데이터와 첫 1초의 48 kHz 스테레오 PCM 48,000프레임을 확인했습니다. WAV PCM, MP3, AAC, M4A AAC, FLAC, OGG Vorbis, Opus, AIFF PCM, WMA v2입니다. 제목 ‘잔잔한 바람’은 8개 형식에서 읽혔습니다. 원시 AAC에는 제목을 채우지 않았습니다. 압축 파일의 실제 지원 범위는 디코더와 스트림에 따라 달라집니다. 표지는 포함 여부만 표시합니다. 근거 파일은 `codecs.json`입니다.

음악 폴더 등록 10건, 같은 폴더 재검사 중복 10건, 한글 ‘차분한 피아노’로 Minimal Piano 검색, 선호 표시, 이름 변경과 모음 생성을 Electron에서 검사했습니다. 파일명과 별개로 콘텐츠 해시를 비교합니다. 별도 등록, 메타데이터 병합, 동일 내용 재연결과 참조 변경은 디스크의 원본을 보존합니다. 등록된 경로의 변경만 감시합니다.

기본 동의어와 사용자 추가 사전, 텍스트·범위·분류·평점·분석·권한 조건, 정적·스마트 모음을 제공합니다. [검색 규칙](AUDIO_SEARCH.md)에 예시와 범위 기준을 기록했습니다.

## 8~9. BPM과 박자 검출

각각 20초인 합성 WAV 15개를 직접 만들었습니다. 알려진 시각과 검출값을 비교했습니다. 아래 값은 앱의 12 kHz 분석 경로를 통과한 결과입니다. 원본 48 kHz 분석 결과도 `tempo.json`에 함께 보관했습니다.

| 기준 BPM | 측정 BPM | 박자 수 | 최대 위치 오차 ms |
| ---: | ---: | ---: | ---: |
| 60 | 60 | 20 | 0.000 |
| 80 | 80 | 27 | 0.000 |
| 90 | 90.02 | 30 | 3.333 |
| 100 | 100 | 33 | 0.000 |
| 120 | 120 | 40 | 0.000 |
| 128 | 128.02 | 43 | 3.750 |
| 140 | 140.03 | 47 | 4.286 |
| 160 | 160 | 53 | 0.000 |

8개 모두 첫 박자는 0.185초, 추정 신뢰도는 1.0입니다. 최대 절대 오차는 0.03 BPM이며 절반·두 배 오검출은 각각 0건입니다. 시작 무음이 있는 120 BPM은 첫 박자 1.370초, 38개, 최대 오차 3 ms였습니다. 120에서 160으로 변하는 신호는 47개를 검출했고 대표값은 160, 신뢰도는 0.565였습니다. 강한 드럼과 약한 드럼은 각각 120 BPM 40개였습니다. 불규칙 효과음, 일정한 환경음, 전체 무음은 BPM 미확정입니다.

수동 BPM, Tap, 절반·두 배 보정, 잠금, 일정한 격자와 실제 검출 목록, 강박, 오프셋, 박자별 시각과 구조 구간 편집을 제공합니다. 규칙적인 합성 신호의 측정치로 일반 음악의 정확도를 추정할 수는 없습니다. [분석 창과 제한](BPM_DETECTION.md), [박자와 편집 동기화](BEAT_SYNC.md)를 참고하세요.

## 10~14. 반복, 추천, 음악·효과음·환경음 자동 배치

9가지 길이 처리 방식을 샘플 범위로 검사했습니다. 크로스페이드 겹침을 뺀 반복 길이, 목표 마지막 샘플, 도입·종료 유지, 과도한 스트레치 거부, J/L 컷, 반복 선택과 잠금 보호를 검사했습니다. [반복 옵션](MUSIC_LOOP.md)에 동작 차이를 정리했습니다.

20가지 스타일에서 실제 파일과 장면의 이름, 대본, 자막, 제목, 마커, 전환과 사용 이력으로 순위를 계산합니다. 목록에 추천 이유를 표시합니다. 제한 또는 수정 금지 파일을 자동 후보에서 제외하고 검토 경고를 보여 줍니다. 카메라와 제목의 동기화는 해당 클립 시작점이 기준입니다.

3분 데모 **미래 산업 기술과 직업의 변화**는 일곱 장면으로 구성했습니다. 자동 음악·환경음과 의도한 시각을 직접 지정한 효과음을 함께 사용했습니다. 자동 이벤트 매칭 부하 시험은 아래 15분 프로젝트입니다.

| 구간 | 음악 | 장면별 음향 |
| --- | --- | --- |
| 0~15초 | Calm Documentary | BARA STUDIO 로고, Cinematic Hit, Short Whoosh, Soft Impact |
| 15~45초 | Technology Pulse | Technical Laboratory, Digital Transition, Electronic Pulse |
| 45~75초 | Industrial Rhythm | Industrial Hum, Machine Start, Robot Movement |
| 75~105초 | Calm Documentary | Machine Drone, Metallic Hit, Fast Sweep |
| 105~135초 | Technology Pulse | 줌 전환, Engine Hum, Zoom In, Air Movement |
| 135~165초 | Corporate Light | Office Hum, Rank Reveal, Countdown Tick, Notification |
| 165~180초 | Minimal Piano | Soft Wind, Soft Reveal, Ending Chime, 페이드 아웃 |

음악 12클립·원본 5개, 효과음 20클립·원본 20개, 환경음 15클립·원본 7개입니다. 합성 소리로 장소의 인상을 표현했습니다. 자세한 설정은 [음악](AUTO_MUSIC.md), [효과음](AUTO_SOUND_EFFECTS.md), [환경음](AUTO_AMBIENT.md)에 있습니다.

## 15~19. 생성 파일과 사용 권한

기본 설정 90종을 각각 두 번 합성하고 WAV 디코딩, 채널·표본율·길이, 피크와 RMS, 시작·끝 경계, 해시를 비교했습니다. 같은 설정의 해시는 재현됐고 서로 다른 기본값의 해시 90개가 모두 달랐습니다. 파일별 결과는 `bank.json`입니다. 전체 길이는 626.348초입니다.

| 실제 파일 | 개수 | 개별 길이 초 | 절대 피크 | RMS 범위 |
| --- | ---: | ---: | ---: | ---: |
| SFX | 60 | 0.080~5.130 | 0.63919 | 0.05056~0.28739 |
| Ambient | 20 | 14~20 | 0.31018 | 0.03406~0.08130 |
| Music | 10 | 14.545~29.091 | 0.57339 | 0.05871~0.09572 |

모든 WAV는 48 kHz 스테레오 PCM 16비트입니다. 무음·디지털 클리핑은 없었고 시작·끝 표본은 0이었습니다. 검사한 경계 인접 진폭 변화의 최댓값은 0.05875였습니다. 이 수치만으로 반복이 청감상 완전히 자연스럽다고 판정하지 않습니다.

**분류와 보유량**은 다릅니다. 장르 30개, 분위기 30개, 악기·음향 특성 27개(두 분류에 공통된 Choir는 1회 집계), 효과음 8개 그룹과 하위 분류 70개, 환경 장면 50개입니다. 검증에 사용한 실제 자체 합성 WAV는 90개이고 외부 상업 음원은 0개입니다. 새 개인 보관함은 비어 있으며 사용자 선택에 따라 생성 또는 등록합니다.

**출처 검토**는 상태 8종, 출처와 링크, 저작자, 표기 의무, 상업·수정 여부, 날짜, 로컬 증빙 및 메모를 기록합니다. 공유용 TXT·CSV와 검토용 CSV를 구분합니다. 3분 데모에 사용한 오디오 33건과 15분 프로젝트 24건을 각각 기록했습니다. 두 프로젝트 모두 시스템 TTS 내레이션 한 건을 Needs Review로 남겼습니다. 로컬 합성은 Generated Locally로 표시했습니다. 사용 허가를 임의로 확정하지 않았습니다.

## 20~23. 저장, 믹서, WAV 및 MP4

실제 앱의 프로젝트 스키마, 렌더 스냅샷과 사전 검사, 큐, 믹서, 인코더로 출력했습니다. 검사용 FFprobe와 FFmpeg는 저장된 결과의 형식·디코딩 확인에 사용했습니다. `tests/libraryRender.test.ts`에서 프로젝트를 만들고 `tests/fixtures/verifyLibrary.mjs`에서 결과를 별도로 읽습니다. 두 프로젝트의 미디어 참조는 각각 85개이며 각 파일의 로컬 경로가 유효했습니다.

| 항목 | BARA_AUDIO_LIBRARY_DEMO | BARA_AUTO_SOUND_DESIGN_TEST |
| --- | ---: | ---: |
| 길이 / 프레임 | 180초 / 5,400 | 900초 / 27,000 |
| 이미지와 영상 클립 | 23 + 1 | 95 + 5 |
| 타이틀 / 자막 / 전환 | 7 / 24 / 21 | 35 / 225 / 89 |
| 내레이션 클립 | 1 | 5 |
| 음악 / 효과음 / 환경음 클립 | 12 / 20 / 15 | 60 / 136 / 75 |
| 음악·환경음 겹침 경계 수 | 25 | 133 |
| AAC 디코딩 프레임 수 | 8,640,000 | 43,200,000 |
| 디코딩된 절대 피크 | 0.30973 | 0.30386 |

두 영상은 1920×1080, 30 fps, H.264, AAC 48 kHz 스테레오입니다. 각 폴더 안에 같은 이름의 .barastudio와 Exports의 .mp4가 있습니다. 15분 부하 시험은 3분 분량의 로컬 합성 내레이션과 그래픽을 재사용하고 35개 장면 마커로 나눴습니다. 소스 수와 반복 횟수는 별개입니다. 음악 원본 5개, 효과음 11개, 환경음 7개를 사용했습니다. 밀도 1, 분당 최대 18, 최소 간격 2초, 음악 변경 상한 40회로 자동 배치한 결과입니다. 일반 효과음 기본값은 밀도 0.4, 분당 최대 5, 간격 3초입니다.

내레이션 A1 페이더 −6 dB, A2 Music Bus, A3 SFX Bus, A4 Ambient Bus가 마스터로 이어집니다. 자동 배치 전후 A1과 자막 데이터를 비교했습니다. 믹서 설정은 한 번만 처리합니다. 음량·팬·폭·페이드 외에 기존 효과 랙과 센드를 계속 쓸 수 있습니다. 기존 버스가 없으면 기본 마스터 출력을 유지하고 사용자가 요청할 때만 역할 버스를 만듭니다.

3분 프로젝트의 Exports에는 다음 PCM 24비트 48 kHz 스테레오 WAV 5개가 있습니다. 각각 8,640,000프레임입니다.

| 파일 | 피크 | RMS |
| --- | ---: | ---: |
| Narration.wav | 0.23164 | 0.02540 |
| Background_Music.wav | 0.12837 | 0.01623 |
| Sound_Effects.wav | 0.16056 | 0.01085 |
| Ambient_Sound.wav | 0.01744 | 0.00356 |
| Master_Mix.wav | 0.30948 | 0.03224 |

스템 4개를 합쳐 마스터와 비교한 최대 절대 차이는 3.5763×10⁻⁷입니다. 20개 효과음의 WAV 피크와 지정한 마커 시각의 오차는 모두 0샘플입니다. 25개 겹침 구간에서 양쪽 페이드 길이와 연결 ID를 확인했습니다. 겹침의 최소 RMS는 0.00253, 경계에서 인접한 표본의 최대 차이는 0.00241 미만입니다. 15분의 133개 경계는 저장된 샘플 구간과 페이드 쌍을 확인했습니다. 개별 스템과 이벤트별 표본 비교는 3분 예제에서 수행했습니다. 두 프로젝트 모두 Audio_Credits.txt와 Audio_License_Report.csv를 포함합니다. 원시 결과는 `demo.json`, `feature.json`입니다.

별도 Electron 시나리오에서 15분 프로젝트의 기존 음악·효과음·환경음을 비운 복사본에 기본 설정으로 자동 배치했습니다. 임시 믹스를 재생하고 한 번에 적용한 뒤 저장, 실행 취소, 저장, 다시 실행, 저장과 재열기를 진행했습니다. 자동 배치 전후 내레이션과 자막이 동일한지 비교했습니다. 부하 출력본의 271개 클립과 기본 설정 재편집 수치는 구분합니다.

## 24~25. 대량 라이브러리 성능과 자원 사용

서로 다른 50 ms WAV 10,000개를 테스트 폴더 100곳에 만들었습니다. 별도 프로필에서 100, 1,000, 10,000개를 각각 등록하고 태그 3개와 모음 100개를 적용했습니다. 메타데이터와 해시 검사, 저장을 포함한 전체 등록 시간입니다. 검색과 필터는 인덱스 생성 후 25회 평균입니다. 파일의 PCM 전체를 10,000개 모두 분석한 시험은 수행하지 않았습니다.

| 항목 | 100개 | 1,000개 | 10,000개 |
| --- | ---: | ---: | ---: |
| 등록 및 메타데이터 처리 ms | 426.38 | 3,506.07 | 37,557.37 |
| 변경 없는 재검사 ms | 64.31 | 523.30 | 4,994.44 |
| 레지스트리 열기 ms | 13.83 | 39.63 | 264.28 |
| 열기부터 검색 준비까지 ms | 17.12 | 56.23 | 435.81 |
| 검색 ms | 0.118 | 0.420 | 3.069 |
| 필터 ms | 0.071 | 0.189 | 1.417 |
| 대표 파일 하나 파형 포함 분석 ms | 312.66 | 307.99 | 321.23 |
| 대표 파일 하나 PCM 미리듣기 디코딩 ms | 2.69 | 2.09 | 1.76 |
| 취소 요청부터 예외 반환까지 ms | 1.08 | 1.05 | 0.44 |
| 등록 중 프로세스 CPU 시간 ms | 577 | 4,422 | 31,140 |
| 코어 하나 대비 CPU 비율 | 135.32% | 126.12% | 82.91% |
| 프로세스 RSS MiB | 103.16 | 144.91 | 354.63 |
| 프로세스 누적 최대 RSS KiB | 109,316 | 158,732 | 381,872 |
| 레지스트리 바이트 | 192,709 | 1,896,709 | 18,972,709 |
| 대표 분석 캐시 바이트 | 13,434 | 13,434 | 13,434 |

`performance.json`은 Vitest 실행 프로세스 기준입니다. CPU 비율은 프로세스 CPU 시간을 실제 경과 시간으로 나눈 값이며 복수 스레드로 100%를 넘을 수 있습니다. 전체 PC의 CPU 점유율과 구분합니다. 캐시는 대표 파일 한 건 기준입니다. 등록 시간에 포함된 메타데이터만의 개별 소요 시간은 분리하지 않았습니다. 정상 종료까지의 취소 지연은 시험 중 5 ms 뒤에 취소를 요청하고 측정했습니다.

### 실제 Electron 화면에서 측정한 결과

각 등록 자료를 별도 임시 사용자 프로필로 복사했습니다. 1600×950에서 Alt+L 입력부터 첫 행이 보일 때까지, 고유 한글 파일명 입력부터 결과가 1개로 줄 때까지 각각 측정했습니다. 같은 세션에서 ‘공장’ 검색으로 모든 항목이 다시 나오는지, 선택한 WAV에 실제 파형이 표시되는지 검사했습니다. 아래 결과는 최신 실행 1회씩이며 Playwright의 대기 시간도 포함합니다.

| 등록 수 | 첫 표시 ms | 검색 결과 ms | 실제 DOM 행 | 열기 전후 작업 집합 합계 MiB | CPU 표본 합계 |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 83.52 | 30.49 | 11 | 1,028.57 → 1,041.11 | 23.08% |
| 1,000 | 276.06 | 26.91 | 11 | 1,219.02 → 1,357.56 | 25.49% |
| 10,000 | 957.70 | 23.45 | 12 | 1,193.94 → 1,636.28 | 19.67% |

`ui-100.json`, `ui-1000.json`, `ui-10000.json`에 Electron의 Browser, Tab, GPU와 Utility 프로세스별 수치를 기록했습니다. 작업 집합의 단순 합은 공유 메모리가 중복될 수 있습니다. CPU는 첫 표시 전후의 짧은 표본이며 지속 부하 수치와 구분합니다.

**첫 미리듣기 지연**은 이 PC의 알려진 제약입니다. 최초 출력 장치 준비를 동기적으로 시작했을 때 10,000건 표시가 4,448 ms까지 늘어나 장치 감지를 비동기로 분리했습니다. 장치 이름·ID를 저장하지 않으며 녹음을 요청하지 않습니다. 최신 실행에서 Minimal Piano 재생 클릭부터 커서의 첫 이동까지 2,535.8 ms, 정지 후 같은 곡 재생은 75.5 ms였습니다. 첫 장치 준비가 끝나기 전에 재생하면 기다려야 합니다. `listen.json`에 이 값과 테스트 드라이버가 진행 시간 표시를 읽기까지의 시간을 구분했습니다.

## 26. 명령과 회귀 검증

- `npm.cmd run dev`로 로컬 개발 서버와 BARA STUDIO 창을 확인했습니다. `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd run build`를 통과했습니다.
- `npm.cmd run test -- --maxWorkers=3`에서 28개 파일, 1,336건 통과, 1건 건너뜀입니다. H.264 QSV 런타임을 사용할 수 있어야 하는 기존 조건부 검사입니다. CPU 영상 출력은 성공했습니다.
- `npm.cmd run test:e2e`에서 당시 전체 75개 시나리오가 33.9분에 통과했습니다. 프로젝트 생성·최근 파일·자동 저장·복구, 미디어 가져오기, 타임라인 편집, 재생, 파형·샘플 편집, 트림과 분할, 무음·정규화, 믹서와 효과, 시간 리매핑, 전환, 자막, Undo·Redo와 내보내기를 포함합니다. 이후 추가한 규모별 3건과 폴더·모음 시나리오는 별도로 실행했습니다.
- 프로젝트 큐의 MP4 렌더 시간은 3분 예제 79.652초, 15분 예제 411.617초였습니다. 각 예제의 `Reports/Render_Report.json`을 기준으로 했습니다. 스템 출력과 테스트 준비 시간은 제외했습니다.

- 최종 빌드에서는 파일·기록·라이브러리 9개 시나리오가 3.0분에 모두 통과했습니다. 앞의 75건과 중복된 항목이 있으므로 두 숫자를 합산하지 않습니다. 등록 폴더에서 새 MP3 감지, 해제, WAV 재연결, 모음 JSON 내보내기·가져오기 미일치 0건, 개별 이벤트의 실제 피크 측정과 출처 CSV, 20프레임 위치로 A2 드래그도 확인했습니다.
- `roundtrip.json`의 기본 배치는 음악 42, 효과음 69, 환경음 75개입니다. 임시 테스트 디렉터리의 자동 백업 3개와 프로젝트 파일을 다시 읽었습니다. 각 시점의 배치 수는 0 → 186 → 0 → 186입니다. 내레이션 5개와 자막 225개를 유지했고 저장본과 다시 연 사본의 바이트가 일치했습니다.

## 27. 발견하고 수정한 문제

- 재검사 중 실행 취소가 화면에 반영된 뒤 저장에서 Windows 접근 오류가 한 번 발생했습니다. 원본과 백업은 남아 있었습니다. 특정 외부 프로세스가 원인인지는 확인하지 못했습니다. 백업 이후의 일시 접근 오류에는 40·100·220·440 ms 간격으로 재시도하고 변경이 발견되면 중단합니다. 다른 파일이 도중에 생성된 경우도 보호합니다. 일시 잠금, 다른 편집의 개입, 생성 경합을 단위 검사로 재현했고 실제 앱에서는 저장 완료를 확인한 다음 파일 내용을 비교했습니다.

- 샘플이 영상 프레임 사이에 놓이면 사전 검사가 소스 끝을 넘긴 것으로 처리했습니다. 오디오 클립의 실제 시작·끝을 샘플 범위에 맞춘 뒤 짧은 효과음 20개가 있는 프로젝트를 재출력했습니다.
- 장면 직전의 마지막 반복이 너무 짧으면 겹침에 필요한 길이가 부족했습니다. 두 구간을 다시 나눠 핸들을 확보했고 음악과 환경음 모두 마지막 표본까지 채워지는지 검사했습니다.
- WAV와 AIFF의 한글 태그 처리, 전체 파일에 불필요하게 적용되던 FFprobe 호출을 수정하고 9개 입력 형식을 다시 검사했습니다. 중복된 Choir 항목은 한 번만 표시합니다.
- 목록 검색을 워커로 분리하고 배치 시 실제 선택된 효과음만 피크를 측정합니다. 변경된 프로젝트와 미디어를 확인해 오래된 임시 계획 적용을 막습니다. 별도 출처 CSV에서 증빙 경로와 메모를 제거했습니다.
- 첫 데모의 모빌리티 장면에 실제 줌 전환을 넣고 로고와 직업 소개 제목을 조정해 다시 출력했습니다. 최종 MP4에서 추출한 장면은 `chapters.png`에 있습니다.

## 28~29. 제한과 미검증 범위

- 외부 계정이나 상용 API 연동, 음성·영상 의미 인식, 자동 악기·감정 분류는 연결하지 않았습니다. 추천은 사용자 입력과 프로젝트 데이터에 근거합니다. 합성 음악과 환경음의 품질은 사용자 청취가 필요합니다.
- 한 번에 분석하는 길이는 최대 120초입니다. 구조·조성·박자와 루프 위치는 추정값입니다. 복잡한 상용 음악의 정확도, 장시간 템포 지도, 모든 음원에서 끊김 없는 반복은 검증하지 않았습니다.
- 파일이 같아도 재인코딩하면 해시가 바뀔 수 있습니다. 등록 시 크기와 수정 시각이 같은 파일은 건너뜁니다. 레지스트리 최대 50,000개, 모음 500개, 자동 환경음 8레이어입니다. 10,000개 데이터는 짧은 WAV입니다. 수천 개의 장편 음원 동시 디코딩을 시도하지 않았습니다.
- 개별 WAV 저장은 WAV 원본 복사입니다. 다른 형식의 WAV 변환은 타임라인에서 기존 오디오 내보내기를 사용합니다. 카메라 박자 편집은 클립 내부 모션 점을 개별적으로 이동하지 않습니다.
- 재생 시작과 진행, 오디오 파일과 PCM을 검증했습니다. 물리 스피커나 헤드폰의 실제 출력, 외부 장치 지연, 사람이 녹음한 음성의 자연스러움은 청취 평가하지 않았습니다. 라이선스 조건의 적합성도 자동 판정하지 않습니다.

## 30~31. 실행과 확인

1. Windows의 `START_BARA_STUDIO.bat` 또는 의존성을 설치한 작업 폴더에서 `npm.cmd run dev`를 실행합니다. 로컬 시험에 사용한 Node.js는 24.24.0입니다.
2. Ctrl+O로 `test-output/BARA_AUDIO_LIBRARY_DEMO/BARA_AUDIO_LIBRARY_DEMO.barastudio`를 엽니다. 1분 45초의 모빌리티 구간으로 이동하고 스페이스바로 재생합니다. Alt+M에서 A3만 솔로로 듣고 해제합니다.
3. Ctrl+Shift+A, Alt+L로 라이브러리를 열고 **프로젝트 음원**과 **권한**을 확인합니다. 새 프로젝트에서는 **생성 → 전체 90**을 선택합니다. 검색창에 ‘공장’을 입력하고 항목을 선택한 뒤 Space로 듣습니다.
4. 빈 트랙이 있는 영상 프로젝트에서 전체 음원 보기와 **배치 → 전체 배치**를 선택합니다. 임시 믹스를 들어 보고 적용, Ctrl+Z, Ctrl+Y, Ctrl+S 순서로 확인합니다. 새 프로젝트로 시작했다면 직접 입력 범위를 지정합니다. Ctrl+M으로 MP4나 WAV를 내보냅니다.
5. `verification/index.html`의 24번에서 실제 화면을 봅니다. 측정용 소스는 `tests/libraryAssets.test.ts`, `tests/libraryTempo.test.ts`, `tests/libraryPerformance.test.ts`, `tests/libraryRender.test.ts`입니다. 출력 재현에는 기존 예제 미디어와 로컬 FFmpeg가 필요합니다. 기존 프로젝트를 덮어쓰지 않도록 새 작업 폴더를 사용합니다.

## 32. Auto Ducking 연결 준비

배치된 클립은 실제 트랙의 역할과 샘플 구간, 입력 게인, 페이드, 버스 경로를 갖습니다. 내레이션과 음악·효과음·환경음을 분리했습니다. 다음 단계에서는 음성 소스의 발화 구간에서 감쇠 곡선을 제안하고 기존 자동화 지점과 잠금을 보호하는 검토·적용 절차를 연결할 수 있습니다. 미리듣기의 임시 감쇠는 최종 내보내기와 독립적입니다. 25단계 자동 더킹은 이번 작업에 포함하지 않았습니다.

## 신규 및 수정 경로

24단계 시작 시점과 비교한 소스, 테스트, 문서와 로컬 갤러리입니다. 출력 미디어와 파일별 측정 내역은 위 산출물 폴더와 `bank.json`, `demo.json`, `feature.json`에 따로 남겼습니다.

### 신규 (57)

- `src/main/library/assets.ts`
- `src/main/library/audition.ts`
- `src/main/library/generate.ts`
- `src/main/library/manager.ts`
- `src/main/library/service.ts`
- `src/main/library/storage.ts`
- `src/renderer/src/library/Design.tsx`
- `src/renderer/src/library/Fields.tsx`
- `src/renderer/src/library/Inspect.tsx`
- `src/renderer/src/library/labels.ts`
- `src/renderer/src/library/Layers.tsx`
- `src/renderer/src/library/Manage.tsx`
- `src/renderer/src/library/panel.ts`
- `src/renderer/src/library/player.ts`
- `src/renderer/src/library/search.ts`
- `src/renderer/src/library/search.worker.ts`
- `src/renderer/src/library/sounds.css`
- `src/renderer/src/library/Sounds.tsx`
- `src/renderer/src/library/state.ts`
- `src/shared/library/analysis.ts`
- `src/shared/library/beats.ts`
- `src/shared/library/browse.ts`
- `src/shared/library/credits.ts`
- `src/shared/library/generator.ts`
- `src/shared/library/ipc.ts`
- `src/shared/library/labels.ts`
- `src/shared/library/loops.ts`
- `src/shared/library/model.ts`
- `src/shared/library/plan.ts`
- `src/shared/library/recommend.ts`
- `src/shared/library/search.ts`
- `tests/e2e/library-scale.spec.ts`
- `tests/e2e/library.spec.ts`
- `tests/fixtures/library.ko.txt`
- `tests/fixtures/library.mjs`
- `tests/fixtures/library.ps1`
- `tests/fixtures/verifyLibrary.mjs`
- `tests/libraryAssets.test.ts`
- `tests/libraryPerformance.test.ts`
- `tests/libraryRender.test.ts`
- `tests/libraryTempo.test.ts`
- `tests/unit/library.test.ts`
- `docs/AMBIENT_LIBRARY.md`
- `docs/AUDIO_LIBRARY.md`
- `docs/AUDIO_LIBRARY_TEST_REPORT.md`
- `docs/AUDIO_LICENSE.md`
- `docs/AUDIO_PROVIDER.md`
- `docs/AUDIO_SEARCH.md`
- `docs/AUTO_AMBIENT.md`
- `docs/AUTO_MUSIC.md`
- `docs/AUTO_SOUND_EFFECTS.md`
- `docs/BEAT_SYNC.md`
- `docs/BPM_DETECTION.md`
- `docs/MUSIC_LIBRARY.md`
- `docs/MUSIC_LOOP.md`
- `docs/SOUND_EFFECTS_LIBRARY.md`
- `docs/SOUND_GENERATOR.md`

### 수정 (23)

- `src/main/engine/probe.ts`
- `src/main/index.ts`
- `src/main/media/folders.ts`
- `src/main/media/session.ts`
- `src/main/render/plan.ts`
- `src/main/services/files.ts`
- `src/main/services/history.ts`
- `src/preload/index.ts`
- `src/renderer/src/audio/Sources.tsx`
- `src/renderer/src/components/layout/Editor.tsx`
- `src/renderer/src/components/preview/Monitor.tsx`
- `src/renderer/src/components/timeline/Timeline.tsx`
- `src/renderer/src/features/commands.ts`
- `src/renderer/src/timeline/drag.ts`
- `src/shared/bridge.ts`
- `src/shared/engine.ts`
- `src/shared/project.ts`
- `docs/DEVELOPMENT_LOG.md`
- `docs/ROADMAP.md`
- `docs/SHORTCUTS.md`
- `docs/USER_GUIDE_KO.md`
- `README.md`
- `verification/index.html`
