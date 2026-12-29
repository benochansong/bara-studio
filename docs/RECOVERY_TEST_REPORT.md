# BARA STUDIO 54 · 자동 저장과 장애 복구 검증

2026-12-28 · Windows x64, 로컬 Node 24.24, Electron, Vitest, Playwright, FFmpeg·FFprobe. **종합 판정은 부분 구현이다.** 실제 편집 상태 복구와 원본 보존을 확인했다. 아직 모든 제작 도구와 하드웨어 장애를 검증하지 않았다.

## 구현 결과

1. **기존 구조 분석** · Electron Main의 Projects와 ProjectFiles, 원자적 쓰기와 기존 백업, 미디어 접근 승인, Zustand 이력, 제작 큐, 이미지 작업 기록을 확인했다. [53번](LARGE_PROJECT_TEST_REPORT.md)의 변경 집합과 수동 저장 메타데이터에서 출발했다. 수동 저장 메타데이터만으로는 편집 내용을 재생할 수 없어 검증 가능한 본문을 별도로 보관한다.
2. **신규 기능** · [자동 저장](AUTO_SAVE.md), 증분과 전체 사본, 실행 중단 판별, [작업 복구 센터](CRASH_RECOVERY.md), [버전](PROJECT_VERSION_HISTORY.md), [보관 정책](BACKUP_MANAGEMENT.md), 안전 모드, 선택 복구, 이미지 결과 대조와 내보내기 설정 복원을 추가했다.
3. **기존 기능 수정** · 프로젝트 수정 감지, 복사본 저장, 종료와 폐기 처리, 메뉴·설정·상태 표시줄, 한영 키, 기존 AI와 내보내기 경로를 연결했다. .barastudio 버전 1을 유지한다. [호환성과 무결성](PROJECT_INTEGRITY.md). 새 패키지를 설치하지 않았다.
4. **파일 목록** · 아래 신규·수정 파일은 54번 시작 직전 파일과 시각을 대조했다. 로컬 Git에 초기 커밋이 없어 단계별 Git diff와 차이가 있을 수 있다. 생성한 시험 자료는 별도 링크로 구분했다. 커밋·푸시하지 않았다.
5. **자동 저장** · 기본 60초, 변경이 있을 때만 별도 사본을 만든다. 수동 저장 표시를 유지한다. 설정과 단축키는 환경 설정에 보존한다. [설정 화면](../reports/screenshots/Recovery/Settings.png).
6. **증분** · 직전 상태의 ID와 리비전, 편집 세션, 프로젝트, 연속 순번과 체크섬을 확인한다. 기본 20단계와 15분, 단일 차분 크기에 따라 전체로 전환한다. 여러 편집을 한 번에 기록할 수 있다. 누락된 저장 단계를 임의로 이어 붙이지 않는다.
7. **프로젝트 복구** · 실제 비정상 종료 후 사본을 검증했다. 현재 상태부터 보존하고 새 ID와 빈 경로로 열었다. 새 이름에 저장·재실행 후 변경을 확인했다. [검증 화면](../reports/screenshots/Recovery/Center.png).
8. **버전 관리** · 수동·자동·체크포인트와 주요 작업 전후 기록, 이름 변경, 고정, 보호 삭제와 구조 비교를 제공한다. 대본·장면·시퀀스·트랙·클립·자막·애니메이션·그래픽·믹서·스토리보드·AI 묶음은 지원하는 조합에 한해 계획 검토 후 하나의 편집으로 적용한다.
9. **AI 복구** · 별도의 150건 이미지 큐에서 실제 PNG와 개별 처리 기록 117건을 읽어 복사본에 다시 등록하고 33건만 대기로 남겼다. 입력 변경 및 응답 미확정은 Unknown으로 분리했다. 외부 모델 호출은 0건이다. [AI 제약과 절차](AI_JOB_RECOVERY.md).
10. **렌더 복구** · [실제 중단과 새 출력](../reports/recovery-render.json). 직업 소개 15분 작업 중단 후 [앞 3초](../test-output/Phase54-render-xkWBXT/BARA_CAREER_TOP10_QA_Recovered/Exports/Recovery.mp4)와 [중첩 12초](../test-output/Phase54-render-xkWBXT/Nested_Sequence_Test_Recovered/Exports/Recovery.mp4)의 프레임·오디오 길이를 확인했다. 후자는 53번의 복구 전 MP4와 전체 SHA-256이 같다. [재시작 절차](RENDER_RECOVERY.md).
11. **외장 저장장치** · 시험 디렉터리의 위치를 바꾸고 동일 경로에 다른 토큰을 둬서 앱 내부 저장소로 전환되는지 확인했다. 원본 변경 시 교체 거부를 확인했다. 실제 물리 분리 및 드라이브 문자 자동 추적은 미검증이다.
12. **장애** · [독립 프로세스 종료 6건](../reports/recovery-interruptions.json). 부분 기록은 r1, 동기화 후 및 확정 직후에는 r2를 선택했다. 두 저장 형식 모두 직전 정상본이 바이트 단위로 유지됐다.
13. **성능** · 3시간 구조의 클립 한 개 속성 변경 5회에서 전체 평균 751.57ms, 증분 459.04ms다. 아래 표를 참고한다.
14. **TypeScript** · `npm run typecheck`로 프로젝트와 테스트를 검사했다. 타입 오류를 고친 뒤 검사 결과를 아래에 기록했다.
15. **빌드** · `npm run test:e2e` 안의 `npm run build`에서 Main, 복구 작업 스레드, preload, renderer를 빌드했다. 설치 프로그램을 만들지는 않았다.
16. **자동화** · 전체 단위 회귀 60파일 3,075건 통과, 조건부 1건 생략. 마지막 긴급 저장 위치와 애니메이션 검증 추가 후 복구 전용 3파일 12건 통과. 전용 시험은 전체 단위 시험과 일부 겹친다. 선택한 실제 Electron 시나리오는 아래와 같다.
17. **남은 범위** · [제한 사항](KNOWN_LIMITATIONS.md). 모든 세부 항목의 독립 병합, 시점별 썸네일·두 과거 버전의 정밀 비교, 다중 출력 큐·세그먼트 재사용, 전체 모델별 재개, 서비스별 용량 통합, 모든 GPU·플러그인·효과의 선택적 차단은 미완료다. 복구 결과 파일은 선택한 사본 검증 시점의 요약이며 이후 수작업 전체의 증명은 아니다.
18. **직접 확인할 항목** · 원본 미디어 별도 보관, 복구 폴더의 여유와 접근 권한, 복사본의 프레임·소리·자막, 유료 요청의 실제 처리 여부, 새 출력 경로를 확인한다. [한국어 사용법](USER_GUIDE_KO.md) · [단축키](SHORTCUTS.md).
19. **다음 단계 준비** · 기존 번역 키에 한영 문구와 복구 설정을 통합했다. 55번 전면 다국어 구현은 시작하지 않았다.

