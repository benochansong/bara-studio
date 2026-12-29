# BARA STUDIO
## PHASE 6 — GPU ACCELERATION & PERFORMANCE REPORT

Windows 실측 · 51 · **부분 구현**. 이 문서에서 ✓는 구현 및 검증 완료, △는 부분 구현, ○는 구현 완료 / 실행 검증 필요, H는 실제 GPU 환경 필요, M은 외부 모델 필요, —는 미구현이다. 검증 상태는 기록된 장치와 범위에 한정한다.

### 시간과 품질

|편집본|수정 전 CPU 초|수정 후 초|단축률|처리 배율|표본 SSIM|
|---|---:|---:|---:|---:|---:|
|A_optimized|88.457|64.04|27.60%|1.38|1|
|A_hybrid|88.457|65.031|26.48%|1.36|0.994956|
|B_optimized|346.985|219.21|36.82%|1.58|1|
|B_hybrid|346.985|213.825|38.38%|1.62|0.996233|
|C_amf|961.36|459.224|52.23%|2.09|0.998283|
|D_amf|1016.877|1017.174|-0.03%|1.00|0.997196|
|E 12편 합산|747.151|352.54|52.82%|2.12|최저 0.99866|

- 전후 동일 PC, 같은 편집 데이터와 프레임 범위. A와 B는 수정 전 실행한 CPU 기준본이다. C·D·E는 50번 프로젝트를 재사용했다. D와 C는 장시간 실행 중이어서 마지막 사각 마스크 및 정지 이미지 개선을 적용하기 전에 시작했다. E는 별도 프로세스로 실행했다. 검증까지 포함한 엔진 시간이며 병렬로 수행한 테스트, 장치 초기화, OS와 검사 캐시의 온도가 달랐다. 통계적 보장은 없다.
- 사전 검사까지 포함하는 실행 시간은 A에서 110.1초 → CPU 83.0초, AMF 157.0초였다. B는 370.4초 → CPU 221.9초, AMF 214.0초였다. 최초 AMF 명령은 장치 검사도 수행했다. 중간 구현의 A·B AMF는 각각 116.1초, 396.9초로 **엔진 자체도 더 느렸다**. 90프레임 단독 기본값 중앙값은 [x264 2.401초, AMF 2.556초, NVENC 2.507초](../reports/encoder-comparison.json)였다.
- A·B AMF 출력 크기는 3,760,160 → 5,851,577 및 12,214,932 → 18,121,827바이트였다. D는 121,658,597 → 357,189,705바이트였다. 동일한 품질 입력값이 코덱별 동일한 비트레이트를 보장하지 않는다. [계산식과 절차](PERFORMANCE_BENCHMARK.md) · [전](../reports/performance-before.json) · [후](../reports/performance-after.json) · [모든 실행](../reports/rendering-performance.json)

### 구현 범위 및 검증 기록

