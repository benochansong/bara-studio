# 썸네일과 커버 검증

[제작 코드](../tests/phase50Delivery.test.ts) · [크기 및 헤더](../reports/output-manifest.json) · [시안별 점수](../reports/production-results.json)

완성 영상에서 실제 프레임을 추출하고 제목·레이아웃을 담은 문서를 다시 열어 렌더한다. Images/Quality.json의 sourceFrame은 추출 위치를 초로 저장한 값이다. variants는 같은 소스의 후보 세 개를 축소 렌더한 판독성 점수다. 노출·클릭률을 측정한 값이 아니다.

세 장편과 60초본에서 각각 JPEG 1개와 PNG 2개, 쇼츠 14편에서 PNG 1개씩을 내보내는 구성이다. 총 후보 54개와 최종 이미지 26개를 구분한다. 각 폴더의 Images/Design.json은 편집용이고 파일은 실제 헤더, 디코딩, 비율을 검사한다. 일부 자기계발 시안에서 원본 자막이 가장자리에 있고 일부 세로형은 본문이 작다. 다른 프레임을 선택하거나 확대 후 다시 출력하는 편이 좋다. 모든 모바일 크기에서의 가독성 검증은 남아 있다.
