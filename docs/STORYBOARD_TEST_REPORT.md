# 36 · 스토리보드 검증 결과

2026-12-27 Windows x64. PASS는 해당 시험 범위 통과, PARTIAL은 제약이 있는 구현, FAIL은 실패, BLOCKED는 실행 불가, NOT TESTED는 이번에 확인하지 않은 항목이다.

1. **분석 PASS / PARTIAL** — 34단계 실제 한국어 대본 전체에 규칙을 적용했다. Ollama qwen3:4b로 B 도입 세 문장의 제목, 영문 검색어, 화면과 경계 제안을 별도로 검증했다. 전체를 모델로 처리하지 않았다. 인물·지명·감정은 제한된 패턴이다.
2. **생성 파일 PASS** — 아래 신규 파일 목록과 test-output/Storyboard36의 A·B·C 프로젝트와 JSON, B-ollama.json을 참조한다.
3. **수정 파일 PASS** — 아래 목록은 35단계가 끝난 뒤 작업 트리 시각과 대조한 결과다.
4. **라이브러리 PASS** — 추가 설치 없이 기존 Zod, Zustand, fflate, Electron과 공통 AI·렌더 엔진을 사용했다.
5. **한국어 PASS** — 27단계 문장·발음 매핑을 재사용했다. 1억 2,500만 원, 2027년 12월, RX 9070 XT 등 10개 보존 사례를 검사했다.
6. **분할 PASS** — 10가지 방식, 10개 연출 프리셋과 원문 누락 검사를 수행했다. A의 초기 156장면은 평균 7.6초, 상한 10초로 조정해 127장면이 됐다.
7. **시간 PASS** — 8개 정수·유리수 FPS에서 20분의 공통 경계와 정수 합을 확인했다.
8. **나레이션 PASS / PARTIAL** — A·B의 자연 길이 추정은 880.179초와 1,192.421초다. 목표에 맞춘 화면 계획이다. C는 실제 48kHz 한국어 TTS 551.8610625초다. 마지막 화면 약 10.139초를 더 두며 음성 자체는 유지했다. Whisper는 시각 fixture를 썼다.
9. **보드 PASS** — 총 357장면, 376샷이다. 아래 수는 샷 수가 아닌 주 화면 기준 장면 수다.

|데모|장면|샷|프레임|실제 필수|AI 이미지|스톡|그래프|3D|비고|
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
|A|127|131|27,000|1|0|82|2|2|자격 출처 후보 5문장|
|B|134|146|36,000|0|0|102|0|13|양자컴퓨팅 발표 자료 후보 1문장|
|C|96|99|16,860|0|95|0|0|0|유화와 비교표|

10. **현장 자료 PASS** — 1장면에 원본 확인을 요구한다. 실제 기록은 아직 없다.
11. **이미지 계획 PASS** — 95장면에 AI 이미지를 추천했다. 실제 생성은 하지 않았다.
12. **스톡 계획 PASS** — 184장면이다. 키워드와 기간·화면비·권리 요구를 만들었으며 검색 및 다운로드는 하지 않았다.
13. **그래프 PARTIAL** — 2장면이 후보이며 승인된 통계 표가 없어 Missing Data다. 35단계 자료 이름만 연결해 통계 근거로 확정하지 않았다.
14. **3D 계획 PASS** — 15장면에 시각 재현을 제안했다. 물리 계산을 수행하지 않았다.
15. **카메라 PARTIAL** — 주 화면의 고정 이외 움직임은 A 22, B 126, C 95장면이다. 실행 가능한 일부 정지 이미지 프리셋과 교차 디졸브를 연결했다. 모든 촬영 지시가 자동 구현되는 것은 아니다.
16. **일관성 PASS / PARTIAL** — C의 주인공, 옷, 장소 및 유화 설정을 저장했다. 중복 분석은 메타데이터 기반이다.
17. **준비율 PASS** — 세 기획본 모두 실제 화면 연결은 0%다. 각각 900, 1200, 562초가 미확보다. 음성은 화면 준비율에 포함하지 않았다.
18. **부분 재분석 PASS / PARTIAL** — 수정한 문장 재분석, 수동 제목, 장면과 승인 보호를 확인했다. 문장 구조가 바뀌면 전체 재계획을 요청한다. 후속 구간은 자동으로 밀지 않는다.
19. **타임라인 PASS / PARTIAL** — 마커와 승인 자료 배치, 새 시퀀스, 잠금, 사용자 수정 보호와 반복 적용 차단을 검증했다. 기존 A1과 자막은 이어받으며 나머지 제작 지시 전체를 클립으로 만들지는 않는다.
20. **샘플 PASS** — B 도입부 시험본 test-output/BARA_STORY_36/Exports/Technology36.mp4. 기존 로컬 Motion1.mp4와 실제 제목 클립으로 렌더링했다. FFprobe 1280×720, 30fps, 4초, 120프레임. 2초 화면에서 한글 제목을 확인했다. 20분 완성본은 아니다.
21. **15분 PASS** — 직업 비교 기획본 A. 도입과 소개를 오프닝으로 묶은 8개 챕터이며 확인되지 않은 수치는 검토 대상으로 유지했다.
22. **20분 PASS** — 기술 기획본 B. 핵심 5개 분야, 마커 134개, 정수 프레임 합 36,000. 실제 20분 음성 동기화는 NOT TESTED다.
23. **9분 22초 PASS** — 자기계발 기획본 C. 음성 파일은 기존 Script34-production/Speech를 참조한다.
24. **내보내기 PASS** — JSON 복원과 7가지 변환을 단위 시험했다. Electron에서 JSON·CSV·XLSX·DOCX·PDF 파일이 실제 생성됐다. PDF 썸네일 포함은 NOT TESTED다.
25. **저장 PASS** — A·B·C encode/decode, 새 프로젝트 생성과 실행 취소·다시 실행, 저장 후 Electron 재실행에서 제목 및 한국어 화면을 확인했다.
26. **성능 PASS** — 자막 1,000개·단어 시각 10,000개·미디어 참조 500개를 포함한 fixture에서 분석, 생성, 요구 집계, 검사 및 보드 직렬화를 한 번 측정했다. 20분 200장면·500샷은 34.78ms / 903,570바이트, 60분 1,000장면·3,000샷은 98.74ms / 2,821,437바이트다. 모델·화면·실제 파일 디코딩은 제외했다.
27. **검증 PASS** — 타입, 린트, 제품 빌드, 격리 개발 앱 실행 통과. npm test 42파일 2,335 통과, 0 실패, 1 건너뜀. 보드 단독 최종 65개, 별도 제작 시험 3개, Playwright 대본·조사·보드 4개 통과. 중복 집계하지 않는다.
28. **수정 PASS** — 속도 프리셋의 키 검증, 단축키 타입, 새 시퀀스의 클립 ID와 변경 감지, 적용 전 stale 검사 문제를 수정했다.
29. **미완성 PARTIAL** — 전체 시각 내용 인식, 장면 사이 의미 추론과 정교한 단어 재정렬, 모든 렌더 효과, 복잡한 속도·믹스 간이 재생은 제한된다.
30. **환경** — 외부 유료 호출·업로드 없음. QSV 장치 검사는 건너뛰었다. 전체 E2E 전수 실행과 외부 앱별 문서 호환성은 NOT TESTED다.
31. **사용법** — [한국어 설명서](USER_GUIDE_KO.md)에서 대본을 불러온 뒤 구성안 적용과 타임라인 적용을 구분한다.
32. **37단계 준비 PASS** — 장면·샷 ID, 프로필, 스타일, 카메라, 참조, 배제 요소 및 장면별 제작 지시를 공유 모듈로 전달한다.