1. **렌더링 구조 ✓** RenderPlan, FFprobe 사전 검사, FFmpeg 디코딩, 네이티브 합성, 인코딩, 검증과 게시를 추적했다. [기준](PERFORMANCE_BEFORE.md)
2. **병목 ✓** 마스크의 프레임 전체 반복, PNG 디코더 재기동, 장편의 다량 미디어 검사, 파이프 전송 비용을 확인했다. D에서 준비만 524.5초였다.
3. **실기 환경 ✓** Windows 11 x64 10.0.26300, 31,764 MiB, FFmpeg·FFprobe 9.1 essentials. [장치](../reports/hardware-capabilities.json)
4. **CPU ✓** Ryzen AI 9 365, 물리 10, 논리 20. Ryzen 7 9800X3D는 H.
5. **GPU ✓** Radeon 880M 드라이버 32.0.22042.47005, RTX 5060 Laptop 32.0.16.1091. 어댑터별 실제 메모리 용량 미확정. [세션](../reports/hardware-session.json)
6. **지원 판정 ✓** 빌드 옵션과 실제 짧은 출력, 크기, 프레임 검사를 구별한다. [호환성](../reports/gpu-compatibility.json)
7. **인코더 ✓** x264, x265, VP9, libaom AV1, H.264·HEVC AMF와 NVENC, AV1 NVENC의 짧은 시험을 통과했다. libsvtav1은 해당 빌드에 없다.
8. **디코더 ✓** H.264의 D3D11VA, DXVA2, D3D12VA, CUDA 실기 확인. 타임라인은 지원 조합만 사용한다. [조건](HARDWARE_DECODING.md)
9. **AMD ✓ / H** 880M AMF MP4 통과. AV1은 1080 요청 시 높이 1082가 관찰되어 실패 처리했다. RX 9070 XT 검증은 남았다.
10. **NVIDIA ✓ / ○** NVENC 단편 검증. 장편 내구성 및 장치 고정 미검증.
11. **Intel H** QSV 초기화 실패로 사용할 수 없다.
12. **그래픽 △** ANGLE D3D11의 WebGL 2 셰이더를 실행했다. WebGPU는 OS 기능 플래그만 확인했으며 전용 백엔드는 —.
13. **AI M / —** 기존 외부 런타임을 유지했다. 51번의 새 모델 추론 시험은 없고 DirectML 통합은 미구현이다. [범위](AI_HARDWARE_ACCELERATION.md)
14. **합성 △** WebGL 2 일반 레이어의 [7개 시점](../reports/layers51.json)에서 축소본의 최대 평균 채널 차이가 0.021 미만이다. 내보내기 효과 합성은 CPU를 유지한다.
15. **효과 △** 지원되는 색상 효과 외 일반 효과, 전환 및 보호 마스크는 기준 경로를 유지한다.
16. **LUT ✓** WebGL 2 33³ LUT와 CPU의 평균 절대 채널 차이 0.143/255, 최대 4. [실측](../reports/webgl51.json) HDR 및 10비트 전체 파이프라인 보장은 없다.
17. **카메라 △** 기존 경로 평가를 공유한다. A와 B의 지원 PNG는 2개 디코딩 후 10회 재사용했다. 깊이 재투영의 전용 GPU 처리는 —.
18. **그래픽 ✓ / △** 100레이어 및 300레이어 합계 두 문서, UHD 표면 20개, 디자인 30종을 측정했다. 4K 단순 사각 마스크는 워밍업 후 3회 중앙값 1,021.6 → 257.0ms, 약 3.98배, 픽셀 일치. [시험 F](../reports/graphics-stress.json)
19. **자막 ✓** 기존 시간 인덱스를 사용해 한글 100·500·1,000·5,000개에서 각 1만 번 탐색과 끝 경계를 검사했다.
20. **멀티코어 △** 사전 검사 1~4개, 여유 메모리에 따라 제한, 영상 계열 한 작업. 전체 프로세스 공통 스레드 풀은 없다.
21. **RAM △** 병행 프로세스 관찰 최대 5,460.6 MiB. 기존 4,021.4 MiB와 작업 구성이 달라 절감률을 계산하지 않았다. [표본](../reports/memory-performance.json)
22. **VRAM △** GL 관리 대상 추정과 Windows 시스템 카운터를 분리했다. [실제 한 표본](../reports/system-gpu.json)은 전용 2,569 MiB, 공유 1,537 MiB. 다른 앱도 포함한다.
23. **재생 △** 4K 원본을 넣은 1080p 시퀀스에서 원본 표시 29.99, 자동 29.94fps. 6모드 범위 28.57~29.99fps. 50번 다른 장면의 표시 빈도 27과 직접 비교하지 않았다. [실제 관찰](../reports/preview-performance.json)
24. **응답 △** 자동 상태의 탐색 중앙값 134.6ms, 전체 해상도 2,571.6ms. 앱 시작과 프로젝트·미디어 로드는 합산 측정했다. UI 폴링과 첫 디코딩이 섞여 개선률 미확정이다.
25. **1080p ✓** 60초 1,800장, [기준본](../test-output/Phase51/BARA_PERFORMANCE_1080P/Exports/A_before.mp4), [CPU](../test-output/Phase51/BARA_PERFORMANCE_1080P/Exports/A_optimized.mp4), [AMF](../test-output/Phase51/BARA_PERFORMANCE_1080P/Exports/A_hybrid.mp4).
26. **4K ✓** 60초 1,800장, [기준본](../test-output/Phase51/BARA_PERFORMANCE_4K/Exports/B_before.mp4), [CPU](../test-output/Phase51/BARA_PERFORMANCE_4K/Exports/B_optimized.mp4), [AMF](../test-output/Phase51/BARA_PERFORMANCE_4K/Exports/B_hybrid.mp4).
27. **15분 ✓** [직업 TOP 10](../test-output/Phase51/BARA_PERFORMANCE_CAREER/Exports/C_amf.mp4) 27,000장, 준비 111.0초, 엔진 459.2초, 합산 실행 571.9초.
28. **20분 ✓** [산업 다큐](../test-output/Phase51/BARA_PERFORMANCE_DOCUMENTARY/Exports/D_amf.mp4) 36,000장. 합산 실행 1,628.4초. 엔진은 0.03% 더 오래 걸렸다.
29. **쇼츠 ✓** [폴더](../test-output/Phase51) 안 Career_로 시작하는 12개 폴더에 각각 Exports와 Reports를 두었다. 합계 17,550장, 표본 최저 SSIM 0.99866. 엔진 합산 352.54초, 명령 전체 622.28초.
30. **품질 ✓ / △** [품질 비교](../reports/quality-comparison.json)에서 CPU 최적화 A와 B 표본 SSIM 1, AMF 0.994956 및 0.996233. 모든 비교 출력의 전체 16비트 PCM 해시와 원본 기준이 같다. 표본 밖의 개별 픽셀 동일성은 주장하지 않는다.
31. **오류 복구 ✓ / H** 처리 오류 주입 및 [실제 CPU 출력](../test-output/Phase51/Fallback-whDMHg/Recovery.mp4) 60장. 물리 장치 손실은 미검증.
32. **신규 파일** 아래 목록과 reports의 측정 JSON, [화면](../reports/screenshots/Performance), [산출물](../test-output/Phase51)을 참고한다.
33. **수정 파일** 아래 목록은 작업 시작 시각의 파일 목록과 수정 시간 기준이다.
34. **의존성** 새 라이브러리는 없다. 기존 Canvas, Electron, FFmpeg, Node 표준 기능과 Windows CIM을 사용했다.
35. **보고서** [계측](PERFORMANCE_BENCHMARK.md), [결과](../reports/performance-after.json), [호환성](../reports/gpu-compatibility.json)
36. **출력** 위 A~E 링크와 [출력별 메타데이터](../reports/quality-comparison.json)를 사용한다.
37. **회귀 시험** 타입, 린트, 빌드, 격리 개발 창, 전체 단위 3,043 통과·QSV 1건 건너뜀, 통합 132건, 단축 제작, 실제 장치·색상·재생·오류 복구 및 선택한 Electron 시나리오. 기존 실제 시퀀스의 화면·출력 프레임 비교와 렌더링 중 취소 시험도 통과했다. 전체 E2E 일괄 시험은 수행하지 않았다.
38. **수정한 오류** AMF 크기 불일치 미검출, sRGB PNG 재사용 누락, 하드웨어 상태 타입, 타이밍 관찰 시작 시점, 표시창이 영상 중앙을 덮는 CSS, PowerShell 5.1 통계 구문을 수정했다.
39. **남은 병목** 장편 검사·음성 처리, 콜드 시킹, 원시 프레임 전송, GPU 업로드 및 CPU 전체 효과 처리다.
40. **AMD 실기 H** RX 9070 XT에서 실제 해상도, 장치별 인코더 및 드라이버, 동기, 발열·메모리를 확인한다. [절차](AMD_HARDWARE_ENCODING.md)
41. **설정** [한국어 가이드](USER_GUIDE_KO.md)의 성능 및 하드웨어 절을 참고한다. 기존 프로젝트 스키마는 유지하고 미지정 설정은 CPU 및 가속 끔으로 읽는다.
42. **후속 준비 ✓** ProxyOptimizationContext와 원본 revision 단위의 탐색 지연·표시 및 비디오 콜백 빈도 집계 인터페이스를 준비했다. [후속 계획](PHASE_6_PERFORMANCE_PLAN.md)