## 제작 프로젝트와 장애 범위

| 프로젝트 | 실제 시험 | 범위 |
|---|---|---|
| A Newssue 경제 | 30분 시험본 복제 후 편집, 5초 설정, 실제 Electron 종료와 복구, 고정·새 저장·세 번째 실행 | 53번 경제 카드와 자막 중심. 한국어 내레이션을 새로 제작하지 않았다. |
| B 균형잡힌 성장 | 16,860프레임, 클립 166개, 자막 79개. 대본 장면을 복구하고 다른 이미지 클립 이름을 보존, Undo 및 재직렬화 | 기존 시험 이미지 2개. 캐릭터의 연령과 미술 스타일은 평가하지 않았다. |
| C KidoSong | 시퀀스 13개, 자막 604개. 실제 격리 이미지 이동 후 오프라인 판별과 재연결 | 음악 없는 시험 자료. 음원 자체 복구는 제외했다. |
| D 직업 소개 TOP 10 | 27,000프레임 작업을 큐에서 취소, 미완성 출력 미확정, 90프레임 재출력 | 전체 15분 재출력과 FFmpeg 프로세스 강제 종료 시험은 아니다. |
| E 미래 기술 | 36,000프레임, 미디어 466개, 장면 자막 150개. 기존 AI 작업 1건은 검토 필요로 분리 | 별도 150개 파일 대조와 합성 PNG 처리 기록 시험을 사용했다. 모델이 실제 117장 생성 중 종료된 상황과 구분한다. |
| F 대규모 | 324,000프레임, 1만 클립, 10만 키, 중첩·복합과 오디오 트랙 구조. 매 회 전체 사본과 재적용본 비교 | 구조 시험이다. 실제 출력은 360프레임 중첩 영상에서 검증했다. |

