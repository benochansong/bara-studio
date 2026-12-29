# Unsplash 연동

2026-12-27 확인. [공식 API 문서](https://unsplash.com/documentation), [API 지침](https://help.unsplash.com/en/articles/2511245-unsplash-api-guidelines), [API 약관](https://unsplash.com/api-terms), [라이선스](https://unsplash.com/license)를 구분한다.

본인이 등록·관리하는 해당 개발 앱의 Access Key만 서비스에 넣는다. 다른 앱이나 다른 사람의 키, Secret Key를 넣지 않는다. 상용 배포는 앱 등록과 운영 승인 절차를 검토한다. 문서의 기본 데모 한도는 시간당 50회, 승인 운영 한도는 시간당 1,000회다. 응답 헤더를 우선한다.

사진 검색만 제공한다. 응답의 photo.urls 주소를 직접 표시한다. 원본과 사진가 링크에 앱 유입 정보를 붙인다. 검색 결과를 다른 서비스 자료로 오인하지 않도록 서비스 이름을 표시한다. 로컬 전용이면 요청하지 않는다. 온라인 참조 선택 승인 시 download_location을 호출한다. 같은 이벤트 ID 재전송은 차단한다. 통지 실패 후 성공을 추정하지 않는다.

이 연동에는 로컬 원본 보관, 일괄 다운로드, 오프라인 편집 및 재배포 기능이 없다. 온라인 참조는 출처 확인용이며 타임라인의 확보된 클립 수에 포함하지 않는다. 실계정으로 통지하지 않았다.
