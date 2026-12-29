# 전체 시스템 QA · 50

[기능표](FEATURE_IMPLEMENTATION_MATRIX.md) · [실행별 보고](../reports/test-results.json) · [코드 검사](../reports/ui-audit.json) · [10개 판정](../reports/integration-results.json)

## 접근 방식과 안전성

- src의 TypeScript와 JSX를 검색했다. 810개 파일에서 3,611개 제어 지점을 분류했다. 직접 연결 3,537, 조건부 12, 부모 처리 확인 57, 속성 전달 5개다. 동적 목록은 원본 표현식 하나로 센다. 비어 있는 함수 72곳에는 오류 무시와 선택 콜백이 있다. sample 등의 표시와 비활성 버튼을 모두 가짜 기능으로 세지 않았다. 진단하지 못한 동작은 미확인으로 남긴다.
- Main은 신뢰한 송신자와 엄격한 IPC 요청 스키마를 확인한다. Preload에 진단 명령만 노출한다. 임의 경로, FFmpeg 옵션, URL을 받지 않는다. 임시 시험은 앱이 생성한 파일만 사용한다. 환경 보고서는 개별 공급자 키·사용자 지정 모델 이름·미디어 경로를 제외한다. 권한 없는 외부 미디어는 재선택한다. 전체 침투 시험이나 외부 서비스 시험은 하지 않았다.
- 단위 시험은 56개 파일에서 3,028건 성공, QSV 한 건 생략이다. 통합 선별 시험 117건과 복구 5건, 신규 오프라인 제작, 진단, 작업실 순회, DPI 가상 시험을 분리 실행했다. 같은 시험을 총합에 중복 산입하지 않는다. 선택적 로컬 원고 입력이 없는 시나리오와 전체 공급자 E2E는 이번 판정에서 제외했다.
- 핵심 UI 회귀는 편집·한글 저장·미디어·문서 왕복·타임라인·편집 이력·렌더·순위 복구다. 동시 부하에서 발생한 시간 초과와 재실행을 모두 기록했다. 마우스·키보드 전수 검사는 아니다. 1280–3840 레이아웃, SDR 색상 편집의 해상도·픽셀비 30개 조합은 에뮬레이션이다.

## 실제 화면 색인

[화면 폴더](../reports/screenshots/)에서 확장자는 png다. Tour는 동일한 이중 언어 60초 편집본에서 진입한 21개 화면이다. Previous는 앞선 개발 단계의 실제 화면이며 이번 실행과 구분한다.

|번호|파일|확인 및 제한|
|---|---|---|
|01–05|Home, NewProject, Tour/Media, Tour/Editor, Tour/Edit|프로젝트 생성, 영상 배치, 타임라인. 외부 원본은 최초 가져오기 후 재오픈했다.|
|06–09|Tour/Motion, Previous/animation-graph, Tour/Camera, Tour/Captions, Tour/Audio, Previous/mixer-mixer1920|모션, 카메라, 자막, 오디오 접근. 상세 그래프와 믹서는 이전 기록이다.|
|10–12|Tour/Script, Tour/Storyboard, Tour/ImageStudio|한글 원고와 스토리보드. 이미지 생성실 접근과 실제 모델 추론을 구별했다.|
|13–16|Tour/Graphics, Tour/Chart, Tour/Ranking, Tour/Editing|새 데이터와 순위는 입력 대기 상태다. 이전 완성 예는 Previous에 있다.|
|17–20|Creator, Tour/Production, Tour/Shorts, Tour/Thumbnail|생성, 작업 진행, 편집실 접근. 자동 전환 누락을 수정했다.|
|21–24|Tour/Export, verification/render/progress, Review, Previous/thumbnail49-Compare, Complete|출력 설정, 진행, 검토·품질, 완료. 최초 오류 기록은 Failure와 BatchFailure, 복구는 BatchRecovered다.|

## 재실행

저장소 루트에서 npm run typecheck, npm run lint, npm test, npm run test:integration, npm run build를 실행한다. 기존 예제 자료가 있는 경우 npm run test:smoke, npm run test:recovery, npm run test:production, npm run test:export를 차례로 실행한다. BARA_QA_REPORT=1로 지정하면 기존 검증 폴더와 분리한다. npm run test:e2e -- diagnostics.spec.ts qaTour.spec.ts --workers=1은 앱 검증에 사용한다. 보고서가 가리키는 테스트 미디어는 로컬 전용이다.
