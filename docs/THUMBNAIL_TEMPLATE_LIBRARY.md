# 편집형 템플릿 100종

버전 1. shared/thumbnail/catalog.ts의 ID, 한영 명칭, 분류, 배치 행렬, 패턴, 여백과 43번 브랜드 바인딩을 compose.ts에서 실제 문서로 변환한다. 1–90은 기본 16∶9, 91–100은 9∶16이다. 템플릿을 고르면 중앙에 현재 자료로 렌더한 미리보기가 표시된다. 사진, 문구, 배경색, 배지, 구도, 그래픽은 레이어로 편집한다. 임의 스크립트를 읽지 않는다.

같은 입력으로 100개를 파싱하고 프록시를 렌더했다. 레이어 유형, 중심, 폭, 높이를 순서대로 비교한 결과 100개가 달랐다. 공통 구도와 도형을 공유한다. 특정 소재나 수치가 없는 템플릿에서는 대체 아이콘 또는 사용자가 제공한 제목을 사용한다. 이름에 들어간 순위 수를 강제하지 않는다.

| ID | English | 한국어 | 유형 |
|---|---|---|---|
| 1 | TOP 3 Gold | 골드 3위권 | 순위 |
| 2 | TOP 5 Modern | 모던 5위권 | 순위 |
| 3 | TOP 10 Professional | 전문 순위 10 | 순위 |
| 4 | Career Ranking | 직업 순위 | 순위 |
| 5 | Salary Ranking | 급여 순위 | 순위 |
| 6 | Technology Ranking | 기술 순위 | 순위 |
| 7 | Country Ranking | 국가 순위 | 순위 |
| 8 | Company Ranking | 기업 순위 | 순위 |
| 9 | Premium Countdown | 고급 카운트다운 | 순위 |
| 10 | Winner Focus | 우승자 강조 | 순위 |
| 11 | Stock Market | 주식 시장 | 경제 |
| 12 | Financial Report | 재무 보고 | 경제 |
| 13 | Economic Analysis | 경제 분석 | 경제 |
| 14 | Market Growth | 시장 성장 | 경제 |
| 15 | Company Comparison | 기업 비교 | 경제 |
| 16 | Price Movement | 가격 동향 | 경제 |
| 17 | Future Industry | 미래 산업 | 경제 |
| 18 | Currency Analysis | 통화 분석 | 경제 |
| 19 | Market Crisis | 시장 위기 | 경제 |
| 20 | Investment Education | 투자 교육 | 경제 |
| 21 | Career Change | 이직 | 직업 |
| 22 | Technical Career | 기술직 | 직업 |
| 23 | Midlife Career | 중장년 직업 | 직업 |
| 24 | Career Preparation | 취업 준비 | 직업 |
| 25 | Job Comparison | 직업 비교 | 직업 |
| 26 | Industrial Career | 산업 직군 | 직업 |
| 27 | Qualification Guide | 자격증 안내 | 직업 |
| 28 | Job Information | 직업 정보 | 직업 |
| 29 | Career Roadmap | 진로 설계 | 직업 |
| 30 | Employment Guide | 취업 안내 | 직업 |
| 31 | Artificial Intelligence | 인공지능 | 기술 |
| 32 | Quantum Computing | 양자컴퓨팅 | 기술 |
| 33 | Space Industry | 우주 산업 | 기술 |
| 34 | Robotics | 로봇 | 기술 |
| 35 | Data Center | 데이터센터 | 기술 |
| 36 | Semiconductor | 반도체 | 기술 |
| 37 | Computer Technology | 컴퓨터 기술 | 기술 |
| 38 | Future City | 미래 도시 | 기술 |
| 39 | Industrial Automation | 산업 자동화 | 기술 |
| 40 | Science Explanation | 과학 설명 | 기술 |
| 41 | Exam Preparation | 시험 준비 | 교육 |
| 42 | Qualification Study | 자격 공부 | 교육 |
| 43 | Key Concept | 핵심 개념 | 교육 |
| 44 | Problem Explanation | 문제 풀이 | 교육 |
| 45 | Quick Lesson | 빠른 학습 | 교육 |
| 46 | Computer Education | 컴퓨터 교육 | 교육 |
| 47 | Programming | 프로그래밍 | 교육 |
| 48 | Database | 데이터베이스 | 교육 |
| 49 | Network | 네트워크 | 교육 |
| 50 | Technical Diagram | 기술 도해 | 교육 |
| 51 | Classic Documentary | 클래식 다큐 | 다큐 |
| 52 | Industrial Documentary | 산업 다큐 | 다큐 |
| 53 | Nature Documentary | 자연 다큐 | 다큐 |
| 54 | Historical Documentary | 역사 다큐 | 다큐 |
| 55 | Economic Documentary | 경제 다큐 | 다큐 |
| 56 | Science Documentary | 과학 다큐 | 다큐 |
| 57 | Travel Documentary | 여행 다큐 | 다큐 |
| 58 | Human Story | 인물 이야기 | 다큐 |
| 59 | Investigation | 탐사 | 다큐 |
| 60 | Cinematic Documentary | 영화풍 다큐 | 다큐 |
| 61 | Warm Oil Painting | 따뜻한 유화 | 감성 |
| 62 | Life Advice | 인생 조언 | 감성 |
| 63 | Personal Growth | 개인 성장 | 감성 |
| 64 | Inspirational Quote | 영감의 한마디 | 감성 |
| 65 | Quiet Life | 조용한 삶 | 감성 |
| 66 | Emotional Portrait | 감성 인물 | 감성 |
| 67 | New Beginning | 새로운 출발 | 감성 |
| 68 | Hopeful Morning | 희망의 아침 | 감성 |
| 69 | Deep Reflection | 깊은 성찰 | 감성 |
| 70 | Calm Minimal | 차분한 미니멀 | 감성 |
| 71 | Before After | 전후 | 비교 |
| 72 | Left Right | 좌우 | 비교 |
| 73 | Versus | 대결 | 비교 |
| 74 | Two Careers | 두 직업 | 비교 |
| 75 | Two Companies | 두 기업 | 비교 |
| 76 | Product Comparison | 제품 비교 | 비교 |
| 77 | Advantages Disadvantages | 장단점 | 비교 |
| 78 | Technology Comparison | 기술 비교 | 비교 |
| 79 | Then Now | 과거와 현재 | 비교 |
| 80 | Double Portrait | 두 인물 | 비교 |
| 81 | Bold Number | 굵은 숫자 | 역동 |
| 82 | Large Headline | 대형 제목 | 역동 |
| 83 | Strong Contrast | 강한 대비 | 역동 |
| 84 | Big Arrow | 큰 화살표 | 역동 |
| 85 | Focus Circle | 원형 강조 | 역동 |
| 86 | Surprise Reveal | 깜짝 공개 | 역동 |
| 87 | Speed Lines | 속도선 | 역동 |
| 88 | Spotlight Subject | 스포트라이트 | 역동 |
| 89 | Premium Gold | 프리미엄 골드 | 역동 |
| 90 | Modern Geometric | 모던 기하 | 역동 |
| 91 | Shorts Professional | 전문 쇼츠 | 세로 |
| 92 | Shorts Ranking | 순위 쇼츠 | 세로 |
| 93 | Shorts Education | 교육 쇼츠 | 세로 |
| 94 | Shorts Quote | 인용 쇼츠 | 세로 |
| 95 | Shorts Economy | 경제 쇼츠 | 세로 |
| 96 | Shorts Technology | 기술 쇼츠 | 세로 |
| 97 | Shorts Career | 직업 쇼츠 | 세로 |
| 98 | Shorts Minimal | 미니멀 쇼츠 | 세로 |
| 99 | Shorts Emotional | 감성 쇼츠 | 세로 |
| 100 | Shorts Custom Brand | 브랜드 쇼츠 | 세로 |
