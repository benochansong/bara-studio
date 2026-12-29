# Windows 통합 검증

## 결과

[환경과 기준선](PHASE_2_INTEGRATION.md)을 참고한다. npm run dev로 앱 창을 확인하고 종료했다. npm run typecheck, npm run lint, npm run build가 통과했다. Main, preload, Renderer 빌드를 실제 Electron에서 실행했다. npm run test의 24개 파일 1,124건 통과, 환경상 한 건 생략이다. npm run test:e2e 첫 전체 60건 중 59건 통과, history 한 건은 120초 제한 초과다. 해당 파일의 경과 시간이 8.4분으로 튀었다. 원인은 단정하지 않는다.

수정 후 npx playwright test phase2.spec.ts engine.spec.ts history.spec.ts files.spec.ts media.spec.ts에서 history 두 건과 다섯 프로젝트, 300개 자막 일괄 편집과 복원 등 12건을 통과했다. 새 설정 검사는 일반 탭에서 비디오 항목을 찾다 실패했다. 올바른 탭으로 바꾸고 npx playwright test phase2.spec.ts -g SDR을 통과했다. 최종적으로 서로 다른 62개 사례에 통과 근거가 있다. 한 번에 62건 전부 통과한 실행과 구분한다. 1280×720부터 3840×2160까지 5개 해상도와 배율 100~200% 다섯 값에서 화면 비율과 하단 경계를 CDP로 모사했다. 실제 앱과 화면은 [갤러리](../verification/index.html#p20)에 있다.

## 실제 영상

모두 test-output/BARA_STUDIO_이름/에 같은 이름의 .barastudio와 Media, Exports/같은이름.mp4, Reports/Render_Report.json, Reports/FFprobe_Result.json을 뒀다.

|이름|해상도|초|프레임|바이트|렌더 ms|
|---|---|---:|---:|---:|---:|
|PRODUCTION_DEMO|1920×1080|180|5400|23613258|377368|
|LONGFORM_20MIN|1920×1080|1200|36000|63508466|920951|
|4K_TEST|3840×2160|30|900|7954866|228913|
|SHORTS_TEST|1080×1920|60|1800|3116747|60550|
|SQUARE_TEST|1080×1080|30|900|1161968|28472|

- 주제는 ‘미래를 바꾸는 5가지 산업 기술’이다. 시작 10초, AI·로봇·미래 이동·에너지·우주 각 30초, 마무리 20초다. 직접 그린 애니메이션과 한국어 대본을 사용했다. 48kHz 스테레오 16비트 WAV 네 파일의 최대 절댓값은 내레이션 14366, 음악 2839, 효과 1976, 환경 260이었다. MP4 모노 디코드 최대 0.674다. 수치는 예시다.
- FFmpeg -xerror 전구간 45,000프레임과 오디오, FFprobe의 시간·스트림을 확인했다. 모두 30fps, 시작 0, libx264, yuv420p, BT.709 tv, AAC 스테레오 48kHz다. 160×90 회색 축소 기준 최대 34 이하의 검정은 데모 시작 0~6, 끝 5394~5399의 페이드 13장만 검출했다. 정지 연출을 포함한다. 전 프레임의 예술적 품질을 판정하지는 않는다.
- 장편에 서로 다른 이미지 100장, 동영상 50개와 측정 마커, 음원 4개, 자막 300개, 제목 20개, 카메라 20개, 전환 50개, 보정 100개, 마스크 34개, 시간 효과 17개를 배치했다. 매초 첫 한 프레임의 모서리 광신호와 1kHz 펄스의 모노 첫 절댓값 0.21 초과 샘플을 ±1600샘플에서 찾았다. 0, 10, 30, 60, 180, 300, 600, 900, 1199초 각각 3샘플, 1,200회 전체 최대 3샘플(0.0625ms)이다. 신호 문턱까지 포함한 차이며 화자 입 모양 평가는 아니다.
- 다섯 파일을 각각 Electron에서 열어 14, 5, 2, 4, 3개 지점의 캔버스와 해당 출력 디코드 프레임을 같은 크기와 전달함수로 비교했다. RGB 절대차 평균 4.49/255, 최대 지점 평균 5.62/255, 상한 12 이내였다. 원본 프로젝트 바이트가 변하지 않았음을 확인했다. 표본과 결과는 verification/phase2의 PNG 및 JSON에 있다.

## 재현

1. 로컬 도구와 FFmpeg를 준비하고 작업용 사본에서 tests/fixtures/narration.ps1의 Windows 한국어 시스템 음성으로 문장을 생성한다. 이 PC에서는 스크립트 정책을 바꾸지 않고 동일한 명령을 PowerShell에서 실행했다. 다음으로 node tests/fixtures/score.mjs, node tests/fixtures/production.mjs, node tests/fixtures/longform.mjs를 실행한다.
2. npx vitest run tests/productionRender.test.ts 후 node tests/fixtures/verifyProduction.mjs를 실행한다. 프로젝트 모델과 실제 앱의 렌더 대기열을 사용한다. 기존 파일이 있으면 보존한다. npx playwright test phase2.spec.ts로 열린 파일을 비교한다.
3. npx vitest run tests/sequenceRender.test.ts로 100장 자동 배치부터 60초 출력까지 확인했다(47,200ms). node tests/fixtures/time.mjs의 Motion.mp4를 사용해 npx vitest run tests/maskingRender.test.ts를 검사했다(12초, 360장, 27,500ms). 검정 가림 내부 90장의 최대값은 0/255였다. 두 추가 샘플은 무음이다.
4. npx vitest run tests/phaseMedia.test.ts로 PNG, JPG, JPEG, WebP, BMP, TIFF, MP4, MOV, MKV, WebM, AVI, WAV, MP3, AAC, FLAC, OGG의 FFmpeg 디코드를 확인했다. 앱은 TIFF를 제외하고 검사에 성공했다. npx playwright test --config tests/soak/playwright.config.ts의 30분 반복과 npx vitest run tests/phasePerf.test.ts의 측정은 [성능 표](PHASE_2_PERFORMANCE.md)에 있다.
