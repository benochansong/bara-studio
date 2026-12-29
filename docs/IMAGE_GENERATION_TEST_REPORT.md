# 38 · AI 이미지 생성 검증 보고서

2026-12-27 · Windows · 프로젝트 파일 v1 · 실제 모델 결과와 격리 모의 테스트를 구분했다. PASS는 기재한 범위에만 적용한다.

1. **PARTIAL** · 엔진은 문안, 계획, 동의, 실생성, 편집, 검토, 미디어 등록, 스토리보드와 타임라인, 렌더로 이어진다. 추가 모델·외부 서비스까지 모두 실증하지 않았다.
2. **PASS** · 신규 파일은 아래 신규 목록과 같다.
3. **PASS** · 수정 파일은 아래 수정 목록과 같다. 변경 전 작업 트리의 파일 시각과 대조했다. 원격 저장소로 전송하지 않았다.
4. **PASS** · 이 단계의 새 npm 의존성은 없다. 기존 Electron, Zod, 캔버스, FFmpeg, Playwright와 Vitest를 사용했다. 별도 승인한 공식 포터블과 체크포인트 1개만 외부 런타임에 배치했다.
5. **PASS** · 로컬 ComfyUI 0.50.0, 127.0.0.1 포트 8188, 노드 723개를 조회했다. 서버는 오프라인·루프백으로 실행 중이며 사용자 지정 노드는 비활성화했다.
6. **PASS** · SD 1.5의 v1-5-pruned-emaonly.safetensors를 검증했다. [받은 파일과 해시](COMFYUI_INSTALLATION_KO.md).
7. **PARTIAL** · 텍스트 생성, 이미지 변형, 마스크와 확장은 실증했다. 허용 목록 기반 사용자 그래프와 LoRA, ControlNet, 타 모델은 검사 코드와 제한이 있으며 전용 실물 검증은 없다.
8. **PASS** · CUDA, NVIDIA GeForce RTX 5060 Laptop GPU, PyTorch 2.14.1+cu130, 총 VRAM 8,546,484,224바이트.
9. **NOT TESTED** · AMD 880M은 추론에 쓰지 않았다. RX 9070 XT, ROCm, DirectML 사용 가능 여부는 확인하지 않았다.
10. **PASS** · 실제 ComfyUI 저장 파일 11장. 제작 예제 8장과 격리 Electron 3장이다. 이 중 한 UI 실행은 저장 뒤 승인 버튼에서 실패했고 수정 후 재검증했다. FFmpeg 확대 1장과 모의 자료는 제외했다.
11. **PASS** · [제작 예제](../test-output/BARA_IMAGE_38/)의 Generated/Images 및 .tools/ui38a-results, ui38b-results, ui38c-results의 개별 테스트 프로필에 저장했다.
12. **PASS** · 11장 평균 약 7.93초. 제작 예제 35,031 / 5,675 / 5,491 / 6,293 / 4,945 / 4,377 / 9,177 / 4,393ms, Electron 4,458 / 3,635 / 3,727ms다. 첫 로딩, 어댑터 및 이미지 처리 시간을 포함한다. 파일 기록과 UI 조작 시간은 제외한다.
13. **PARTIAL** · 관측한 최대 서버 VRAM 사용량 3,575,783,088바이트. 주기별 표본으로 순간 피크와 프로세스별 RAM 최대치는 알 수 없다.
14. **PARTIAL** · 실제 중년 남성 후보를 대표 참조로 지정하고 두 번째 장면 변형에 사용했다. 프로젝트를 복원해 참조와 후보 두 개를 확인했다. 안경과 검은 머리가 비슷하나 신원 일치 검사는 없다.
15. **PARTIAL** · 인물 두 장의 붓 터치와 색은 비슷했으나 퇴근 버스 지시에도 창틀 구도가 유지됐다. 서재 첫 결과는 밤보다 낮에 가까웠다. 대체 문안은 더 어두웠지만 책 형태가 불명확했다.
16. **PASS** · 원본 서재와 인물을 입력으로 삼아 변형 이미지를 각각 새 파일로 저장했다.
17. **PARTIAL** · 사각형 마스크로 실제 부분 수정 후 보호한 좌상단 15×15 픽셀의 동일성을 확인했다. 책 일부가 공중에 뜬 듯 보였다.
18. **PASS** · 768×432에서 896×504로 실확장했다. 다른 장면의 경계와 조명은 별도 확인한다.
19. **PARTIAL** · Lanczos 1280×720을 4,271ms에 처리했다. 전용 AI 확대 모델과 대형 타일 처리 실증은 없다.
20. **PASS** · 150건의 격리 HTTP 테스트. 서로 다른 ID와 문안, 인물 3개와 장소 10개의 식별자를 사용했다. 37건 후 직렬화·재개, 실패 3건만 재시도하여 150개 저장 결과를 확인했다. 300건은 결과 메타데이터 확장 검사다.
21. **PARTIAL** · 취소 신호와 다른 작업 보호, 저장 기록 복원, 중복 제출 방지, 서버 ID 재조회와 확정 실패의 새 ID를 확인했다. 실제 정전이나 유료 요청 중단은 재현하지 않았다.
22. **PARTIAL** · 로컬 전용, 자격·승인, 단가 및 일괄 예산, 텍스트 전용 어댑터를 검사했다. 외부 이미지 요청과 유료 호출은 0건이다. 실제 청구액 대조는 하지 않았다.
23. **PARTIAL** · 손상, 균일 화면, 해시, 명도 유사도와 저해상도 검사. 부분 편집과 일반 확대에서 유사 경고가 발생했다. 사람, 문자, 기술 정확성은 육안 검토 대상이다.
24. **PASS** · 실제 이미지와 썸네일, 미디어 ID, 태그, 출처를 등록했다. 일반 크기 조정에 원래 출처·이용 조건을 유지한다.
25. **PASS** · 검토 후보를 자동 승인하지 않으며 승인 후 샷을 연결한다. 이전 선택·잠금·개정 충돌을 검사한다.
26. **PASS** · 연결 후 적용 계획을 확인하고 이미지 클립과 줌 모션을 배치했다. 실제 Electron에서 실행 취소와 다시 실행, 파일 유지를 확인했다.
27. **PASS** · [Studio38.mp4](../test-output/BARA_IMAGE_38/Exports/Studio38.mp4) · 기존 렌더 엔진으로 실생성 서재 이미지를 1280×720 H.264, 4초, 120프레임 출력하고 재분석했다.
28. **PASS** · 격리 Electron에서 저장·종료·재실행·한국어 화면 복원과 영어 모션 미리보기를 확인했다.
29. **PARTIAL** · A의 원문과 대안, 편집 3종, B 자기계발 인물과 참조 변형, C 산업시설 설명 이미지를 실증했다. B 7장면과 C 10장면 전체 및 장편 영상은 생성하지 않았다. 산업 이미지는 특정 사업장이나 안전 절차의 근거가 아니다.
30. **PASS** · /api 상태·모델·작업·이력·이미지 응답 모의 서버와 PNG를 사용했다. 실제 GPU 부하 테스트와 구분한다.

