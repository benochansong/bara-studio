# 동기화 검증

오른쪽 **검사** 탭에서 항목을 클릭하면 해당 프레임으로 이동합니다. 먼저 계획을 생성해야 전체 변경을 검사할 수 있습니다. 정보는 기준 길이 차이, 속도, 반복 미디어 등을 표시합니다. 경고는 검토가 필요하고, 치명적인 충돌은 적용을 차단합니다. 점수는 계산하지 않습니다.

|상태|확인과 조치|
|---|---|
|영상 부족|V1 빈 시간의 프레임 수를 확인하고 알맞은 클립을 추가합니다. 초 단위는 프레임 수를 프로젝트 FPS로 나눕니다.|
|음성 부족 또는 잘림 위험|음성 트랙, 원본 테이크, 유효 구간과 대상 길이를 확인합니다. 음성 길이에 맞추기를 누른 뒤 다시 계산합니다.|
|미디어 오프라인|원본을 다시 연결하고 분석합니다. 오프라인 상태로 프로젝트를 열어도 연결 정보는 남습니다.|
|자막 시차 또는 읽기 속도|발화와 문구를 대조하고 시작·끝 여유를 바꾸거나 자막 편집기에서 줄을 나눕니다. 1초당 18자 초과는 검토 대상입니다.|
|추정 또는 오래된 소스|실제 음성을 배치하거나 Whisper에서 다시 인식합니다. 추정 시간을 실제 단어 측정으로 해석하지 마세요.|
|잠금, 수동 편집 또는 겹침|장면을 제외하거나 작업 범위를 바꿉니다. 전체 클립 덮어쓰기를 강제하는 옵션은 없습니다.|
|전환 또는 모션|진입·퇴장 길이와 양쪽 여유 프레임을 확인하고 필요하면 전환 끄기를 사용합니다.|
|배경음 부족, 중복 효과음|두 번째 곡이나 사용 허용한 반복 구간을 추가하고 간격과 동시 수를 확인합니다.|
|음량 경고|양의 게인은 점검 신호입니다. 최종 클리핑 여부는 기존 오디오 미터와 출력물 분석으로 확인합니다.|
|고정 위치 충돌|고정 프레임과 제외 장면, 뒤쪽 음성 위치를 확인합니다. 고정 위치를 유지할 수 있는 범위로 조절합니다.|

## 재현 절차

로컬 Node와 프로젝트 의존성, Windows용 FFmpeg가 필요합니다. 실제 음성 생성은 Heami 음성과 [다국어 Small](WHISPER_INSTALLATION.md)을 사용합니다. 재현용 원본은 24단계 라이브러리 데모와 27단계 한국어 장문 프로젝트입니다. 테스트 산출물은 test-output에 남기고 기존 출력은 덮어쓰지 않습니다.

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test -- --maxWorkers=4
npx.cmd vitest run tests/unit/sync.test.ts --reporter=verbose
npx.cmd vitest run tests/syncVoice.test.ts
npx.cmd vitest run tests/syncRender.test.ts
$env:BARA_SYNC_LONG_MP4='1'
npx.cmd vitest run tests/syncLong.test.ts
node tests/fixtures/verifySpeech.mjs BARA_AUTO_SYNC_PRODUCTION_DEMO BARA_AUTO_SYNC_LONGFORM
node tests/fixtures/verifySync.mjs BARA_AUTO_SYNC_PRODUCTION_DEMO BARA_AUTO_SYNC_LONGFORM
npm.cmd run build
npx.cmd playwright test sync.spec.ts syncStart.spec.ts
npm.cmd run test:e2e
npm.cmd run dev
```

기본 장문 시험은 5개 구간을 내보냅니다. 환경변수를 1로 설정하면 전체 36,000프레임도 내보냅니다. 기존 산출물이 있다면 해당 파일을 다시 읽어 검사합니다. 신규 렌더링과 기존 파일 재검증은 [보고서](AUTO_SYNC_TEST_REPORT.md)에 구분합니다.
