# 패스와 투명 합성

장면 뒤에 manifest 순서대로 실제 정적 PNG를 합성한다. 시간 탭에서 강도를 올린다. beauty와 overlay는 source-over, shadow는 multiply, alpha는 destination-in이다. 마스크는 PNG 알파 채널을 사용한다. 마지막에 문구와 자막을 그린다. 입력 파일의 해시가 필요하다.

투명 배경은 PNG 또는 PNG 시퀀스로 저장한다. H.264는 알파를 보존하지 않는다. 깊이·법선·ID·모션 벡터 자동 출력, EXR, HDR, 동영상 패스는 제공하지 않는다. 자유 시점 법선 화면은 검사 전용이다.
