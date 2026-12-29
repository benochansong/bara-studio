# 방송 모션그래픽 엔진

43단계 구현은 기존 제목 클립에 독립적인 벡터 문서를 붙인다. 기본 경로는 오프라인이며 프로젝트나 미디어를 외부로 보내지 않는다. 설치한 모델이나 추가 패키지는 없다.

| 책임 | 코드와 동작 |
|---|---|
| 문서·레이어 | `src/shared/graphics/model.ts`에서 직렬화, 범위, 그룹 관계와 선언형 애니메이션을 검사한다. |
| 제작 | `catalog.ts`와 `special.ts`가 일반 레이어를 만들고 프리셋을 적용한다. |
| 평가 | `animation.ts`에서 정수 프레임과 보간을 계산하고 `tracking.ts`가 원본 좌표를 투영한다. |
| 배치 | `layout.ts`에서 안전 영역과 주변 요소를 표본 검사한다. |
| 연출 | `director.ts`의 규칙 추천을 검토한 뒤 `compiler.ts`로 검증한다. |
| 화면 | `src/renderer/src/graphics`에서 템플릿, 작업 화면, 속성, 타임라인, 검토 탭을 제공한다. |
| 출력 | `render.ts`의 공통 Canvas 명령을 프로그램 모니터와 Main에서 호출한다. |
| 파일 | `studio:graphic`은 신뢰한 창과 Zod 요청만 허용한다. 파일 선택·읽기·쓰기와 인코딩은 Main이 맡는다. |

[문서 형식](GRAPHIC_DATA_MODEL.md) · [편집기](GRAPHIC_COMPOSER.md) · [자동 연출](AI_GRAPHICS_DIRECTOR.md) · [출력](GRAPHIC_RENDERING.md) · [실측](GRAPHICS_TEST_REPORT.md)