### 인수 기준

|Gate|상태|근거|
|---|---|---|
|1 장치|PASS|두 GPU와 검사별 성공·실패 확인|
|2 CPU|PARTIAL|실제 소프트웨어 MP4와 CPU 설정 검증. 물리 GPU 없는 PC는 미검증|
|3 GPU|PASS|지원 장치에서 실제 AMF, CUDA 및 WebGL 2 실행|
|4 재생|PARTIAL|6개 모드, 재생 및 탐색 확인. 첫 탐색 지연이 큼|
|5 품질|PARTIAL|영상 표본, 전체 PCM 및 프레임 확인. 모든 프레임의 육안 판독은 미실시|
|6 안정성|PARTIAL|오류 주입과 재시작 복원. 장치 제거 시험 제외|
|7 장편|PASS|실제 15분 및 20분 완주, 오디오·수량 비교|
|8 증거|PARTIAL|전후 및 단계별 비용 기록. 모든 측정의 단독 환경 반복은 미실시|

### 핵심 질문

|번호|질문|결과 및 근거|
|---|---|---|
|01|실제 GPU 인식|예. 5번 세션의 두 어댑터|
|02|9070 XT AMF 경로|있음. AMD 공통 FFmpeg 경로|
|03|AMD 실기|880M에서 검증. 9070 XT 미검증|
|04|GPU MP4|예. 25~29번 실제 파일|
|05|CPU 출력|예. A·B와 복구본|
|06|하드웨어 디코딩|예. A·B 하드웨어 경로 각 120장|
|07|GPU 효과 적용|예. 16번 WebGL 2 출력 비교|
|08|1080p 재생 개선|동일 입력 수정 전 자료 부족으로 유보|
|09|4K 소스 표시 조절|예. 여섯 모드의 캔버스 크기 검증|
|10|4K 출력|예. 3,840×2,160 1,800장|
|11|CPU·GPU 주요 내용|표본 비교 및 전체 오디오 일치. 30번 참고|
|12|장시간 동기|기준본과 같은 PCM, 30fps 수량과 길이 유지. [기존 오프셋 검사](../reports/audio-sync.json)|
|13|CPU 복구|예. 오류 주입 후 실제 60장|
|14|RAM 및 VRAM|부분. 앱 예산과 시스템 계측. 전체 GPU의 강제 할당 제어는 없음|
|15|렌더링 시간|상단 표 및 25~29번. 열화도 포함|
|16|후속 병목|반복 파일 검사, 시킹, CPU 합성 및 전송|

