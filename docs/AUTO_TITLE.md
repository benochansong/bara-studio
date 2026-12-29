# 자동 타이틀과 TitlePlan

타이틀에서 자동 타이틀을 연다. 텍스트는 한 줄에 하나씩 입력한다. CSV, JSON, TXT 또는 대본 장면, 마커, 선택한 클립, 트랙, 시퀀스에서 항목을 만들 수 있다. 아래는 가상 자료다.

```csv
순위,직업명,연봉,시작,길이
1위,가상 직업 A,"125,000,000원",0,90
2위,가상 직업 B,85000000원,90,90
```

JSON 배열의 항목에는 title을 넣는다. rank, previous, value, unit, subtitle, description, kind, image, icon, accent, background, template, animation, start, duration은 선택 사항이다. 큰 수의 정밀도를 유지하려면 value를 문자열로 쓴다. image는 프로젝트 미디어 ID다. 시간은 정수 프레임이다. 안 쓰면 지정한 시작부터 기본 길이씩 배치한다. 금액, 순위 등 입력되지 않은 수치를 자동으로 채우지 않는다.

콘텐츠 유형, 템플릿, 브랜드, 애니메이션, 대상 트랙을 선택한다. 카메라 연동은 해당 시점의 카메라가 필요하다. 순위 필터와 순서를 확인한 뒤 미리보기 생성을 누른다. 기본 대상은 V4다. 빈 공간이 없으면 다른 사용 가능한 트랙을 살펴본다. 지정 트랙에 충돌이 있으면 적용을 막는다. 미리보기에서 건수, 시간, 경고와 화면을 확인하고 모두 적용 또는 취소를 선택한다. 적용은 한 번에 실행 취소할 수 있다.

## 개발용 인터페이스

src/shared/titles/plan.ts에서 createTitlePlan은 입력 원본과 옵션, 템플릿 ID, 클립과 그래픽, 모션 참조, 경고와 충돌 목록을 만든다. validateTitlePlan은 Zod 검사와 프로젝트, 시퀀스, 리비전, ID 중복, 잠금과 겹침을 재검사한다. previewTitlePlan과 applyTitlePlan은 원본을 수정하지 않고 새 프로젝트를 반환한다. 미리보기 중에는 영구 이력에 추가하지 않는다. cancelTitlePlan은 계획을 무효화하고 regenerateTitlePlan은 보존된 입력을 다시 평가한다. serializeTitlePlan은 검증된 JSON을 만든다. 최대 2,000행, 한 제목 4,000자, 입력 파일 2,000,000바이트까지 지원한다.