31. **PASS** · npm run typecheck, npm run lint, npm test -- --maxWorkers=2 (44파일 2,467 통과, 0 실패, 1 건너뜀, 이미지 전용 64 포함), npm run build, 격리 사본의 npm run dev, Playwright 이미지·스토리보드·문안 E2E 3/3 통과. 실모델 시연은 BARA_COMFY_TEST=1로 별도 선택 실행했다. 전체 E2E 모음을 실행한 수치는 아니다.
32. **PASS** · 렌더 시연의 프로젝트 개정 불일치, 샷 범위 객체 비교, 재시도 시 종료된 ID 재조회, 갤러리의 과도한 축소 및 승인 버튼 가림을 수정해 재검증했다.
33. **PARTIAL** · 전용 인물·스타일 참조, 자동 얼굴 일치 분석, 조건 전처리기, 타일 AI 확대, 자동 배경 흐림과 깊이별 신규 시차 합성, 다중 외부 서버, 전원 차단 복구 실증이 남았다. 제약에 맞지 않는 작업은 별도 확인이 필요하다.
34. **BLOCKED** · SDXL, FLUX 구성품, ControlNet, LoRA, AI 확대용 모델이 없어 실물 시험을 하지 않았다. 이 PC에 추가 설치는 하지 않았다.
35. **PASS** · [한국어 안내](USER_GUIDE_KO.md). 저장 → Ctrl+Alt+I → 연결 · 새로 고침 → SD와 체크포인트 선택 → 문안 입력 → 생성 계획 검토 → 확인 후 시작 → 갤러리 → 승인 후 연결 → 타임라인 계획 검토.
36. **PASS** · 39에서 가져온 영상·이미지, 생성·편집 이미지, 스톡 영상·이미지, 모션 그래픽, 3D 시뮬레이션, 문서 참조와 누락을 구분할 수 있게 출처 추적을 준비했다.

