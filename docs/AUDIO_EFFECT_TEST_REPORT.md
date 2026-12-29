# 23단계 오디오 효과 및 음성 보정 검증

이 보고서의 수치는 이 PC의 합성 입력과 로컬 프로젝트를 기준으로 합니다. 사용자의 음원과 프로젝트 파일은 변경하지 않았습니다. [실행 안내](USER_GUIDE_KO.md)와 [설계](AUDIO_EFFECTS_ENGINE.md)를 함께 참고하세요.

## 1~4. 구현과 처리 순서

22단계 랙의 유틸리티 6종에 40개 처리기를 추가했습니다. 클립 랙과 트랙, 버스, 서브믹스, 리턴, 마스터의 랙은 독립입니다. 실제 추가 및 수정 파일은 문서 끝에 구분했습니다. 설정은 프로젝트 스키마의 선택 필드로 확장했습니다. 이전 프로젝트는 새 랙이 없을 때 기존 신호 경로를 사용합니다.

클립 처리 → 클립 효과 → 트랙 합산 → 입력 게인 → 직렬 인서트 → 페이더 앞 센드 → 페이더와 팬 → 뒤쪽 센드 → 상위 버스와 리턴 → 마스터 순서입니다. Main의 mixBlock과 MixerEngine에서 재생과 출력의 PCM을 만듭니다. 플러그인 실행이나 외부 API 호출 없이 동작합니다. 프로젝트 저장에 실시간 DSP 상태는 포함하지 않습니다.

## 5~12. 주파수, 레벨과 잡음 시험

| 기능 | 검증한 동작 |
|---|---|
| 파라메트릭 EQ | 기본 8밴드를 1~16개로 편집할 수 있습니다. 필터 8종을 250·1000·3000 Hz에서 실제 PCM과 비교했습니다. 1 kHz 벨은 +6 dB, 노치는 −100 dB 미만입니다. 나머지 그래프 비교는 소수 셋째 자리 기준을 통과했습니다. |
| 그래픽 EQ, 통과 필터 | 10·31밴드 및 파라메트릭의 평탄 설정에서 표본 차이가 0입니다. 31밴드 중심 이득과 16 kHz 표본율의 고역 비활성화, 고역·저역 통과 6가지 기울기를 검사했습니다. |
| 컴프레서 | 임계값 아래와 비율 1 대 1에서 원음 유지, 정상 상태 비율, 어택·릴리스, 소프트 니 경계, +6 dB 보상, 미리 읽기 5 ms에서 240샘플을 확인했습니다. |
| 리미터 | 좌우 진폭비 0.25 유지, 상한 −6 dB, 5 ms 지연과 보정, 보간 방식의 176샘플 지연을 검사했습니다. 트루 피크 별도 시험은 아래에 있습니다. |
| 게이트·익스팬더 | 계단 신호에서 열림, 유지 후 닫힘과 작은 신호의 단계적 감쇠를 확인했습니다. |
| 치찰음 완화 | 고주파 버스트 RMS가 입력의 80% 미만이었습니다. 합성 발화의 4~9 kHz 대역도 비교했습니다. |
| 험·클릭·파열음 | 50·60 Hz 판단과 27 dB 초과 감쇠, 클릭 피크 0.11 미만, 50 Hz 파열음 시험 RMS 절반 미만을 확인했습니다. 앞단 지연 뒤에도 검출한 클릭의 시각이 맞았습니다. |
| 잡음 감소 | 512~8192점 전력 추정과 평활을 거쳐 0 dB 설정의 재구성 최대 오차가 0.000001 미만이었습니다. 프로파일 추출 후 백색 잡음의 RMS가 입력의 75% 미만이었습니다. |

상한 −1 dB, 표본율의 1/4 주파수와 위상 45도인 큰 사인파를 사용했습니다. 샘플 피크 방식의 48 kHz WAV를 다시 측정하면 +1.8 dBTP였습니다. 4배 보간 트루 피크 모드는 44.1·48·96 kHz에서 각각 −1.4, −1.2, −1.7 dBTP였습니다. 모노와 스테레오, PCM 16·24비트와 32비트 부동소수점의 18개 WAV 조합을 모두 검사했습니다.

