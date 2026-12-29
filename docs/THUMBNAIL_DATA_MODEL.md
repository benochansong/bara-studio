# Thumbnail archive v1

기존 .barastudio v1은 그대로 유지한다. 49번 문서는 별도 Thumbnail_Project.json에 저장한다. 기존 영상에서 처음 열면 활성 시퀀스의 ID, 영상 출력 리비전, 제목, 대본, 순위, 마커와 48번의 대표 프레임 문맥을 읽어 새 문서를 만든다. 기존 영상에 쓰기나 자동 마이그레이션을 하지 않는다.

- 최상위 schemaVersion 1, book과 rasterAssets. book.version 1, active, selected, documents, assets, brands, favorites. 시안은 최대 120개, 소재 300개, 문서마다 레이어 300개, 그룹 깊이 10단계, 마스크 좌표 합계 60,000개까지다.
- 문서마다 UUID, 이름, 생성·수정 시각, 해상도, sRGB, 투명 가능 배경, source, sourceFrame, sourceMediaId, templateId와 브랜드, 가이드, 검사 가중치를 기록한다. 레이어의 크기와 중심은 캔버스 비율, 각도는 도, 글자와 효과 굵기는 원본 픽셀이다.
- 승인한 이미지 바이트만 UUID와 base64로 포함한다. 원본 시스템 경로를 자동으로 읽지 않는다. 누락 시 새 자료를 불러오고 해당 레이어와 새 자료를 선택해 교체한다. 글꼴은 설치된 이름 참조다.
- 엄격한 스키마로 잘못된 버전, 순환 그룹, 잘못된 크롭, 과대 문서를 거부한다. 다음 버전에서 버전별 변환 함수를 추가하고 원본 사본을 유지한 채 새 버전을 검증해야 한다. 현재 다른 버전의 변환기는 없다.
- 마지막 작업은 userData/ThumbnailStudio/Recovery.json에 원자적으로 교체한다. 실행 중 이력과 복구 파일은 구분된다. 저장은 기존 파일에 덮어쓰지 않고 다음 이름을 찾는다.

50번용 delivery.ts는 프로젝트별 문서·시퀀스·커버·출력·검사·출처를 ProductionDeliverables.json으로 묶는다. 자동 게시하지 않는다. 내레이션과 별도 미리보기 영상·자막은 50번에서 실제 파일을 확인해 연결할 대상이다.
