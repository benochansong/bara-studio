# 25단계 자동 믹스 시험 보고서

## 1–3. 범위와 파일

시퀀스별 자동 믹스, PCM 발화 후보 추출, 자막·외부 시간 입력, 발화와 감소 곡선 편집기, 실제 사이드체인과 오프라인 처리, 레벨링, 마스터 정합, 프로필, 전후 비교를 연결했습니다. 새 파일과 수정 파일은 맨 아래에 구분했습니다. 기존 작업 트리가 미커밋 상태여서 25단계 시작 시각의 파일 목록과 수정 시간을 기준으로 비교했습니다.

## 4–9. 신호 처리와 검출

[구조](AUTO_DUCKING.md) · [음성 감지 방식](VOICE_ACTIVITY_DETECTION.md) · [실시간 압축](SIDECHAIN_COMPRESSION.md) · [복원 순서](DUCKING_ENVELOPE.md)

48kHz 스테레오 60초, 채널당 2,880,000샘플입니다. 원본 및 처리 신호는 test-output/BARA_AUTO_MIX_REFERENCE에 있습니다. 좌우 서로 다른 고정 주파수, 간헐적 발화 대체음, 무음, 잡음, 효과, 좌우 시간 마커와 환경 신호를 생성했습니다. 세 발화 구간 모두 시작은 5, 20, 40초로 정확했고 종료는 15.05, 35.05, 50.05초로 각각 50ms 늦었습니다. 검출기의 평활·무음 판정까지 포함한 값입니다.

12dB 첫 변화는 4.850042초, 4.95초에 6dB, 5.05초에 목표량에 도달했습니다. 15.05초 감지 종료 이후 350ms까지 유지하고 900ms에 걸쳐 복원했습니다. 16.299896초가 마지막 차이였습니다. 하드 니, −20dB 임계값, −10dB 입력, 4대 1 비율의 검출기를 안정화해 7.5dB를 확인했습니다. 5ms 미리 읽기에서는 240샘플을 지연 보상하고 키 신호가 마스터에 한 번만 나타나는지 검사했습니다.

아래 데모 내레이션은 24단계의 Windows 로컬 합성 음성입니다. 사람의 수동 라벨과 비교한 인식률, 언어별 오검출률, 화자 식별 성능은 측정하지 않았습니다.

## 10–18. 자동 믹스와 음량

3분 프로젝트는 기존 음원 라이브러리의 내레이션, 음악 5종, 환경음 5종, 효과음을 사용했습니다. 발화 후보 27개, 균일화 구간 41개, 편집점 354개, 겹침 및 충돌 후보 625건을 얻었습니다. 자막 19개 모두 검출 발화와 시간상 겹쳤습니다. 제목은 ‘미래 산업 기술과 새로운 직업’입니다.

[음성 균일화](AUTO_VOICE_LEVELING.md)는 최대 증폭 6dB를 사용했습니다. [우선순위](AUDIO_PRIORITY.md)에 따라 음성 중 음악 12dB, 환경음 6dB, 효과음 4dB를 요청했습니다. 음악과 환경음의 발화 내부 100ms 창 523개에서 원본 WAV와 처리 WAV의 RMS 차이 중앙값이 12.0000001dB와 5.99999996dB입니다. 4·39·81·128·173초의 복원 창에서는 각각 차이 0dB입니다. 효과음은 겹침을 따라 가변 감쇠하며 개별 결과물 자체의 라우드니스가 −29.8 LUFS입니다. 해당 파일의 마스터 처리 전 스템과 마스터 전체를 구분합니다.

[주파수 선택](SIDECHAIN_COMPRESSION.md) 단위 시험에서 1.6kHz 신호가 80Hz보다 더 감소했습니다. 30개 프리셋의 스키마와 파라미터 구분을 확인했습니다. 30개 전체를 각각 렌더링하지는 않았습니다.

| 마스터 | 3분 LUFS | 20분 LUFS |
| --- | ---: | ---: |
| 원본 | −24.5 | 별도 측정 없음 |
| 감소·균일화 후, 정합 전 | −23.6 | −21.3 |
| 정합 후 | −17.6 | −15.3 |
| 정합 후 트루 피크 | −1.7 dBTP | −2.7 dBTP |

두 프로젝트 모두 목표 −14 LUFS에 앞서 최대 증폭 6dB에 걸렸습니다. 정합을 위해 리미터로 추가 압축하지 않았습니다.

## 19. 고정 감소량 정확도