FLAC은 −1.2, MP3는 −1.5, **AAC는 +0.3 dBTP**였습니다. 손실 코덱에서 상한 재초과가 실제 발생했습니다. Audited.aac에 대해 완성 파일의 피크와 보고서의 clipping 경고가 일치했습니다. 상한 보증이나 공인 계기 인증으로 해석하면 안 됩니다. 원시 데이터는 verification/fx/calibration.json에 있습니다.

## 13~14. 음성 보정 비교

사용할 수 있는 실제 대화 녹음이 없어 발성 유사 배음, 60 Hz, 팬 소리, 고역 버스트, 음량 차이, 약한 잡음을 직접 합성했습니다. 10초 파일 일곱 개는 같은 입력에 서로 다른 처리를 적용했습니다. 최종 비교 행은 험, 잡음 감소와 내레이션 체인을 조합한 단일 트랙입니다. 프로젝트에서 비교할 때 한 번에 한 트랙만 솔로로 켜세요.

| Voice 파일 | Peak | RMS | LUFS | dBTP | P10 | 첫 1초 | 범위 | 저역 | 중역 | 고역 | 최대 GR | 클립 수 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Original | -3.34 | -19.56 | -15.50 | -3.30 | -41.57 | -41.52 | 27.99 | -38.61 | -19.80 | -32.65 | 0.00 | 0 |
| EQ | -3.46 | -20.16 | -15.90 | -3.40 | -41.34 | -41.30 | 27.11 | -38.70 | -20.50 | -32.01 | 0.00 | 0 |
| Compressed | -8.34 | -22.85 | -19.50 | -8.10 | -41.78 | -41.52 | 23.99 | -39.67 | -23.11 | -36.56 | 6.89 | 0 |
| Noise_Reduced | -3.49 | -20.05 | -16.00 | -3.50 | -51.79 | -51.57 | 37.57 | -39.74 | -20.27 | -33.26 | 0.00 | 0 |
| DeEssed | -3.53 | -19.73 | -16.00 | -3.50 | -41.58 | -41.52 | 26.98 | -38.61 | -19.81 | -38.81 | 9.97 | 0 |
| Enhanced | -9.64 | -23.52 | -20.10 | -9.60 | -43.75 | -43.53 | 25.52 | -44.94 | -23.69 | -38.28 | 6.39 | 0 |
| Final_Mix | -10.12 | -24.04 | -20.30 | -10.10 | -54.39 | -54.19 | 35.93 | -57.59 | -24.17 | -38.57 | 6.27 | 0 |

Peak와 RMS는 dBFS입니다. P10은 50 ms RMS의 10백분위, 범위는 P95−P10 dB입니다. 첫 1초는 잡음만 있는 구간의 RMS입니다. 저·중·고역은 각각 20~90, 90~4000, 4000~9000 Hz의 대역 전력 추정치입니다. GR은 해당 체인의 개별 동적 처리기 최대 감쇠 dB입니다. 클립 수는 절댓값 1 이상의 채널 샘플 수입니다. 음량 맞춤 계산은 일곱 WAV에서 FFmpeg 측정과 차이가 0.15 LU 미만이었습니다.

잡음 전용 구간의 RMS가 약 10.05 dB, 치찰음 완화 후 고역 전력이 약 6.16 dB 감소했습니다. 측정으로 발음의 자연스러움은 판단할 수 없습니다. 15개 음성 모드는 입력을 분석해 조건별로 처리기를 고르며 수동 편집 가능합니다. AI 음성 복원 모델은 사용하지 않습니다.

## 15~20. 시간 효과와 편집

