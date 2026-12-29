# 22단계 오디오 믹서 검증 보고서

## 사용자가 확인할 수 있는 결과

Windows에서 START_BARA_STUDIO.bat을 실행합니다. 개발 실행은 Node.js 24와 npm.cmd run dev입니다. Ctrl+O에서 test-output 아래 프로젝트 이름과 같은 .barastudio 파일을 엽니다. Alt+M을 누르고 재생합니다. 마스터와 개별 채널의 지점별 수치, 자동화, 센드, 프리셋과 출력 탭을 확인합니다. Ctrl+M에서 WAV 또는 영상으로 출력합니다.

| 프로젝트 | 직접 확인할 항목 |
|---|---|
| BARA_AUDIO_MIXER_DEMO | 60초, 6트랙, 버스 4개, 리턴 2개, 마스터, 두 스냅샷 |
| BARA_AUDIO_ROUTING_TEST | 정현파 4개, 단일 임펄스, 스테레오와 좌우 독립 신호, 중첩 경로 |
| BARA_AUDIO_MIXER_LONGFORM | 1,200초, 16트랙, 500클립, 버스 6개, 리턴 2개, 페이더 1,201점, 자막·위치·불투명도 |
| BARA_AUDIO_STEM_64 | 64개 동시 트랙, 서브믹스 4개, 스템 64개와 같은 길이의 마스터 |

생성 원본은 Media, 최종 파일은 Exports, 출력별 검사 자료는 Reports, 분석 수치와 화면은 verification/mixer에 있습니다. 로컬로 생성한 검증 자료입니다. 외부 음원이나 사람 녹음을 쓰지 않았습니다. 내레이션 위치는 합성 기준 신호로 확인했습니다.

## 엔진과 구현 판정

- **구현 및 신호 검증**. [믹서](AUDIO_MIXER.md)와 [채널](AUDIO_CHANNEL_STRIP.md)은 타임라인을 기준으로 입력, 페이더, 마스터, 등전력 팬, 스테레오 밸런스, 폭, 위상, M/S, 솔로 유지, 잠금을 적용합니다. 별도의 마스터 게인을 원본 트랙에 덧쓰지 않습니다.
- **구현 및 경로 검증**. [라우팅](AUDIO_ROUTING.md), [버스](AUDIO_BUS.md), [서브믹스](AUDIO_SUBMIX.md), [센드와 리턴](AUDIO_SEND_RETURN.md), [랙](AUDIO_EFFECT_RACK.md). 동일 출력 경로, 끊어진 참조, 순환, 파라미터 범위 및 비정상 수치를 차단합니다. 기본 인서트 6종은 게인·팬·밸런스·폭·위상 반전·딜레이입니다. 처리 순서와 우회, 지연 상태의 블록 연결을 검사했습니다.
- **구현**. [미터](AUDIO_METERING.md)의 실제 좌우 피크, 홀드와 감쇠, RMS, 상관계수, 모노 호환성과 측정점, 모니터 제어. [자동화](MIXER_AUTOMATION.md)의 5개 모드와 6개 보간, 지점 편집, 선택 녹음, 그룹 상대 이동, [스냅샷과 MixerPlan](MIXER_SNAPSHOT.md), [역할 프리셋](MIXER_PRESETS.md) 30개. 모든 프리셋에 여섯 가지 적용 방식을 검사했습니다. 적용 전 잠금·자동화와 변경값을 검토하며 취소는 임시 상태만 지웁니다.
- **기반만 구현**. 사이드체인 매핑과 분석 접점까지 준비했습니다. 자동 덕킹은 25단계 대상입니다. 여섯 인서트의 기술 지연은 0입니다. 가상 32샘플 차이에서 보정량을 산출하고 기본 딜레이 1 ms의 48샘플 이동과 불연속 탐색 초기화를 검사했습니다. 추가 인서트의 시간 보상과 음성 보정은 23단계에서 확장합니다.
- **출력**. [WAV와 영상 경로](AUDIO_STEM_EXPORT.md)는 공통 mixBlock과 MixerEngine을 사용합니다. 최종 인코딩은 기존 렌더 대기열을 통합니다. 독립 채널과 버스, 리턴, 마스터의 합산을 검사했습니다. 일시적 모니터 음량과 모노 검사는 출력 요청에 저장하지 않습니다.

## 수치 결과