## 신규 파일 42개

- src/main/performance/monitor.ts
- src/main/performance/stills.ts
- src/main/performance/windows.ts
- src/shared/color/rectangle.ts
- src/shared/performance/policy.ts
- src/shared/performance/profile.ts
- src/renderer/src/performance/hardware.css
- src/renderer/src/performance/HardwareSettings.tsx
- src/renderer/src/performance/layers.ts
- src/renderer/src/performance/Monitor.tsx
- src/renderer/src/performance/Selection.tsx
- src/renderer/src/performance/telemetry.ts
- docs/ADAPTIVE_PREVIEW.md
- docs/AI_HARDWARE_ACCELERATION.md
- docs/AMD_HARDWARE_ENCODING.md
- docs/CPU_MULTITHREADING.md
- docs/GPU_ACCELERATION.md
- docs/GPU_COMPOSITING.md
- docs/GPU_EFFECTS.md
- docs/GPU_FALLBACK.md
- docs/GPU_MEMORY_MANAGEMENT.md
- docs/HARDWARE_DECODING.md
- docs/HARDWARE_DETECTION.md
- docs/INTEL_HARDWARE_ENCODING.md
- docs/NVIDIA_HARDWARE_ENCODING.md
- docs/PERFORMANCE_BEFORE.md
- docs/PERFORMANCE_BENCHMARK.md
- docs/PERFORMANCE_OPTIMIZATION_REPORT.md
- docs/PHASE_6_PERFORMANCE_PLAN.md
- docs/RENDER_PIPELINE_OPTIMIZATION.md
- tests/benchmark51.test.ts
- tests/fallback51.test.ts
- tests/metrics51.test.ts
- tests/stress51.test.ts
- tests/e2e/layers51.spec.ts
- tests/e2e/performance51.spec.ts
- tests/unit/performance51.test.ts
- scripts/benchmark-windows.ps1
- scripts/benchmark51.mjs
- scripts/performance51.mjs
- scripts/quality51.mjs
- scripts/report51.mjs

## 수정 파일 28개

- src/shared/engine.ts
- src/main/engine/binary.ts
- src/main/engine/codec.ts
- src/main/engine/process.ts
- src/main/engine/service.ts
- src/main/render/engine.ts
- src/main/render/motion.ts
- src/shared/color/pipeline.ts
- src/renderer/src/color/runtime.ts
- src/renderer/src/i18n/en.json
- src/renderer/src/i18n/ko.json
- src/renderer/src/preview/engine.ts
- src/renderer/src/preview/render.ts
- src/renderer/src/stores/preferences.ts
- src/renderer/src/components/dialogs/Dialogs.tsx
- src/renderer/src/components/engine/Export.tsx
- src/renderer/src/components/engine/state.ts
- src/renderer/src/components/preview/Monitor.tsx
- docs/DEVELOPMENT_LOG.md
- docs/KNOWN_LIMITATIONS.md
- docs/PERFORMANCE_BASELINE.md
- docs/ROADMAP.md
- docs/USER_GUIDE_KO.md
- tests/examplePipeline.ts
- tests/e2e/color.spec.ts
- tests/e2e/evidence.ts
- README.md
- package.json