- 리버브의 감쇠, 좌우 딜레이 100·150 ms, 반복 레벨, 원음 비율과 점음표를 확인했습니다. 합성곱에 직접 넣은 IR의 위치와 진폭, IPC에서 같은 값이 복제될 때도 이어지는 울림을 검사했습니다. 오디오 꼬리 자르기는 96,000샘플, 보존과 페이드는 144,000샘플이었습니다. 마지막 1초 에너지는 보존 > 페이드 > 0입니다.
- 변조 7종과 왜곡·포화 9종을 포함한 새 처리기 40종은 4개 표본율에서 무음·짧은 버퍼·우회·원음 비율·유한값·블록 크기 차이를 검사했습니다. 특수 효과 20종은 실제 랙 조합입니다. [프리셋 60개](AUDIO_EFFECT_PRESETS.md), 압축 15개, 확장 5개, 공간 15개, 특수 효과 20개, 음성 모드 15개의 그룹 내 설정 중복과 출력 유한값을 검사했습니다.
- 스펙트럼은 512~32768점과 5개 창의 정수 빈 사인파 진폭을 비교했습니다. 스펙트로그램은 짧은 구간의 제한된 타일을 보관합니다. A/B, LUFS 또는 RMS 비교와 차이 신호를 제공합니다. 같은 입력의 비교 결과는 최대 두 개만 유지하며 외부 IR 사용 시 비교 캐시를 생략합니다.
- 채널 파라미터 자동화, EQ 밴드 삭제에 따른 레인 이동, 임의 블록 크기에서도 동일한 보간을 확인했습니다. 100트랙 및 100클립 일괄 계획은 원본 불변, 미리 듣기, 충돌, 잠긴 대상, 변경 번호와 재생성 검사를 포함합니다.
- 리턴의 FFT 1,024샘플과 병렬 서브믹스의 96샘플, 마스터 144샘플에서 총 지연 1,168샘플로 정렬됐습니다. 고정 잡음 감소·딜레이·리미터를 켠 임의 구간 재시작 비교에서 최대 오차 0을 측정했습니다. 적응형 효과와 무한 과거의 상태까지 같은 결과를 보장하지 않습니다.

## 21~24. 파일, 동기화와 부하

별도 음향 필터로 결과물을 생성하지 않고 앱의 렌더 큐와 PCM 믹서를 사용했습니다. FFprobe와 전체 디코드로 확인한 영상 두 개 모두 1920×1080, 30 fps, H.264와 AAC입니다. WAV는 48 kHz, 스테레오, PCM 24비트입니다.

| 프로젝트 | 영상 프레임 | 영상·오디오 시간 | 채널당 WAV 표본 | 동기 마커 | 검출 최대 위치 차이 |
|---|---:|---:|---:|---:|---:|
| BARA_AUDIO_EFFECTS_DEMO | 3,600 | 120초 | 5,760,000 | 120/120 | 0샘플 |
| BARA_AUDIO_EFFECTS_LONGFORM | 36,000 | 1,200초 | 57,600,000 | 1,200/1,200 | 0샘플 |

데모는 원음, 파라메트릭·그래픽 EQ, 압축, 제한, 게이트, 잡음 감소, 치찰음, 리버브, 딜레이, 특수 효과, 내레이션 보정을 10초씩 표시합니다. 배경과 동기 펄스가 별도 트랙에 있습니다. 31,817프레임 블록으로 재계산해 최종 WAV와 비교한 최대 절대 차이는 1.1892×10⁻⁷, RMS 차이는 6.6647×10⁻⁸입니다. 5,759,988개 프레임의 좌우가 달랐습니다. 스템 4개 합산과 마스터 WAV의 최대 차이는 24비트 3 LSB, RMS 차이는 1.157 LSB였습니다. 마스터의 144샘플 지연을 보정했습니다. 데모 WAV와 MP4의 복호화 결과 모두 −20.4 LUFS, −4.4 dBTP였습니다. AAC는 펄스 위치와 음량, 피크를 비교했습니다.