| 검사 | 실측 |
|---|---|
| 0 / −6.0206 / −12.0412 / +6.0206 dB 및 무음 | 진폭 1 / 0.5 / 0.25 / 2 / 0, 소수점 6자리 비교 통과 |
| 모노 팬 | 왼쪽 끝 1·0, 중앙 0.707107·0.707107, 오른쪽 끝 0·1 |
| 스테레오 | 중앙 입력 1·0.5 유지, 폭 0%에서 L=R, 역상 상관 −1, 무음은 측정값 없음 |
| 440 Hz 프리 센드 / 880 Hz 포스트 센드 | 입력 0.1, 모노 확장 후 각각 약 0.035355 / 0.017678. 마스터는 약 0.070711 / 0.053033 |
| 1 kHz 위상 및 임펄스 | 위상 반전 −0.070711, 단일 임펄스가 12,345샘플 위치에 유지됨 |
| 동일 신호 미리 듣기 계산과 24비트 WAV | 0.2초 단위로 재계산한 4초 전체의 최대 절대 오차 1.155 × 10⁻⁷ |
| 60초 마스터 음량 | 통합 −23.4 LUFS, LRA 4.3 LU, 트루 피크 −2.7 dBTP, 샘플 피크 −3.4 dBFS, RMS −27.0 dBFS |
| 60초 버스 4개와 리턴 2개 재합산 및 마스터 자동화 | 마스터 WAV와 최대 5 LSB, RMS 1.849 LSB. 정수화 전후의 차이 포함 |
| 64개 스템 및 마스터 | 두 채널 총 192,000개 값의 최대 40 LSB. 실제 출력 큐와 결과 검사 약 75초 |

수치의 근거는 tones.json, app.json, stems64.json과 두 프로젝트명 JSON입니다. 데모에서 5~10초 페이더, 10~15초 팬, 15~20초 폭, 20~25초 음성 단독, 이후 페이더·버스·리턴·레벨 비교·마스터 페이드를 적용했습니다. 솔로는 스냅샷으로 별도 검증합니다. 20~25초 영상에는 다른 채널의 음소거 자동화로 격리한 결과가 들어 있습니다. 45~50초 비교는 스냅샷 자체를 시간에 따라 교체하지 않고 음악 레벨 차이를 자동화합니다.

## 실제 파일 및 동기화

데모의 WAV 13개는 Narration, Background_Music, Sound_Effects, Ambient_Sound, Additional_Dialogue, Additional_Effects, Voice_Bus, Music_Bus, FX_Bus, Ambient_Bus, Delay_Return, Additional_Return, Master_Mix입니다. 모두 스테레오, 48,000 Hz, 24비트 PCM, 채널당 2,880,000샘플입니다. 마스터 처리에 4.561초, BARA_AUDIO_MIXER_DEMO.mp4에 16.628초가 걸렸습니다. 영상은 1,920×1,080, H.264, 30 fps, 1,800프레임, AAC 스테레오입니다. 음성 펄스가 있는 11개 검증 지점의 최대 검출 오차는 0샘플입니다.

장편 Master_Mix.wav는 채널당 57,600,000샘플, 30.570초가 걸렸습니다. BARA_AUDIO_MIXER_LONGFORM.mp4는 1,920×1,080 H.264, 30 fps, 36,000프레임, AAC 48 kHz 스테레오, 처리 시간 563.203초입니다. 영상과 음성의 시작은 0초, 길이는 각각 1,200초입니다. 모든 영상 프레임에서 기준 표시를 디코드하고 AAC를 PCM으로 풀어 매초 진폭 0.23을 넘는 첫 지점을 대조했습니다. 1,200곳에서 PCM과 AAC 최대 검출 오차는 0샘플이었습니다. AAC의 손실 압축 때문에 파형이 무손실로 일치한다는 뜻은 아닙니다.

## 성능

10초의 스테레오 소스를 200 ms씩 50회 처리했습니다. 네 버스, 프리셋 상태 복원, 경로 변경, 자동화, 센드, 딜레이와 미터를 포함합니다. 각 수치는 동일 프로세스의 한 차례 측정이며 CPU는 프로세스 시간 합계를 경과 시간으로 나눈 단일 코어 기준입니다. 캐시와 테스트 러너를 포함한 RSS는 작업 중 표본 최댓값입니다.