## 신규 파일

- `src/main/imageGen/cloud.ts`
- `src/main/imageGen/comfy.ts`
- `src/main/imageGen/pixels.ts`
- `src/main/imageGen/providers.ts`
- `src/main/imageGen/service.ts`
- `src/main/imageGen/storage.ts`
- `src/shared/imageGen/capabilities.ts`
- `src/shared/imageGen/model.ts`
- `src/shared/imageGen/motion.ts`
- `src/shared/imageGen/origin.ts`
- `src/shared/imageGen/plan.ts`
- `src/shared/imageGen/workflow.ts`
- `src/renderer/src/imageGen/Controls.tsx`
- `src/renderer/src/imageGen/Gallery.tsx`
- `src/renderer/src/imageGen/Mask.tsx`
- `src/renderer/src/imageGen/Motion.tsx`
- `src/renderer/src/imageGen/Queue.tsx`
- `src/renderer/src/imageGen/state.ts`
- `src/renderer/src/imageGen/studio.css`
- `src/renderer/src/imageGen/ui.tsx`
- `src/renderer/src/imageGen/Workspace.tsx`
- `tests/imageDemo.test.ts`
- `tests/e2e/imageGeneration.spec.ts`
- `tests/fixtures/imageGen.ts`
- `tests/unit/imageGeneration.test.ts`
- `docs/AMD_GPU_COMPATIBILITY.md`
- `docs/BATCH_IMAGE_GENERATION.md`
- `docs/CHARACTER_REFERENCE.md`
- `docs/CLOUD_IMAGE_PROVIDERS.md`
- `docs/COMFYUI_INSTALLATION_KO.md`
- `docs/COMFYUI_INTEGRATION.md`
- `docs/COMFYUI_WORKFLOWS.md`
- `docs/IMAGE_GENERATION_ENGINE.md`
- `docs/IMAGE_GENERATION_TEST_REPORT.md`
- `docs/IMAGE_INPAINTING.md`
- `docs/IMAGE_OUTPAINTING.md`
- `docs/IMAGE_QUALITY_REVIEW.md`
- `docs/IMAGE_STORAGE.md`
- `docs/IMAGE_TIMELINE_INTEGRATION.md`
- `docs/IMAGE_UPSCALING.md`
- `docs/LOCAL_IMAGE_MODELS.md`
- `scripts/start-comfy-local.cmd`

## 수정 파일

- `README.md`
- `src/main/index.ts`
- `src/shared/project.ts`
- `src/main/ai/service.ts`
- `src/main/media/session.ts`
- `src/main/services/files.ts`
- `src/shared/ai/ipc.ts`
- `src/shared/ai/project.ts`
- `src/shared/storyboard/requirements.ts`
- `src/main/ai/cloud/ledger.ts`
- `src/renderer/src/ai/state.ts`
- `src/renderer/src/ai/Workspace.tsx`
- `src/renderer/src/features/commands.ts`
- `src/renderer/src/storyboard/bridge.ts`
- `src/renderer/src/storyboard/Workspace.tsx`
- `src/renderer/src/timeline/placement.ts`
- `src/renderer/src/visualPrompt/Production.tsx`
- `src/renderer/src/components/media/Properties.tsx`
- `docs/DEVELOPMENT_LOG.md`
- `docs/ROADMAP.md`
- `docs/SHORTCUTS.md`
- `docs/USER_GUIDE_KO.md`
- `docs/VISUAL_PROMPT_TEST_REPORT.md`
