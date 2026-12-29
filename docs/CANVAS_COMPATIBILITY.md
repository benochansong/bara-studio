# 호환성 범위

2026-12-28에 확인한 로컬 배포본과 형식 기준이다. 메뉴에서 표시하는 지원 형식은 STUDIO의 읽기 범위다.

| 입력 또는 경로 | 동작과 한계 |
| --- | --- |
| PNG, JPEG, WebP, BMP | 실제 크기 검사와 디코딩 후 PNG로 보존. 정적 이미지 기준 |
| SVG | 512 KiB 이내의 제한된 도형과 경로를 래스터화한다. 스크립트·스타일·외부 참조·이벤트·임의 XML 선언 등은 거부한다 |
| TIFF, PSD, HDR, CMYK | 이 경로에서 지원하지 않는다. 먼저 sRGB PNG로 내보낸다 |
| CANVAS v1 에셋 ZIP | manifest의 assets 항목 id, name, path와 실제 PNG를 읽는다. 별개 이미지 최대 32개. CANVAS의 전체 문서 모델은 복원하지 않는다 |
| .bcanvas | 실제 프로젝트 1.0.0, RGB 8bit, 기본 혼합, 항등 변환, 최상위 이미지와 래스터 PNG 중심. 투명 빈 배경은 생략한다. 필수 기능, 레이어 구조 또는 체크섬이 맞지 않으면 열지 않는다 |
| STUDIO 교환 제안 | manifest.json, 제한 ZIP32 .zip·.baraasset. 레이어 PNG, 마스크, 명시적 합성본, 아트보드. CANVAS의 해당 규격 수입 기능은 확인되지 않았다 |
| Windows 파일 열기 | 로컬 release/windows-x64 패키지 1.0.0-rc.1이 실행 인자로 받은 시험 PNG를 실제 표시했다 |
| 직접 통신 | 양쪽에 공개된 호환 세션, 명명된 파이프 또는 저장 완료 응답 경로가 확인되지 않았다 |

로컬 CANVAS의 docs/PROJECT_FORMAT.md, docs/BARA_ASSET_EXPORT.md, desktop/main.mjs, desktop/files.mjs와 배포 파일을 읽어 확인했다. BARA-CANVAS-081-Layers.bcanvas의 작성 앱 버전 9.6.0-alpha, 프로젝트 포맷 버전과 등록한 앱의 패키지 버전은 서로 다른 값이다.

색상은 8비트 sRGB PNG 교환을 기준으로 한다. 알파 마스크와 투명·반투명 PNG를 시험했다. JPEG·ICC·다른 색상 공간의 경우 변환 경고가 표시될 수 있다. 색 관리 모니터의 ICC 일치, HDR이나 Rec.709 정밀 변환, 프리멀티플라이드 알파의 무손실 보존을 보장하지 않는다.