안정 구간과 복원 구간의 허용 절대 진폭 오차를 0.000001로 정했습니다. 최대 오차는 0.00000000625 미만이고, 음성 신호는 모든 시험에서 차이가 0이었습니다. 단독 스템의 선형 진폭을 비교한 값입니다.

| 요청 dB | 실제 dB | 진폭비 |
| ---: | ---: | ---: |
| 0 | 0 | 1 |
| 3 | 2.99999983 | 0.70794580 |
| 6 | 6.00000018 | 0.50118722 |
| 9 | 9.00000018 | 0.35481338 |
| 12 | 11.99999987 | 0.25118865 |
| 18 | 18.00000021 | 0.12589254 |
| 24 | 24.00000029 | 0.06309573 |

## 20–23. 실제 출력과 자원

기존 snapshotForRender, prepare, Queue와 render를 사용했습니다. 검증 스크립트는 만들어진 파일을 디코딩합니다. 최종 미디어를 다시 인코딩하지 않습니다. 각 프로젝트의 Reports/Decoded.json, Analysis.json과 FFprobe_Result.json에 수치가 있습니다.

| 프로젝트 | 시간 | 1080p30 H.264 | 채널당 샘플 | WAV 파일 |
| --- | ---: | ---: | ---: | ---: |
| BARA_AUTO_DUCKING_DEMO | 180초 | 5,400프레임 | 8,640,000 | 11 |
| BARA_AUTO_MIX_LONGFORM | 1,200초 | 36,000프레임 | 57,600,000 | 5 |

- test-output 아래 각 프로젝트의 Exports 폴더에 프로젝트 이름과 같은 MP4, Narration_Processed, Music_Ducked, Ambient_Ducked, Sound_Effects, Master_AutoMix WAV가 있습니다. 3분 폴더에는 BARA_AUTO_MIX_BEFORE, BARA_AUTO_MIX_AFTER, Music_Original, Ambient_Original, Narration_Original, Master_Original WAV도 있습니다.
- 모든 WAV는 PCM 24비트, MP4는 AAC이고 48kHz 스테레오입니다. 전체 디코딩에서 절댓값 1 이상 샘플은 없었습니다. 마스터 WAV와 AAC 상호상관의 최대 지연은 3분 7개, 20분 5개 검사 지점에서 모두 0샘플입니다. 모든 프레임의 입 모양 동기를 보장하는 시험은 아닙니다.
- 장편은 한국어 합성 한 문장을 반복한 부하 시험입니다. 음성 300개, 음악 100개, 효과음 120개, 환경음 100개, 8개 오디오 트랙, 2개 버스, 자막 300개, 자동화 점 7,212개입니다. 300개 자막 각각에 검출 발화가 겹쳤습니다. 겹침 후보는 6,480건입니다.
- 분석과 재측정은 3분에서 27.70초, 20분에서 140.63초입니다. 테스트 프로세스의 CPU 사용자+커널 누적 시간은 31.50초와 270.36초입니다. 장편 최대 RSS는 596.5MiB입니다. 단편은 같은 프로세스의 장편 시험 뒤에 실행되어 598.0MiB라는 최대치에 앞 시험도 포함됩니다. FFmpeg 자식 프로세스의 자원은 제외했습니다.
- 1시간 16트랙 시험은 1,000개 발화, 10,000개 이상 점을 생성하고 중간 위치의 PCM 한 블록을 검사했습니다. 전체 1시간 신호를 분석·출력한 결과는 아닙니다.

## 24–27. 검증과 제한

- 타입과 린트, 격리된 출력 폴더의 Electron 빌드를 확인했습니다. 전용 단위 검사 58건, 60초 PCM 정밀도 검사, 장편과 단편 렌더 검사를 통과했습니다. 최초 전체 단위 실행에서 기존 가변 프레임레이트 검사가 5초를 넘었습니다. 30초 제한으로 재실행하니 13건이 통과했습니다.
- 초기 미터 검사에서 그래프 첫 채널인 A4의 6dB를 음악 결과로 읽던 오류를 A2 ID 기준으로 고쳤습니다. 스템 출력에서 외부 키가 잘리지 않도록 수정하고, 자동화의 입출력 지연과 리미터 전 이득, 선택 클립 정합 경로를 분리했습니다.
- [검사 원리와 제약](AUDIO_CONFLICT_ANALYSIS.md)을 참고하세요. 고정·검출 방식의 한계, 대역 감쇠와 제어량의 차이, 사람 음성 및 실제 청취 미검증은 위와 같습니다. 지원되지 않는 음성 모델은 추가하지 않았습니다.

