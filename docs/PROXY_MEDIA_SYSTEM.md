# 편집용 프록시
편집 프로젝트의 원본 ID와 시간 단위는 그대로 둔다. Electron Main이 승인된 ID를 받아 캐시를 관리한다. Renderer는 키로만 bara-media의 editing 리소스를 요청한다. 출력 작업은 원본 경로 검증을 별도로 통과해야 한다.

- src/shared/proxy에 스키마·권장 기준·모드 판정이 있다.
- src/main/proxy는 생성, 해시 검증, 보관, 취소, 복구를 맡는다.
- src/renderer/src/proxy는 상태 표시, 재생기 갱신, 한영 설정을 담당한다.

기존 프로젝트는 변환 없이 열린다. 별도 로컬 캐시가 없으면 원본으로 시작한다. 기존 엔진에서 개별 변환한 미디어는 자동 채택하지 않는다. [검증 기록](PROXY_CACHE_TEST_REPORT.md)