## 신규 파일

- `src/main/storyboard/files.ts`
- `src/shared/storyboard/ai.ts`
- `src/shared/storyboard/catalog.ts`
- `src/shared/storyboard/director.ts`
- `src/shared/storyboard/edit.ts`
- `src/shared/storyboard/files.ts`
- `src/shared/storyboard/generate.ts`
- `src/shared/storyboard/model.ts`
- `src/shared/storyboard/requirements.ts`
- `src/shared/storyboard/source.ts`
- `src/shared/storyboard/validate.ts`
- `src/renderer/src/storyboard/bridge.ts`
- `src/renderer/src/storyboard/Cards.tsx`
- `src/renderer/src/storyboard/Inspector.tsx`
- `src/renderer/src/storyboard/labels.tsx`
- `src/renderer/src/storyboard/Preview.tsx`
- `src/renderer/src/storyboard/Sidebar.tsx`
- `src/renderer/src/storyboard/state.ts`
- `src/renderer/src/storyboard/story.css`
- `src/renderer/src/storyboard/Workspace.tsx`
- `tests/storyboardDemo.test.ts`
- `tests/e2e/storyboard.spec.ts`
- `tests/unit/storyboard.test.ts`
- `docs/CAMERA_DIRECTION.md`
- `docs/MEDIA_REQUIREMENTS.md`
- `docs/REAL_FOOTAGE_REQUIREMENTS.md`
- `docs/SCENE_ANALYSIS_ENGINE.md`
- `docs/SCENE_SEGMENTATION.md`
- `docs/SCENE_TIMING.md`
- `docs/STORYBOARD_DATA_MODEL.md`
- `docs/STORYBOARD_EXPORT.md`
- `docs/STORYBOARD_TEST_REPORT.md`
- `docs/STORYBOARD_TIMELINE_BRIDGE.md`
- `docs/STORYBOARD_WORKSPACE.md`
- `docs/VISUAL_CONTINUITY.md`
- `docs/VISUAL_PLANNING.md`

## 수정 파일

- `README.md`
- `src/main/index.ts`
- `src/main/ai/scriptDocuments.ts`
- `src/main/ai/service.ts`
- `src/main/render/plan.ts`
- `src/shared/ai/ipc.ts`
- `src/shared/ai/output.ts`
- `src/shared/ai/project.ts`
- `src/shared/ai/tasks.ts`
- `src/renderer/src/ai/state.ts`
- `src/renderer/src/ai/Workspace.tsx`
- `src/renderer/src/features/commands.ts`
- `src/renderer/src/script/Writer.tsx`
- `src/renderer/src/components/engine/Common.tsx`
- `src/renderer/src/components/media/Library.tsx`
- `docs/DEVELOPMENT_LOG.md`
- `docs/ROADMAP.md`
- `docs/SHORTCUTS.md`
- `docs/USER_GUIDE_KO.md`
