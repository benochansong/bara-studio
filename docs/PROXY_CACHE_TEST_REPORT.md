# BARA STUDIO
## PHASE 6 — PROXY MEDIA & SMART CACHE REPORT

판정은 부분 구현이다. 실험용 미디어는 51번에서 만든 파일과 생성한 합성 입력이다. 사용자 원본이나 실제 외장 디스크를 옮기지 않았다. [성능 표](PROXY_PERFORMANCE_REPORT.md) · [기능 구조](PROXY_MEDIA_SYSTEM.md) · [사용법](USER_GUIDE_KO.md)

1. **기존 상태 · 구현 및 검증 완료** 개별 변환기, 시간 변환, 소스 프레임 LRU, 파형, 썸네일, 분석별 보관 기능을 확인했다.
2. **기존 병목 · 구현 및 검증 완료** UHD 탐색, 반복 디코딩과 원본 고해상도 접근이 비쌌다. 요청마다 전체 자산을 순회하던 조회도 수정했다.
3. **환경 · 구현 및 검증 완료** Windows, 로컬 Node 24.24, Electron, 프로젝트 FFmpeg·FFprobe. AMD 880M과 RTX 5060 Laptop이 있는 51번과 같은 PC다.
4. **신규 기능 · 구현 및 검증 완료** 해시 기반 프록시, 모드 전환, 프레임 시각 검사, 백그라운드 생성, 검증·보호·재연결, 정지 합성 캐시와 한영 UI.
5. **신규 파일** 아래 목록 및 reports와 test-output/Phase52의 시험 자료.
6. **수정 파일** 아래 목록. 기존 프로젝트에 필수 필드 추가 없음.
7. **추가 라이브러리** 없음. 기존 Zod, FFmpeg, Canvas, Node 파일 API를 사용한다.
8. **크기 · 구현 및 검증 완료** 4K에서 네 크기 실측. 자동·비율·고정·사용자 지정 [프로필](PROXY_PROFILES.md).
9. **코덱 · 부분 구현** H.264/AAC 실측. HEVC와 intra는 장치별 추가 검증 필요.
10. **생성 · 구현 및 검증 완료** [파일별 생성 결과](../reports/proxy-generation-report.json) 4개. [절차](PROXY_GENERATION.md).
11. **AMD · 실제 GPU 환경 필요** 가속 선택 및 CPU 재시도 경로. 51번 AMF 시험과 이번 CPU 측정을 구별한다. 9070 XT 미검증.
12. **전환 · 구현 및 검증 완료** [설정](../reports/screenshots/Proxy/Settings.png), [프로그램](../reports/screenshots/Proxy/Timeline.png). 실제 videoWidth 3840→960→3840→960 확인. [판정](PROXY_MEDIA_RESOLVER.md).
13. **시간 · 구현 및 검증 완료** [시각 대응](PROXY_TIME_MAPPING.md). 1800·27000·36000 프레임 모두 최대 0 ms.
14. **VFR · 구현 및 검증 완료** [세로 48프레임과 단일 프레임](../reports/vfr-waveform52.json). 8개 속도 산술 검증과 실파일 검증은 별개다.
15. **이미지 · 부분 구현** [100장 104개 수준](IMAGE_PROXY.md). 투명 PNG, 가로·세로와 4K/8K, 저장 복원. 전체 100장에 카메라 및 모션을 얹은 최종 영상 미검증.
16. **프레임 · 구현 및 검증 완료** 소스와 허용된 정지 합성 키 및 해제 검사. 실시간 전 구간은 제외.
17. **텍스처 · 부분 구현** [기존 WebGL 경로](GPU_TEXTURE_CACHE.md). 통합 GPU 풀 미구현.
18. **메모리 · 부분 구현** [한도와 회수](MEMORY_CACHE.md). OS 압박 자동 대응은 제한적이다.
19. **디스크 · 구현 및 검증 완료** [이동과 예산](DISK_CACHE.md) · [DB 복원](CACHE_DATABASE.md). 전체 서비스 용량 통합은 제외.
20. **파형 · 구현 및 검증 완료** 420044바이트, 독립 인스턴스 재사용.
21. **AI 분석 · 부분 구현** 기존 서비스별 재사용 유지. 12개 제작물의 분석별 적중률 미검증.
22. **모션그래픽 · 부분 구현** 원본 결과물 유지. 시간별 그래픽 전용 디스크 관리 미구현.
23. **렌더 · 부분 구현** [정지 화면](RENDER_CACHE.md). 구간 사전 렌더 미구현.
24. **무효화 · 부분 구현** [미디어와 합성 의존성](CACHE_INVALIDATION.md), [테스트](../reports/cache-invalidation-report.json). 모든 변경을 최소 구간으로 분리하지 않는다.
25. **정리 · 구현 및 검증 완료** [정리 경계](CACHE_CLEANUP.md), [14개 시험](../reports/cache-safety-report.json). 고정, 사용, 누락, 혼합 폴더, junction 검사.
26. **오프라인 · 부분 구현** [동작](OFFLINE_PROXY_EDITING.md), [실제 화면](../reports/screenshots/Proxy/Offline.png). 20분 복합 영상은 완성된 MP4 한 개로 가져와 분할. 원본 별도 오디오와 실제 장치 분리 미검증.
27. **재연결 · 구현 및 검증 완료** [파일 일치 검사](MEDIA_RELINK.md) 및 [분리·복원 결과](../reports/offline-editing-report.json).
28. **최종 출력 · 구현 및 검증 완료** [원본 경로](ORIGINAL_QUALITY_EXPORT.md), [4K 비교 결과](../reports/original-export-validation.json). 같은 편집점으로 렌더한 두 파일의 SHA-256 동일.
29. **쇼츠와 썸네일 · 부분 구현** [15분 순위 영상의 12회 공유](../reports/shorts-cache52.json). 12편 신규 렌더와 커버 12개 및 썸네일 3개 제작 전체 비교는 하지 않았다.
30. **실제 크기** 4종 1583086~12731218바이트. 20분 89705538바이트.
31. **생성 소요** 4종 18.35~22.39초. 20분 87.13초.
32. **원본 재생** 평균 27.30 fps.
33. **프록시 재생** 평균 29.43 fps, 반복 28.70 fps.
34. **탐색** 중앙값 2170→875 ms. 시간 입력 확정부터 화면 표시까지이며 동시 시험 부하가 있었다.
35. **RAM · 추가 실행 환경 필요** 이미지 처리 RSS 표본만 저장. 모드별 비교 불가.
36. **VRAM · 실제 GPU 환경 필요** 모드별 차이 미측정.
37. **디스크** [이미지 104개](../reports/cache-statistics.json) 총 846874바이트.
38. **적중** 재개방 후 이미지 요청 10/10. 쇼츠 공통 원본 12/12. [집계 범위](SMART_CACHE_MANAGER.md).
39. **자동화** 타입·린트·빌드, 통합 146개, test:proxy 2개, test:cache 14개, 이미지 반복, 4K 대조·장편 출력, 실제 Electron 전환과 누락 재개방 통과. 추가 기록은 아래 참조.
40. **수정 사항** 타입 좁히기, 소스 개정 확인, 예산용 사전 probe, 장기 사용 중 정리 보호, 오프라인 안내창 처리. 격리 환경이 junction 생성을 거부해 실제 Windows에서 다시 확인했다.
41. **미완료** 분석·그래픽·텍스처 통합, 강제 종료와 자원 고갈 주입, 구간 렌더, 작업 우선순위 세분화, 실시간 케이블 분리 복구.
42. **사용자 환경 검증** 다른 드라이브 문자·읽기 전용 볼륨·HDR·다중 스트림·제조사별 하드웨어 인코더.
43. **권장** UHD는 H.264 1080 또는 1/4을 우선 시험하고 정밀 검수 시 원본으로 전환한다.
44. **출력** [Direct](../test-output/Phase52/BARA_PROXY_4K_TEST/Exports/Direct.mp4), [ProxyEdit](../test-output/Phase52/BARA_PROXY_4K_TEST/Exports/ProxyEdit.mp4), [Relinked](../test-output/Phase52/BARA_LONGFORM_PROXY_TEST/Exports/Relinked.mp4).
45. **53번 준비** LargeProjectPerformanceContext에 집계 수, 시간, 가시 범위, 점유, 지연, 커버리지, 작업·경고를 정의했다.