| 채널 | 처리 ms | 가장 긴 블록 ms | CPU % | RSS MiB | 200 ms 초과 |
|---:|---:|---:|---:|---:|---:|
|4|244|11.0|121.5|137.5|0|
|8|420|14.9|111.7|153.0|0|
|16|867|31.0|95.5|178.7|0|
|32|1645|58.6|101.6|173.9|0|
|64|2836|75.9|104.1|179.1|0|

64채널은 메모리 PCM 기준입니다. 독립 장치 64개나 서로 다른 디코더 64개의 실시간 처리 능력을 뜻하지 않습니다. 실제 16트랙 프로젝트는 Electron 재생 중 약 20초를 확인했고, 20분 전체 검증은 오프라인 영상과 PCM으로 수행했습니다. 실시간 계측은 app.json과 long.json의 시작 지연 및 버퍼 부족 수치를 사용합니다. 화면 검사는 1280×720, 1366×768, 1920×1080, 2560×1440, 3840×2160의 100~200% 배율 25조합을 Chromium에서 모의했습니다. 운영체제의 물리적 DPI를 바꾸지 않았습니다.

## 결함과 제약

- 첫 UI 테스트는 샘플 복사본의 상대 Media 폴더가 빠져 재연결 대화상자가 열렸습니다. 원본을 보존해 복사하고 첫 프레임 준비를 확인하도록 수정했습니다.
- 기존 전역 main의 수직 배치와 충돌하던 믹서 패널을 전용 컨테이너로 분리했습니다. 레벨 표시의 색상 기준이 막대 높이마다 달라지던 문제와 반복 단축키 처리를 수정했습니다.
- 페이더 확인 구간에 팬도 움직이므로 단일 채널 피크 대신 양쪽 RMS로 게인 비율을 검사했습니다. 실제 모노 한쪽 끝과 스테레오 중앙은 별도 PCM으로 비교했습니다.
- 실시간 장치의 실제 스피커 청취, 장치별 물리 지연 및 전환, 헤드폰 음질, 외부 음성의 자연스러움은 미검증입니다. 오디오 처리 상태와 결과 파일만 수치로 판정했습니다.
- 최종 LUFS와 트루 피크는 오프라인 분석입니다. 장치 입출력이나 실시간 트루 피크 리미팅을 의미하지 않습니다. DSP는 Main의 블록 처리이며 AudioWorklet 전용 처리기를 쓰지 않습니다. 무거운 분석과 재생을 동시에 하면 예약 버퍼가 부족할 수 있습니다. 고밀도 뷰와 숨긴 채널에도 일부 React 구독 비용이 남습니다.

## 재현 명령

```powershell
node tests/fixtures/audio.mjs --mixer
node_modules\.bin\vitest.cmd run tests/mixerRender.test.ts
node_modules\.bin\vitest.cmd run tests/mixerMeasure.test.ts
node tests/fixtures/verifyAudio.mjs --mixer
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run test
npm.cmd run build
npm.cmd run test:e2e
npm.cmd run dev
```

생성 코드는 기존 파일을 보존합니다. 출력이 이미 있으면 그 파일을 검사합니다. 새 렌더 시간을 비교하려면 새 샘플 폴더에서 실행합니다.


## Electron 검사와 실제 동작

- npm.cmd run dev에서 로컬 서버와 BARA STUDIO 창을 확인했습니다. npm.cmd run typecheck, lint, build가 통과했습니다. npm.cmd run test는 26개 파일에서 1,216개 통과, 1개 건너뜀입니다. 환경의 H.264 QSV 런타임 검사가 실패해 해당 조건부 테스트가 제외됐습니다.
- 믹서 전용 단위 검사 52개와 실제 렌더·분석 테스트 6개가 통과했습니다. 이미 있는 출력은 보존합니다. A2 뮤트 및 솔로, 솔로 제외 출력, 버스·리턴 솔로, 마스터 뮤트 조합의 주파수별 성분을 다시 비교해 통과했습니다.
- 실제 UI에서 60초 데모 재생 시 첫 블록 527 ms, 마스터 미터 응답 1,094 ms, 드래그 8단계와 해제 166 ms를 기록했습니다. 장편 첫 블록은 400 ms, 미터는 1,036 ms였습니다. 각각의 샘플 재생 구간에서 버퍼 부족은 0회입니다. 첫 디코딩과 장치 준비에 따라 달라집니다.
- 추가 장편 재생에서 9분 59초와 19분 57초로 이동하는 데 영상 28.0 / 80.5 ms, 재생 버튼부터 미터 갱신까지 170.9 / 203.9 ms가 걸렸습니다. Electron 프로세스 합산 4초 간격 5개 표본은 CPU 7.04~8.49%, 최대 작업 집합 합계 1,431.6 MiB였습니다. 공유 메모리를 중복 포함할 수 있습니다. 원자료는 verification/mixer/seeks.json입니다.
- 독립 빌드에서 콘솔 테스트를 추가 실행했습니다. 기존 아이콘 공통 스타일이 SVG 포인터 입력을 차단해 편집용 레인만 포인터 입력을 허용했습니다. 트랙 선택, 인서트 게인, 센드, 타임라인 지점 생성, 터치 기록 후 한 번의 Undo와 Redo, 스냅샷 미리 듣기와 취소, 순환 연결 차단 및 원래 경로 유지, 프리플라이트 피크 확인과 VoiceBus.wav 내보내기를 확인했습니다. 60초 데모에서 페이더 조절과 버스 추가 및 스냅샷 저장 후 재열기, 한국어 화면을 확인했습니다.