20분 프로젝트에는 6개 오디오 트랙, 363개 클립, 센드 3개, 리턴 2개, 음량과 EQ 자동화 각 1,201점이 있습니다. EQ, 컴프레서, 게이트, 잡음 감소, 공간 잔향, 핑퐁과 마스터 제한을 사용했습니다. WAV 재출력은 49.507초, MP4 출력은 344.872초가 걸렸습니다. 근거는 Reports/Timed_Master.json과 Reports/Render_Report.json입니다.

별도 16트랙 시험은 각 채널의 고역 통과, 그래픽 EQ, 컴프레서, 리미터, 총 4개 잡음 감소, 리턴 2개와 마스터 리미터를 포함했습니다. 48 kHz 스테레오 10초를 200 ms씩 50회 처리했습니다. 4.346초, 단일 코어 시간 기준 CPU 77.29%, 테스트 프로세스 표본 최대 RSS 229.09 MiB, 지연 1,312샘플, 최대 진폭 0.83223이었습니다. 이 수치는 소스 디코드와 화면 표시를 제외한 계산 부하입니다.

## 25~28. 수정 내역과 검증 한계

- 평탄 EQ와 사인파 응답은 정상 상태의 정수 주기 구간으로 비교했습니다. 파열음 처리에 2차 필터가 과도한 위상 차이를 만들어 1차 저역 검출로 수정했습니다. SVG 조작과 FFmpeg 준비 전 분석 요청, 표본율 변경 시 필터 상태, IPC에서 재생 중 IR 초기화, 탐색 시 FFT 창 경계도 수정했습니다.
- 첫 시험에서 4배 검출 후 −0.8 dBTP가 측정돼 여유를 0.7 dB로 조정했습니다. ADTS는 2초 입력이 메타데이터에서 2.607초로 추정됐습니다. 전체 디코드 시간 2.026667초와 프라이밍·패딩 허용량 최대 2,048샘플로 길이를 확인하도록 변경했습니다.
- 선택 미리 듣기는 8초 이내에서 새 처리 상태를 만듭니다. 효과를 적용한 전체 트랙을 디스크에 고정하는 별도 동결 기능은 없습니다. 긴 IR은 모노 첫 2초로 제한합니다. 자동 잡음·험 판단은 짧은 분석 창과 입력에 의존합니다. 장시간 전체 스펙트로그램을 한 번에 보관하지 않습니다. 일부 표준 기술명과 프리셋 이름은 영어로 유지합니다.
- 실제 사람 녹음의 음질과 물리 스피커 출력, 다른 PC에서의 장치 지연, 실시간 20분 연속 청취, 공인 트루 피크 계기 적합성은 검증하지 않았습니다. 렌더링은 20분 전체 구간을 검사했습니다.

## 29~31. 로컬 결과물과 사용법

- test-output/BARA_AUDIO_EFFECTS_DEMO 아래 같은 이름의 .barastudio 파일을 엽니다. Exports에 같은 이름의 WAV와 MP4, Master_Effects_Mix.wav, Voice_Effects.wav, Music_Effects.wav, Sound_Effects.wav, Ambient_Effects.wav가 있습니다.
- test-output/BARA_VOICE_ENHANCEMENT_TEST/Exports에 표의 Voice_로 시작하는 WAV 일곱 개, test-output/BARA_AUDIO_EFFECTS_LONGFORM/Exports에 20분 WAV와 MP4가 있습니다. 각 폴더의 Media를 프로젝트와 같이 유지하세요.
- test-output/BARA_AUDIO_FX_SIGNALS의 16·44.1·48·96 kHz 신호 은행은 무음, 임펄스, 정현파, 백색·분홍 잡음, 스윕, 계단, 좌우, 50·60 Hz, 버스트, 클릭, 클리핑, 합성 발화와 나이퀴스트 미만의 개별 시험 주파수를 담습니다. test-output/BARA_AUDIO_FX_CALIBRATION_V2와 verification/fx에 교정 출력과 측정 JSON이 있습니다.
- 저장소 루트에서 npm.cmd run dev로 실행합니다. Ctrl+O로 프로젝트를 열고 Alt+M → Audio FX → 대상 → 분석 → 음성 보정 → A/B → 효과 적용 순서로 검사합니다. Ctrl+Z와 Ctrl+Shift+Z로 복원하고 Ctrl+S로 저장합니다. Ctrl+M에서 파일을 내보냅니다. 언어는 Ctrl+,에서 바꿉니다.
- 재현 코드는 tests/fixtures/fx.mjs, tests/fxRender.test.ts, tests/fxVerify.test.ts, tests/fixtures/verifyAudio.mjs --fx, tests/e2e/fx.spec.ts에 있습니다. 기존 결과를 덮어쓰지 않도록 새 출력 공간에서 22단계 긴 음원 소스부터 준비합니다. 테스트 결과와 대형 렌더링은 로컬 전용입니다.
- 다음 단계는 기존 미디어 ID와 트랙 역할, 믹서 그래프, 자동화, 적용 계획 및 출력 경로를 음원 라이브러리에 연결할 수 있습니다.

