# 49 · Thumbnail Studio

홈의 썸네일 제작 스튜디오 또는 Ctrl+Alt+Shift+T로 연다. 원클릭 제작이 완료된 뒤에도 열 수 있다. 영문 기본 UI와 한국어 UI가 있다. 자세한 조작 순서는 [사용자 가이드](USER_GUIDE_KO.md)와 [검증 기록](THUMBNAIL_TEST_REPORT.md)에 있다.

## 구성

- shared/thumbnail에서 [문서](THUMBNAIL_DATA_MODEL.md), [프로젝트 문맥](THUMBNAIL_FRAME_EXTRACTION.md), [문구](THUMBNAIL_COPYWRITING.md), [구도](THUMBNAIL_COMPOSITION.md), [템플릿](THUMBNAIL_TEMPLATE_LIBRARY.md), [브랜드](THUMBNAIL_BRAND_PROFILE.md), [시안](THUMBNAIL_VARIATIONS.md), 편집 이력을 관리한다.
- renderer/src/thumbnail에서 두 패널과 작업 캔버스, 조작 핸들, [쇼츠 커버](SHORTS_COVER_DESIGNER.md), 미리보기를 제공한다. 창을 닫으면 렌더 캐시와 원본 버퍼를 해제한다.
- main/thumbnail의 서비스가 신뢰한 창에서 받은 studio:thumbnail 명령을 Zod로 검사한다. 파일 선택, 로컬 경로 확인, 프로젝트 승인 자료와 완료 영수증 검사, FFmpeg, 디코딩, 저장과 [내보내기](THUMBNAIL_EXPORT.md)는 Main에서 수행한다.
- render.ts는 CPU 캔버스로 [이미지](THUMBNAIL_IMAGE_EFFECTS.md), [마스크](BACKGROUND_REMOVAL.md), [문자](THUMBNAIL_TYPOGRAPHY.md), 43번 벡터 경로와 그룹을 합성한다. [피사체 분석 범위](THUMBNAIL_SUBJECT_DETECTION.md)와 [품질 검사](THUMBNAIL_READABILITY.md)를 확인한다.
- 38번 이미지 생성은 배경 프롬프트를 전달하고 검토 단계에서 멈춘다. 별도 생성 요청과 자료 재입력이 필요하다. [중립 패키지](BARA_CANVAS_BRIDGE.md)는 56번 연결용이다.

새 AI 모델과 인터넷 없이 실행할 수 있다. 미리보기는 입력 후 85ms 대기하고 크기를 제한한다. 디코딩 이미지는 최근 사용 순서로 최대 32개와 3,400만 픽셀, 원본 버퍼 합계는 180MiB까지 둔다. 마스크와 고해상도 효과는 Main에서 처리하므로 무거운 장면에서 반응이 늦어질 수 있다. GPU, 타일 부분 갱신, 모델 상주와 장시간 메모리 안정성은 보증하지 않는다.
