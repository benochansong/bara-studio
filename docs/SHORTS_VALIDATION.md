# 쇼츠 검증

[개별 프로젝트와 원본 매핑 수](../reports/production-results.json) · [파일별 검사](../reports/output-manifest.json)

- [순위 파생 시험](../tests/phase50Render.test.ts)은 실제 15분 편집본을 분석하고 승인된 후보를 새 프로젝트로 만든다. Career_Rank_02_Shorts부터 10까지 각 45초 1,350프레임, 01과 Career_TOP3_Shorts 및 Career_TOP10_Shorts는 각 60초 1,800프레임이다. 최상위 항목은 Winner로 생성했다. 원본 직렬화 결과와 파일을 전후 비교했다.
- [단일 영상 파생 시험](../tests/phase50Delivery.test.ts)은 60초 완성본을 다시 가져와 독립된 30초 두 편(각 900프레임)을 구성한다. 원본에 구워진 자막은 한 장의 영상으로 남으며 자막 레이어가 자동으로 분리되지 않는다.
- 합계 14편이다. 각 폴더에 같은 이름의 .barastudio와 Exports/*.mp4, Images/Cover.png, 편집용 디자인이 있다. 세로 규격은 1080×1920 30 fps다. 음성 문맥과 실기기 앱 버튼 간섭은 전수 판독하지 않았다. 가로 자료를 세로로 넣은 장면은 여백과 본문 크기를 다시 조절해야 한다.
