# 검색 연결

공식 문서에 맞춘 어댑터의 범위는 다음과 같다.

- [MediaWiki 검색](https://www.mediawiki.org/wiki/API:Search)은 선택 언어의 위키백과에서 전문을 검색한다. 설명과 페이지 링크를 제공한다.
- [Crossref REST](https://www.crossref.org/documentation/retrieve-metadata/rest-api/)는 works의 서지 질의를 사용한다. DOI가 반환돼도 논문 원문 확보를 뜻하지 않는다.
- [세계은행 지표](https://datahelpdesk.worldbank.org/knowledgebase/articles/898599-indicator-api-queries)는 SP.POP.TOTL 같은 코드로 지표 설명을 조회한다. 시계열 수치는 별도로 확인한다.
- [Brave Web Search](https://api-dashboard.search.brave.com/api-reference/web/search/get)는 단발성 키를 헤더로 전달한다. 요금과 이용 조건을 확인한다. 키는 프로젝트나 검색 기록에 넣지 않는다.
- RSS는 공개 RSS 2.0의 item을 검색한다. 사용자 지정 공개 HTTPS는 q 매개변수로 질의하고 results 배열에 title, url, snippet 등을 받는다. 브라우저 로그인·캡차·구독 절차를 대신 처리하지 않는다.
- 직접 주소는 검색 API와 독립적으로 동작한다. 같은 호스트의 제한된 리디렉션만 허용한다. HTTPS 외 프로토콜, 자격 증명, 비공개 주소, 큰 파일, 인코딩된 응답 등을 거부한다. 쿼리와 주소는 외부 요청마다 확인한다. 로컬 전용은 외부 검색과 수집을 모두 차단한다.

[기관 목록](SOURCE_MANAGEMENT.md)과 API 연결은 서로 구분한다. 공식 기관 모드의 도메인 필터는 해당 기관이 한 주장을 증명한다는 뜻이 아니다. 실제 공개 검색 시험은 [보고서](RESEARCH_TEST_REPORT.md)를 참고한다.
