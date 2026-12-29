# BARA STUDIO 국제화 구조

기존 React, Zustand, TypeScript 키 타입과 JSON 사전을 유지한다. Intl이 언어별 복수형과 지역 형식을 처리한다. 별도 i18next 인스턴스나 인터넷 연결은 필요 없다. 공통 사전은 [진입점](../src/renderer/src/i18n/index.ts), 편집 패널은 [모듈별 리소스](../src/renderer/src/i18n/locales)와 labels.ts를 사용한다. 일부 패널에는 기존 이중 언어 표와 조건문이 남아 있다.

사용자 설정 bara.preferences.region은 UI·지역·신규 프로젝트 기본값·프리셋을 저장한다. 이전 lang을 읽고 미등록 시스템 언어는 영어로 처리한다. 시스템 추적은 직접 선택할 때만 켠다. 활성 문서에 lang과 dir을 반영하고 같은 저장소의 storage 이벤트를 구독한다. Main은 신뢰 창의 en 또는 ko만 받는다. 기존 프레임 없는 창의 메뉴는 React 명령을 사용한다. 이미 열린 OS 창의 표시 언어, 파일 대화상자 버튼은 OS가 관리한다.

표시 언어는 편집기 명령, 프로젝트 저장, AI 요청이나 캐시 재생성을 호출하지 않는다. 지역 형식은 UI 표시용이다. 프로젝트 시간축은 LTR로 유지한다. [언어 설정](LANGUAGE_SETTINGS.md)과 [데이터 규칙](CONTENT_LANGUAGE.md)을 함께 참조한다.