## 추가 재생 측정과 실행 기록

20분 프로젝트에서 실제 Electron 재생을 약 20초간 관찰했습니다. 앱 표시값은 48 kHz, 시작 준비 3,150 ms, 언더런 0회였습니다. 재생 버튼을 누른 뒤 마스터에 첫 신호가 표시되기까지 3747 ms였습니다. 4초 간격으로 5회 표본을 얻은 Electron 프로세스 CPU 합계는 4.72~5.40%, 작업 집합 합계의 표본 최댓값은 2135.3 MiB였습니다. 작업 집합은 공유 페이지를 중복 집계할 수 있습니다. 별도 FFmpeg 프로세스는 포함하지 않았습니다. 17,970프레임에서 화면 탐색 27 ms, 다시 재생해 미터 확인까지 592 ms였고 35,910프레임에서 화면 탐색 52 ms, 다시 재생해 미터 확인까지 609 ms였습니다. 장치 왕복 지연과는 다른 지표입니다.

Node.js 24.24.0, Windows, AMD Ryzen AI 9 365에서 npm.cmd run dev로 창과 응답을 확인했습니다. typecheck, lint, build가 통과했습니다. npm.cmd run test -- --maxWorkers=3은 27개 파일에서 1,298개 통과, 1개 건너뜀입니다. 건너뛴 항목은 H.264 QSV 런타임을 쓸 수 있을 때만 실행하는 기존 검사입니다. 이 중 새 효과 단위 검사는 82개입니다.

앱에서 EQ 점 이동, A/B와 제거 신호, 재생 중 효과 미터와 AudioWorklet, 압축 곡선, 프로파일 추출과 스펙트로그램, 보정 계획 취소, 사용자 체인 저장, 프리셋 적용과 Undo·Redo, 15클립 일괄 분석, 4배 검출과 파형 범위 선택을 검사했습니다. 영어와 한국어 화면은 verification/index.html의 23번에서 볼 수 있습니다.

npm.cmd run test:e2e 최초 실행은 32.6분에 71개 통과, 2개 실패였습니다. SQUARE_TEST는 #studio 준비, PRODUCTION_DEMO는 Electron 실행에서 시간 초과가 났습니다. 앱 준비 대기를 30초로 두고 준비 실패 시 테스트 프로필 창을 닫도록 보완했습니다. 프레임 비교 기준은 그대로 두었습니다. 재빌드 후 두 영상과 효과 데모, 20분 재생 시나리오를 함께 실행해 4개가 통과했습니다. 정사각형 마스크 편집과 원복, 영상 프레임 비교를 포함합니다. 재검사를 합쳐 73개 시나리오 모두 통과를 확인했습니다.

## 2~3. 변경 파일

23단계 시작 시 기록한 파일 목록과 비교했습니다. 생성된 미디어·화면·임시 검증용 복사본은 개별 소스 파일 목록에서 제외합니다.