[제작 프로젝트 검사 원자료](../reports/recovery-production.json) · [시험 코드](../tests/production54.test.ts) · [개별 이미지 처리 기록 시험](../tests/unit/recovery54.test.ts)

- 일부만 기록된 JSON, 틀린 해시, 중간 링크 누락, 위조 순번, 세션 바꿔치기, 잠금·고정, 미디어 접근, 원본 외부 변경, 저장 전 실패와 재시도, 비정상·정상 마커를 시험했다. 디스크 부족·쓰기 제한·잠금 등은 오류 코드나 콜백 주입 시험이다.
- 최초 동률 시각에서 과거 버전이 먼저 선택되어 리비전과 순번을 추가했다. Windows 링크 생성 제한은 임시 시험 폴더에서 다시 검증했다. 불완전 임시 파일은 삭제하지 않았다.
- 오류 표시·이력 검증만으로 실제 정전·메모리 고갈·장치 물리 분리·GPU 장애·복구 중 재차 종료·동일 파일 다중 인스턴스 경합의 모든 경우를 입증하지 않았다. 자동 요청 중복과 수동 저장 경합의 모든 타이밍을 강제하지 않았다.

## 측정

[첫 측정](../reports/recovery-benchmark-initial.json) · [검증 결과 재사용 후](../reports/recovery-benchmark.json) · [측정 코드](../tests/bench54.test.ts)

| 저장 엔진 작업 | 평균 ms | 중앙값 ms | P95 ms |
|---|---:|---:|---:|
| 전체 사본 | 751.57 | 752.02 | 784.17 |
| 증분 | 459.04 | 460.06 | 485.11 |
| 체인 재적용과 복구 검사 | 484.98 | 476.66 | 516.96 |
| 전체 파일 읽기·해시·파싱 | 89.21 | 91.89 | 97.61 |

첫 전체 사본 793.68ms. 반복 본문 12,585,875바이트와 증분 256바이트, 프로세스 최대 RSS 656,650,240바이트다. 헤더·파일 시스템 할당은 별도다. IPC·화면 시간은 제외했다. 첫 구현은 증분 평균 925.76ms로 전체보다 느려 이미 검증한 체인의 서명을 재사용했다. 매번 전체 체인의 체크섬은 확인한다. 각 5회뿐이며 동시 부하가 달라 결과를 일반화할 수 없다.

## 편집기에서 관찰한 응답성

- [클립 1만 개 UI 원자료](../reports/recovery-ui.json) · 기존 파일 복제, 챕터 두 번 편집, 7초 간격, 1920×1080 화면. 첫 자동 저장 상태 표시 구간은 1,078.1ms, 두 번째는 393.5ms였다. 본문은 12,424,434바이트와 335바이트다. requestAnimationFrame 사이 간격의 평균·P95·최대는 각각 4.45·4.30·73ms와 4.19·4.70·6ms다. 평균에 긴 지연 한 번이 반영됐다. [이전 전달 방식](../reports/recovery-ui-initial.json)의 첫 최대 간격은 308ms였다. 변경 전후 각 1회이며 편집 자체가 포함된 저장 전 구간에도 552ms까지 정지가 있었다.
- [4K 영상 재생](../reports/recovery-playback.json) · 51번 4K 30fps 시험 영상의 실제 프로그램 모니터 표시 번호를 21초간 관찰했다. 시작 전 비교 3초에 83장, 저장 표시 구간 약 5.106초에 153장, 종료 직후 3초에 90장이다. 각각 27.67, 29.97, 30fps다. 관찰 구간 내부의 누락 번호는 각각 7, 0, 0개다. 디스플레이 패널의 출력이나 오디오 싱크를 직접 측정하지 않았다. 시험 중 브라우저 초기화 실패가 한 번 발생했다. 해당 실행은 제외하고 새 프로필에서 다시 측정했다. [별도 동시 부하 시험](../reports/recovery-playback-concurrent.json)도 저장 완료 표시까지 5초 이상 걸렸다. 이 지연은 추가 조사 대상이다.

## 재현 명령과 확인 범위

기존 50번 성장·직업·미래 기술, 51번 4K, 53번 경제·KidoSong·중첩·부하 시험 프로젝트와 원본 경로, resources/ffmpeg/win32-x64가 필요하다. 시험 파일과 사용자 원본을 분리했다. 하드 링크와 정션을 지원하는 임시 디렉터리에서 실행했다.