## 28–30. 실행과 다음 단계

START_BARA_STUDIO.bat 또는 npm.cmd run dev로 실행합니다. [한글 실습](USER_GUIDE_KO.md)과 [믹스 실행](AUTO_MIXING.md)을 따라 9초부터 A/B를 비교하세요. 다음 단계용 TTS JSON과 자막 단어 시간 연결은 [발화 시간 규약](VOICE_ACTIVITY_DETECTION.md), 호환성과 변경 검사는 [자동화 계획](AUDIO_AUTOMATION_PLAN.md)을 참조하세요.

### Electron 전용 검사

격리 프로필에서 프로젝트 사본을 열었습니다. 미디어를 사본 밖에 두면 누락 경고가 나타나므로 Media도 복사했습니다. 3분 예제에서 설정을 기본 임계값 −35dB로 초기화하고 자동 분석, A/B 전환, 초안 적용, 실행 취소와 다시 실행을 검사했습니다. 저장된 예제는 −40dB를 사용하므로 기본값으로 다시 분석한 화면과 발화 수가 다릅니다. 장편에서는 제거와 취소·복원 및 파일 재해석을 검사했습니다. 두 시나리오 모두 통과했습니다. 시스템 스피커의 소리를 사람이 직접 들은 시험은 수행하지 않았습니다. 전체 공통 회귀 검사와 개발 모드 결과는 개발 기록에 별도로 남깁니다.

## 신규 파일

- `src/main/duck/analyze.ts`
- `src/main/duck/jobs.ts`
- `src/main/duck/worker.ts`
- `src/shared/duck/detect.ts`
- `src/shared/duck/envelope.ts`
- `src/shared/duck/manual.ts`
- `src/shared/duck/model.ts`
- `src/shared/duck/plan.ts`
- `src/shared/duck/presets.ts`
- `src/shared/duck/runtime.ts`
- `src/renderer/src/duck/Controls.tsx`
- `src/renderer/src/duck/Curve.tsx`
- `src/renderer/src/duck/Panel.module.css`
- `src/renderer/src/duck/Panel.tsx`
- `src/renderer/src/duck/Report.tsx`
- `src/renderer/src/duck/state.ts`
- `tests/duckRender.test.ts`
- `tests/duckSignals.test.ts`
- `tests/e2e/duck.spec.ts`
- `tests/fixtures/verifyDuck.mjs`
- `tests/unit/autoPlan.test.ts`
- `tests/unit/duck.test.ts`
- `docs/AUDIO_AUTOMATION_PLAN.md`
- `docs/AUDIO_CONFLICT_ANALYSIS.md`
- `docs/AUDIO_PRIORITY.md`
- `docs/AUTO_DUCKING.md`
- `docs/AUTO_MIXING.md`
- `docs/AUTO_MIX_TEST_REPORT.md`
- `docs/AUTO_VOICE_LEVELING.md`
- `docs/DUCKING_ENVELOPE.md`
- `docs/LOUDNESS_MATCHING.md`
- `docs/SIDECHAIN_COMPRESSION.md`
- `docs/VOICE_ACTIVITY_DETECTION.md`

## 수정 파일

- `README.md`
- `src/preload/index.ts`
- `src/shared/bridge.ts`
- `src/shared/project.ts`
- `src/shared/render.ts`
- `src/main/audio/mix.ts`
- `src/main/audio/service.ts`
- `src/main/render/plan.ts`
- `src/shared/audio/ipc.ts`
- `src/shared/mixer/automation.ts`
- `src/shared/mixer/board.ts`
- `src/shared/mixer/engine.ts`
- `src/shared/mixer/routing.ts`
- `src/shared/mixer/schema.ts`
- `src/renderer/src/audio/playback.ts`
- `src/renderer/src/audio/Sources.tsx`
- `src/renderer/src/mixer/Mixer.tsx`
- `src/renderer/src/mixer/Tools.tsx`
- `src/renderer/src/components/engine/Common.tsx`
- `src/renderer/src/components/engine/Export.tsx`
- `src/renderer/src/components/layout/Editor.tsx`
- `tests/examplePipeline.ts`
- `tests/e2e/helpers.ts`
- `docs/DEVELOPMENT_LOG.md`
- `docs/ROADMAP.md`
- `docs/SHORTCUTS.md`
- `docs/USER_GUIDE_KO.md`
- `verification/index.html`