## 핵심 질문

|번호|결론과 근거|
|---|---|
|01|예. UHD 실파일 4종 생성|
|02|부분. 비동기 작업과 대기 보류, 생성 중 편집 지연 미계측|
|03|예. 프로그램 디코더 폭 확인|
|04|예. 프록시 연결 후 분할·트림 명령을 적용|
|05|예. 두 컷 시작 90·150, 길이 60·55 일치|
|06|시험 파일에서 유지. 시각과 AAC 길이, 최종 파일 일치|
|07|부분. 로컬 사본 분리 후 화면 탐색 및 오프라인 컷|
|08|예. 해시 대조 후 20분 재출력|
|09|시험 조건에서 개선. 평균 표시 27.30→29.43|
|10|예. 104개 재검증과 오프라인 재개방|
|11|예. 격리 폴더 이동 후 해시 확인|
|12|예. 예산·예약량 설정 및 생성 전후 검사|
|13|시험 범위에서 보존. 원본 해시와 혼합 파일 확인|
|14|부분. 손상 프록시 재생성, 손상 메타데이터 격리|
|15|예. 원본 해석과 최종 출력 대조|
|16|예. 3840×2160 두 출력 해시 동일|
|17|부분. 프록시 공유 확인, AI 분석별 적중 미확인|
|18|탐색 중앙값 약 60% 감소. 개별 측정은 성능 표 참조|

