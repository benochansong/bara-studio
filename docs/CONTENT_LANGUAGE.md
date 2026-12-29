# 콘텐츠 언어와 호환성

프로젝트 스키마 1의 선택 필드 contentLanguages에 projectLanguage, scriptLanguage, researchLanguage, narrationLanguage, subtitleLanguage, secondarySubtitleLanguage, graphicsLanguage, thumbnailLanguage, metadataLanguage를 저장한다. 값은 en-US 또는 ko-KR이고 보조 자막은 null도 허용한다. 이전 파일은 그대로 연다. 저장된 대본, 제작 설정, 화자, 자막, 스토리보드와 대본 문자를 우선 확인한다. 언어가 없을 때 추정값을 사용하며 파일을 열 때 다시 쓰지 않는다. 생성과 설정 적용은 기존 저장·히스토리 경로를 사용한다.

제작 단계의 명시 설정과 기존 결과가 우선이다. 새 대본·자료 조사·내레이션 음성 추천·첫 자막과 보조 트랙 등에 초기값을 제공한다. 그래픽·썸네일·메타데이터 값은 제작 의도이며 기존 문장을 자동으로 바꾸지 않는다. 모든 자동 제작 모듈이 각 필드를 개별 소비하지는 않는다. 영어 읽기 사전은 narration.englishTerms 선택 필드이며 100개까지 저장한다. 명시 적용 전에는 발화문과 오디오를 바꾸지 않는다. 이 필드를 모르는 구버전으로 재저장하면 신규 선택 필드가 유실될 수 있다.
