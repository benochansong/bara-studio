# 39 · 스톡 검색 및 확보 검증

Windows, 2026-12-27. 실서비스 미호출과 시험용 응답을 구별한다. 원격 자료를 한 건도 취득하지 않았다.

1. PARTIAL 보관함·카탈로그·원격 검색 어댑터, 선별 검토·배치 기능 구현. 실계정 검수 대기.
2. PASS 신규 파일은 아래 목록.
3. PASS 수정 파일은 아래 목록. 시작 전 파일 시각과 비교했다.
4. PASS 추가 라이브러리 없음.
5. BLOCKED Pexels 키 없음.
6. BLOCKED Pixabay 키 없음.
7. BLOCKED Unsplash 앱 Access Key 없음.
8. PASS 프로젝트 보관함과 사용자 지정 로컬 카탈로그 색인.
9. PASS 실제 로컬 MP4 검색과 Electron 재생. 온라인 영상은 모의 응답.
10. PASS 실제 로컬 이미지·기존 생성 이미지와 연결. 외부 사진은 모의 응답.
11. PARTIAL 한국어 사전과 기술어 영어 후보 검증. 이번 단계 키워드용 Ollama 실호출은 NOT TESTED.
12. PARTIAL 제목·키워드·화면 비율·길이 등 후보 점수와 시간 계획 검증. 영상 의미 분석 미검증.
13. PASS Electron에서 Motion1.mp4 재생. verification/ai/Stock39.png 참조.
14. PARTIAL 격리 서버 응답으로 중단·이어받기·취소·오류를 시험했다. 원격 실계정 미실행.
15. PASS 파일 형식과 해시, FFprobe·FFmpeg 재디코딩과 잘못된 파일 거절.
16. PASS 실제 영상 원본 2초 지점부터 선택. 추천은 밝기와 움직임 표본이다.
17. PARTIAL ID·주소·확인된 해시. 시각적 유사도는 제외.
18. PASS 사용 목적과 권리 확인, 승인 전 연결 차단. 법률 판단은 사용자 검토.
19. PASS 출처 목록과 실제 V4 6개 표시.
20. PASS 로컬 동영상 3개와 이미지 자료 및 SD1.5 시험 이미지 1개 등 6구간.
21. PASS 기존 Media Library 경로와 세션 재사용.
22. PASS 샷 연결·원본 시간 유지.
23. PASS 배치, Undo·Redo, 디졸브, 6개 자막.
24. PARTIAL test-output/BARA_STOCK_39/Career.barastudio. 15분 27,000프레임, 120개 계획, 27행에 후보. 생성·저장·열기 포함 약 57ms. 실사 현장 검증과 승인 0.
25. PARTIAL Hybrid.barastudio. 20분 36,000프레임, 150개 계획, 120행에 후보, 약 44ms. 계획 비율 60/45/15/15/9/6. 승인 0. 두 계획은 시험용 문장이다.
26. PASS 같은 폴더 Exports/Stock39.mp4. 60초, 1,800프레임, 1080p30, 48kHz 스테레오. 실제 앱 렌더·검사 포함 125.5초. 처음·중간·끝 화면 확인. 로컬 시험 자료이며 상업 배포용 영상이 아니다.
27. PASS 파일 저장·검사·실제 Electron 다시 열기.
28. PARTIAL 로컬 실자료 통과. 외부 3곳은 BLOCKED.
29. PASS 모의 검색 응답으로 인증·한도·캐시·CDN·추적·오류 검증.
30. PASS 전용 단위 54건, 별도 A/B 및 C 두 테스트, 관련 Electron 3건 통과. 전체 결과는 아래 기록.
31. PASS 색인용 메타데이터 1만 개 처리 시 이미지와 영상 각 500행을 포함한 시험 약 77ms. 실제 파일 만 개를 디코딩한 값은 아니다.
32. PASS 잘못된 파일명과 이전 배열 참조, 저장 확인 전 재열기 경쟁, 하드 링크 권한 문제를 교정했다. VFR 검사는 45개 표본과 가변 판정을 유지하고 허용 실행 시간만 30초로 조정했다.
33. PARTIAL 임의 원격 공급자, 비전 임베딩, 앱 종료 후 다운로드 이어받기, 전자동 자료 교체는 지원하지 않는다.
34. BLOCKED 각 서비스 개발 계정의 키 필요. 키를 소스·프로젝트나 채팅에 넣지 않는다.
35. PARTIAL [Pexels](PEXELS_INTEGRATION.md)와 [Pixabay](PIXABAY_INTEGRATION.md)는 승인한 한 항목씩, [Unsplash](UNSPLASH_INTEGRATION.md)는 온라인 참조 전용. 운영 승인과 계정 조건은 별도 확인.
36. PASS npm run dev → Ctrl+Alt+O → 로컬 검색 → 권리 검토 → 샷 연결 → 배치 승인. 타입·린트·빌드와 격리 개발 실행 통과.
37. PASS 실제 프로젝트와 두 장문 계획, 출처·샷 ID 및 승인 기록으로 다음 단계 로컬 검증 가능. 외부 실계정 검증은 별도.