[실행 화면 모음](../verification/index.html#p22)


### 신규 (35)

- `src/main/mixer/loudness.ts`
- `src/renderer/src/mixer/actions.ts`
- `src/renderer/src/mixer/DockedLane.tsx`
- `src/renderer/src/mixer/MixCheck.tsx`
- `src/renderer/src/mixer/Mixer.module.css`
- `src/renderer/src/mixer/Mixer.tsx`
- `src/renderer/src/mixer/Routing.tsx`
- `src/renderer/src/mixer/session.ts`
- `src/renderer/src/mixer/Strip.tsx`
- `src/renderer/src/mixer/Tools.tsx`
- `src/shared/mixer/automation.ts`
- `src/shared/mixer/board.ts`
- `src/shared/mixer/engine.ts`
- `src/shared/mixer/meter.ts`
- `src/shared/mixer/plan.ts`
- `src/shared/mixer/routing.ts`
- `src/shared/mixer/schema.ts`
- `tests/e2e/console.spec.ts`
- `tests/e2e/mixer.spec.ts`
- `tests/mixerMeasure.test.ts`
- `tests/mixerRender.test.ts`
- `tests/unit/mixer.test.ts`
- `docs/AUDIO_BUS.md`
- `docs/AUDIO_CHANNEL_STRIP.md`
- `docs/AUDIO_EFFECT_RACK.md`
- `docs/AUDIO_METERING.md`
- `docs/AUDIO_MIXER.md`
- `docs/AUDIO_MIXER_TEST_REPORT.md`
- `docs/AUDIO_ROUTING.md`
- `docs/AUDIO_SEND_RETURN.md`
- `docs/AUDIO_STEM_EXPORT.md`
- `docs/AUDIO_SUBMIX.md`
- `docs/MIXER_AUTOMATION.md`
- `docs/MIXER_PRESETS.md`
- `docs/MIXER_SNAPSHOT.md`

### 수정 (24)

- `src/main/audio/mix.ts`
- `src/main/audio/service.ts`
- `src/main/render/plan.ts`
- `src/renderer/src/audio/playback.ts`
- `src/renderer/src/audio/Sources.tsx`
- `src/renderer/src/components/engine/Common.tsx`
- `src/renderer/src/components/engine/Export.tsx`
- `src/renderer/src/components/layout/Editor.tsx`
- `src/renderer/src/components/timeline/Timeline.tsx`
- `src/renderer/src/features/commands.ts`
- `src/renderer/src/preview/engine.ts`
- `src/renderer/src/preview/provider.ts`
- `src/shared/audio/ipc.ts`
- `src/shared/project.ts`
- `src/shared/render.ts`
- `tests/examplePipeline.ts`
- `tests/fixtures/audio.mjs`
- `tests/fixtures/verifyAudio.mjs`
- `docs/DEVELOPMENT_LOG.md`
- `docs/ROADMAP.md`
- `docs/SHORTCUTS.md`
- `docs/USER_GUIDE_KO.md`
- `README.md`
- `verification/index.html`


## 전체 회귀 검사

npm.cmd run test:e2e에서 70개 모두 통과했습니다. 실행 시간은 19분입니다. 기존 영상·애니메이션·미디어·시간 편집·오디오·저장과 렌더링, 두 믹서 세션이 포함됩니다. 이후 추가한 콘솔 시나리오는 별도 빌드에서 1개 통과했습니다.