## 신규 파일 36개

- src/main/proxy/generate.ts
- src/main/proxy/library.ts
- src/main/proxy/operations.ts
- src/shared/proxy/model.ts
- src/shared/proxy/recommend.ts
- src/renderer/src/proxy/controller.ts
- src/renderer/src/proxy/Controls.tsx
- src/renderer/src/proxy/state.ts
- src/renderer/src/proxy/style.css
- docs/CACHE_CLEANUP.md
- docs/CACHE_DATABASE.md
- docs/CACHE_INVALIDATION.md
- docs/DISK_CACHE.md
- docs/GPU_TEXTURE_CACHE.md
- docs/IMAGE_PROXY.md
- docs/MEDIA_RELINK.md
- docs/MEMORY_CACHE.md
- docs/OFFLINE_PROXY_EDITING.md
- docs/ORIGINAL_QUALITY_EXPORT.md
- docs/PROXY_CACHE_TEST_REPORT.md
- docs/PROXY_GENERATION.md
- docs/PROXY_MEDIA_RESOLVER.md
- docs/PROXY_MEDIA_SYSTEM.md
- docs/PROXY_PERFORMANCE_REPORT.md
- docs/PROXY_PROFILES.md
- docs/PROXY_TIME_MAPPING.md
- docs/RENDER_CACHE.md
- docs/SMART_CACHE_MANAGER.md
- tests/images52.test.ts
- tests/long52.test.ts
- tests/original52.test.ts
- tests/proxy52.test.ts
- tests/vfr52.test.ts
- tests/e2e/proxy52.spec.ts
- tests/unit/cache52.test.ts
- scripts/cache52.mjs

## 수정 파일 24개

- src/shared/engine.ts
- src/main/engine/queue.ts
- src/main/engine/service.ts
- src/main/media/session.ts
- src/main/render/engine.ts
- src/renderer/src/App.tsx
- src/renderer/src/i18n/en.json
- src/renderer/src/i18n/ko.json
- src/renderer/src/preview/engine.ts
- src/renderer/src/preview/render.ts
- src/renderer/src/timeline/actions.ts
- src/renderer/src/timeline/drag.ts
- src/renderer/src/timeline/editActions.ts
- src/renderer/src/components/dialogs/Dialogs.tsx
- src/renderer/src/components/preview/Monitor.tsx
- src/renderer/src/components/timeline/Timeline.tsx
- src/renderer/src/components/timeline/Tracks.tsx
- docs/DEVELOPMENT_LOG.md
- docs/KNOWN_LIMITATIONS.md
- docs/ROADMAP.md
- docs/SHORTCUTS.md
- docs/USER_GUIDE_KO.md
- README.md
- package.json

## 추가 회귀 검증

58개 파일 3057개 통과, QSV 1개 건너뜀. 격리 개발 창 실행 및 smoke의 편집·저장·실제 쇼츠 2개와 표지 출력 통과. smoke에서 별도 제작용 전체 커버 작업은 실행 대상이 아니다.