전체 단위 검사 첫 회 2,520 통과, 1 실패(VFR 5초 만료), 1 건너뜀. 해당 테스트 실행 제한 수정 후 관련 두 파일 67건 전부 통과. 전체 재검은 40단계 결과에 기록한다.

## 신규 파일

- `src/main/stock/adapters.ts`
- `src/main/stock/catalog.ts`
- `src/main/stock/download.ts`
- `src/main/stock/network.ts`
- `src/main/stock/service.ts`
- `src/shared/stock/credits.ts`
- `src/shared/stock/model.ts`
- `src/shared/stock/plan.ts`
- `src/shared/stock/policy.ts`
- `src/shared/stock/search.ts`
- `src/renderer/src/stock/Inspect.tsx`
- `src/renderer/src/stock/Panels.tsx`
- `src/renderer/src/stock/state.ts`
- `src/renderer/src/stock/stock.css`
- `src/renderer/src/stock/ui.tsx`
- `src/renderer/src/stock/Workspace.tsx`
- `tests/stockDemo.test.ts`
- `tests/e2e/stock.spec.ts`
- `tests/unit/stock.test.ts`
- `docs/BROLL_AUTOMATION.md`
- `docs/DOWNLOAD_MANAGER.md`
- `docs/HYBRID_MEDIA_PLANNING.md`
- `docs/MEDIA_ATTRIBUTION.md`
- `docs/MEDIA_LICENSE_MANAGEMENT.md`
- `docs/MEDIA_SEARCH_KEYWORDS.md`
- `docs/PEXELS_INTEGRATION.md`
- `docs/PIXABAY_INTEGRATION.md`
- `docs/STOCK_MEDIA_ENGINE.md`
- `docs/STOCK_MEDIA_RANKING.md`
- `docs/STOCK_MEDIA_TEST_REPORT.md`
- `docs/STOCK_SEARCH_WORKSPACE.md`
- `docs/STOCK_TIMELINE_INTEGRATION.md`
- `docs/UNSPLASH_INTEGRATION.md`

## 수정 파일

- `README.md`
- `src/main/index.ts`
- `src/main/ai/service.ts`
- `src/main/media/session.ts`
- `src/shared/ai/ipc.ts`
- `src/shared/ai/project.ts`
- `src/shared/storyboard/requirements.ts`
- `src/renderer/src/ai/state.ts`
- `src/renderer/src/ai/Workspace.tsx`
- `src/renderer/src/features/commands.ts`
- `src/renderer/src/storyboard/bridge.ts`
- `src/renderer/src/storyboard/Workspace.tsx`
- `src/renderer/src/timeline/placement.ts`
- `src/renderer/src/components/media/Library.tsx`
- `tests/unit/engineGuards.test.ts`
- `docs/DEVELOPMENT_LOG.md`
- `docs/ROADMAP.md`
- `docs/SHORTCUTS.md`
- `docs/USER_GUIDE_KO.md`

40단계 회귀에서 VFR을 포함한 전체 단위 시험 2,552건 통과, 하드웨어 조건 1건 생략. 스톡 검색·미리보기·검토·연결·출처·이력 Electron 시험도 재통과했다. 온라인 실서비스는 계속 미검증이다.