| 명령 | 결과 |
|---|---|
| npm run typecheck, npm run lint | 통과 |
| npm test -- --maxWorkers=3 --testTimeout=180000 | 3,075 통과, 1 생략 |
| npm run test:recovery54 | 12 통과. 장애 경계 6가지와 150개 처리 기록을 포함 |
| npm run benchmark:recovery | 1 통과 |
| npm run test:recovery-render | 1 통과 |
| npm run test:e2e -- playback54.spec.ts latency54.spec.ts recovery54.spec.ts --workers=1 | 프로덕션 빌드와 3개 시나리오 통과 |
| 추가 선택 E2E | 기존 파일과 한글 경로, 복합 클립 보관·재개방, DOCX·PDF 왕복 통과. 로컬 제작물 읽기는 별도 환경 변수 미지정으로 생략 |

마지막 재검증에서 JSON·TXT 내보내기와 재개방을 확인했다. 두 파일 모두 해당 시험 프로젝트 이름과 사용자 폴더 문자열을 포함하지 않았다. 초기 단축키가 순위 영상 및 쇼츠 명령과 겹쳐 변경했다. 4개 기본 조합으로 새 사본, 체크포인트, 버전 목록, 복구 센터 열기를 재검증했다. 전체 Playwright 모음은 실행하지 않았다. [화면 측정 시험](../tests/e2e/latency54.spec.ts) · [재생 시험](../tests/e2e/playback54.spec.ts) · [종료·재시작 시험](../tests/e2e/recovery54.spec.ts) · [프로세스 장애 시험](../tests/crash54.test.ts)

## 신규 파일 33개

- src/main/recovery/artifacts.ts
- src/main/recovery/copy.ts
- src/main/recovery/disk.ts
- src/main/recovery/operations.ts
- src/main/recovery/service.ts
- src/main/recovery/sessions.ts
- src/main/recovery/temporary.ts
- src/main/recovery/vault.ts
- src/main/recovery/worker.ts
- src/shared/recovery/delta.ts
- src/shared/recovery/model.ts
- src/renderer/src/recovery/Center.tsx
- src/renderer/src/recovery/plan.ts
- src/renderer/src/recovery/recovery.css
- src/renderer/src/recovery/Settings.tsx
- src/renderer/src/recovery/state.ts
- docs/AI_JOB_RECOVERY.md
- docs/AUTO_SAVE.md
- docs/BACKUP_MANAGEMENT.md
- docs/CRASH_RECOVERY.md
- docs/PROJECT_INTEGRITY.md
- docs/PROJECT_VERSION_HISTORY.md
- docs/RECOVERY_TEST_REPORT.md
- docs/RENDER_RECOVERY.md
- tests/bench54.test.ts
- tests/crash54.test.ts
- tests/production54.test.ts
- tests/render54.test.ts
- tests/e2e/latency54.spec.ts
- tests/e2e/playback54.spec.ts
- tests/e2e/recovery54.spec.ts
- tests/fixtures/interrupt54.mjs
- tests/unit/recovery54.test.ts

## 수정 파일 29개

- src/main/index.ts
- src/preload/index.ts
- src/shared/bridge.ts
- src/shared/files.ts
- src/main/ai/engine.ts
- src/main/media/session.ts
- src/main/services/history.ts
- src/main/services/projects.ts
- src/renderer/src/features/commands.ts
- src/renderer/src/features/projects.ts
- src/renderer/src/i18n/en.json
- src/renderer/src/i18n/ko.json
- src/renderer/src/imageGen/Queue.tsx
- src/renderer/src/imageGen/state.ts
- src/renderer/src/oneclick/runner.ts
- src/renderer/src/stores/editor.ts
- src/renderer/src/stores/preferences.ts
- src/renderer/src/components/dialogs/Dialogs.tsx
- src/renderer/src/components/dialogs/ProjectEvents.tsx
- src/renderer/src/components/engine/Export.tsx
- src/renderer/src/components/layout/Chrome.tsx
- docs/DEVELOPMENT_LOG.md
- docs/KNOWN_LIMITATIONS.md
- docs/ROADMAP.md
- docs/SHORTCUTS.md
- docs/USER_GUIDE_KO.md
- tests/examplePipeline.ts
- README.md
- package.json
