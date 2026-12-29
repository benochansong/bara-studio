# 39 · 스톡 미디어 검색 엔진

Ctrl+Alt+O, AI Director → Stock Media, Media Library → AI Tools 또는 Storyboard → Find media에서 연다. 검색어 생성, 실제 검색, 검토, 다운로드, 편집 연결과 타임라인 계획이 분리돼 있다. 네트워크와 파일은 Main의 Stock이 담당한다. Renderer는 기존 AI IPC와 격리 preload만 사용한다. 연결 작업은 기존 편집 이력에 남는다.

## 구조와 호환성

- shared/stock/model.ts의 엄격한 스키마, search.ts의 메타데이터 색인, plan.ts의 장면 계획과 사용 구간, credits.ts의 출처 클립을 공유한다.
- 로컬 검색은 MediaAsset 배열과 사용자 지정 프로젝트 카탈로그를 읽는다. 등록된 파일명·폴더·태그·날짜·메모·승인 상태와 AI 문안을 활용한다. 드라이브 전체를 검색하지 않는다.
- main/stock은 공식 서비스 어댑터, 인증, 캐시와 다운로드를 분리한다. 저장한 미디어는 기존 MediaSession과 FFmpeg 검사를 사용한다. 신규 npm 의존성은 없다.
- 프로젝트 v1의 ai.stock v1은 선택 필드다. 과거 파일은 필드 없이 열리고 첫 기록 때 추가된다. records, links, history, favorites, collections, catalog 및 plan을 저장한다. 미디어 자체, 임시 CDN 주소, 인증 키, 실행 중 핸들은 제외한다. 오프라인 편집에는 프로젝트와 실제 Media 파일이 함께 필요하다.
- Main에서 사용자 데이터 Stock 하위의 서비스별 Vault에 자격을 별도 보관한다. 로컬 전용 모드에서는 외부 검색, 링크 열기, 원격 미리보기와 다운로드를 차단한다. 네트워크에서 받은 페이지 스크립트를 실행하지 않는다.

[검색 화면](STOCK_SEARCH_WORKSPACE.md) · [자료 권리](MEDIA_LICENSE_MANAGEMENT.md) · [검증 보고서](STOCK_MEDIA_TEST_REPORT.md)