### 신규 (45)

- `src/renderer/src/fx/actions.ts`
- `src/renderer/src/fx/analysis.worker.ts`
- `src/renderer/src/fx/descriptions.ts`
- `src/renderer/src/fx/FX.module.css`
- `src/renderer/src/fx/Graphs.tsx`
- `src/renderer/src/fx/Inspector.tsx`
- `src/renderer/src/fx/Library.tsx`
- `src/renderer/src/fx/listen.ts`
- `src/renderer/src/fx/meter.worklet.js`
- `src/renderer/src/fx/tap.ts`
- `src/renderer/src/fx/Workspace.tsx`
- `src/shared/fx/creative.ts`
- `src/shared/fx/dynamics.ts`
- `src/shared/fx/engine.ts`
- `src/shared/fx/fft.ts`
- `src/shared/fx/filters.ts`
- `src/shared/fx/interSample.ts`
- `src/shared/fx/match.ts`
- `src/shared/fx/model.ts`
- `src/shared/fx/plan.ts`
- `src/shared/fx/presets.ts`
- `src/shared/fx/registry.ts`
- `src/shared/fx/space.ts`
- `src/shared/fx/voice.ts`
- `tests/e2e/fx.spec.ts`
- `tests/fixtures/fx.mjs`
- `tests/fixtures/signals.ts`
- `tests/fxRender.test.ts`
- `tests/fxVerify.test.ts`
- `tests/unit/fx.test.ts`
- `docs/AUDIO_EFFECTS_ENGINE.md`
- `docs/AUDIO_EFFECT_PRESETS.md`
- `docs/AUDIO_EFFECT_TEST_REPORT.md`
- `docs/COMPRESSOR.md`
- `docs/DELAY.md`
- `docs/DE_ESSER.md`
- `docs/GRAPHIC_EQ.md`
- `docs/LIMITER.md`
- `docs/NOISE_GATE.md`
- `docs/NOISE_REDUCTION.md`
- `docs/PARAMETRIC_EQ.md`
- `docs/REVERB.md`
- `docs/SPECTRUM_ANALYZER.md`
- `docs/VOICE_ENHANCEMENT.md`
- `vitest.config.mts`

### 수정 (38)

- `src/main/audio/mix.ts`
- `src/main/audio/service.ts`
- `src/main/engine/validate.ts`
- `src/main/render/engine.ts`
- `src/main/render/plan.ts`
- `src/renderer/src/audio/playback.ts`
- `src/renderer/src/components/engine/Export.tsx`
- `src/renderer/src/components/engine/Panels.tsx`
- `src/renderer/src/mixer/actions.ts`
- `src/renderer/src/mixer/Mixer.tsx`
- `src/renderer/src/mixer/Routing.tsx`
- `src/renderer/src/mixer/session.ts`
- `src/renderer/src/mixer/Tools.tsx`
- `src/renderer/src/preview/provider.ts`
- `src/shared/audio/ipc.ts`
- `src/shared/engine.ts`
- `src/shared/mixer/automation.ts`
- `src/shared/mixer/board.ts`
- `src/shared/mixer/engine.ts`
- `src/shared/mixer/plan.ts`
- `src/shared/mixer/routing.ts`
- `src/shared/mixer/schema.ts`
- `src/shared/project.ts`
- `src/shared/render.ts`
- `tests/e2e/helpers.ts`
- `tests/examplePipeline.ts`
- `tests/fixtures/verifyAudio.mjs`
- `docs/AUDIO_AUTOMATION.md`
- `docs/AUDIO_EFFECT_RACK.md`
- `docs/AUDIO_ENGINE.md`
- `docs/AUDIO_EXPORT.md`
- `docs/DEVELOPMENT_LOG.md`
- `docs/MIXER_AUTOMATION.md`
- `docs/ROADMAP.md`
- `docs/SHORTCUTS.md`
- `docs/USER_GUIDE_KO.md`
- `README.md`
- `verification/index.html`
