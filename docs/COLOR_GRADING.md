# 색상 보정 작업 안내

1. Edit에 이미지나 동영상을 배치하고 Shift+C로 Color를 연다. 하단의 클립을 클릭하면 가운데 프레임으로 이동한다. Ctrl과 Shift로 여러 항목을 고르고 Auto에서 대상을 선택할 수 있다. 상단 아이콘은 라이브러리, 스코프와 속성 패널을 접는다. 옆 슬라이더로 하단 높이를 바꾼다.
2. Basic에서 노출 EV는 선형 RGB에 2^EV를 곱한다. 밝기는 sRGB에 값의 0.005배를 더한다. 대비 기울기는 2^(대비/75), 중심은 Pivot이다. 그림자·하이라이트·검정·흰색은 휘도별 연속 가중치로 제어한다. 감마는 1/감마 지수다. 채도는 휘도와 RGB 사이를 보간하며 100이 원래 값이다. 생동감은 무채색에 가까울수록 더 크게 작용한다. Soft Clip은 밝은 끝의 급격한 잘림을 줄인다. 이미 잘린 디테일은 복구하지 못한다.
3. 숫자 칸을 편집하고 Enter로 확정한다. 슬라이더를 더블클릭하면 기본값으로 돌아간다. 기본 보정·화이트 밸런스의 왼쪽 이름은 해당 값만 켜고 끈다. 섹션 이름은 섹션 전체를 켜고 끈다. ◇로 키를 넣고 다른 시점에서 값을 변경한다. 선형, 유지, 가속, 감속, 가감속, 고정 손잡이의 3차 베지어를 선택할 수 있다. ◆는 해당 위치의 키를 제거한다.
4. WB에서 광원 프리셋을 고르거나 Pick neutral로 중간 회색을 클릭한다. 1·3·5·11픽셀 정사각형 표본을 지원한다. RGB 중 12 미만 또는 248 초과인 채널이 있는 표본은 거부한다. 선형 각 채널에 평균 휘도/채널 값을 0.25–4배 범위에서 곱한다. Temperature와 Tint는 상대 조절값이다. Auto는 프레임의 중립 후보들을 사용한다.
5. Wheels에서 휠 내부를 드래그한다. 방향은 색상각, 거리는 강도다. 휠의 색상 방향을 HSL(h,1,0.5)로 구해 휘도를 빼고 강도×0.006과 휘도 오프셋×0.0035를 적용한다. sRGB의 정규화된 Y′에 대해 Lift는 (1−Y′)², Gamma는 4Y′(1−Y′), Gain은 Y′, Offset은 1, Global은 0.75다. 그림자·중간톤·밝은 영역은 각각 부드러운 구간 가중치를 쓴다.
6. [커브와 HSL](COLOR_CURVES.md), [LUT](LUT_SYSTEM.md), Creative와 Detail을 조합한다. Creative는 비네트, 필름 그레인, 페이드, 블룸, 광채, 빛 번짐, 색수차, 빈티지, 세피아, 흑백, 듀오톤, 분할 색조, 부드러운 대비, 표백 우회, 포스터화다. Detail의 선명도는 주변 평균과의 차를 제한해 더한다. 흐림, 휘도·색차 노이즈, 공간 및 경계 보존, 시간 필터도 제공한다. 작은 반경에서 낮은 강도로 시작한다. 해상도는 늘지 않는다.
7. Stack에서 보정 추가, 순서 이동, 복제, 복사·붙여넣기, 제거, 전체 초기화를 사용한다. 조정 레이어는 적용 구간과 대상 트랙을 고른다. 마스크로 사각형, 타원, 알파, 휘도 및 내부·외부를 지정한다. [적용 순서와 제약](COLOR_ENGINE.md)을 확인한다.
8. Looks는 원본 모니터 표본으로 썸네일을 계산한다. Replace는 클립 보정 묶음을 교체하며 Append는 추가한다. Custom에서 이름·분류·설명을 넣고 Save look으로 현재 묶음을 저장한다. 분류명 입력으로 새 분류를 만들 수 있다. 갱신, 복제, 이름 변경, 즐겨찾기, 삭제 및 JSON 입출력을 지원한다. 썸네일은 저장 시점의 모니터 결과다. LUT 참조가 있으면 같은 ID를 유지하거나 재연결해야 한다. 사용자 프리셋은 프로젝트와 함께 저장된다.

## 내장 프리셋 80종

| 번호 | English | 한국어 |
|---:|---|---|
| 1 | Original | 원본 |
| 2 | Natural | 자연스러움 |
| 3 | Clean | 깨끗함 |
| 4 | Balanced | 균형 |
| 5 | Bright | 밝게 |
| 6 | Soft | 부드러움 |
| 7 | Neutral | 중립 |
| 8 | Clear | 선명 |
| 9 | Fresh | 산뜻함 |
| 10 | High Contrast | 강한 대비 |
| 11 | Cinematic Blue | 영화 블루 |
| 12 | Cinematic Warm | 영화 웜 |
| 13 | Cinematic Dark | 어두운 영화 |
| 14 | Cinematic Gold | 영화 골드 |
| 15 | Cinematic Contrast | 영화 대비 |
| 16 | Teal and Orange | 청록과 주황 |
| 17 | Film Soft | 부드러운 필름 |
| 18 | Film Matte | 무광 필름 |
| 19 | Dramatic Shadows | 극적인 그림자 |
| 20 | Epic Cinema | 대작 영화 |
| 21 | Documentary Natural | 다큐 자연 |
| 22 | Documentary Warm | 다큐 웜 |
| 23 | Documentary Cool | 다큐 쿨 |
| 24 | History Film | 역사 영화 |
| 25 | Nature Documentary | 자연 다큐 |
| 26 | Industrial Documentary | 산업 다큐 |
| 27 | Urban Documentary | 도시 다큐 |
| 28 | Interview Natural | 자연스러운 인터뷰 |
| 29 | Scientific Documentary | 과학 다큐 |
| 30 | Archive Look | 기록물 |
| 31 | Economic Clean | 경제 클린 |
| 32 | Business Blue | 비즈니스 블루 |
| 33 | Financial Report | 금융 리포트 |
| 34 | Corporate Neutral | 기업 중립 |
| 35 | News Standard | 표준 뉴스 |
| 36 | Broadcast Clean | 선명한 방송 |
| 37 | Market Analysis | 시장 분석 |
| 38 | Professional White | 전문 화이트 |
| 39 | Modern Business | 현대 비즈니스 |
| 40 | Data Visualization | 데이터 시각화 |
| 41 | Technology Blue | 기술 블루 |
| 42 | Cyber Cyan | 사이버 시안 |
| 43 | Industrial Steel | 산업 강철 |
| 44 | Factory Contrast | 공장 대비 |
| 45 | Construction Warm | 따뜻한 건설 |
| 46 | Metallic Cool | 메탈 쿨 |
| 47 | Robotics Clean | 로봇 클린 |
| 48 | Futuristic Neon | 미래 네온 |
| 49 | Digital Dark | 디지털 다크 |
| 50 | High Tech Silver | 첨단 실버 |
| 51 | Vintage Brown | 빈티지 브라운 |
| 52 | Vintage Warm | 빈티지 웜 |
| 53 | Vintage Green | 빈티지 그린 |
| 54 | Classic Film | 고전 영화 |
| 55 | Retro 70s | 레트로 70년대 |
| 56 | Retro 80s | 레트로 80년대 |
| 57 | Retro 90s | 레트로 90년대 |
| 58 | Faded Memory | 빛바랜 기억 |
| 59 | Old Photograph | 옛 사진 |
| 60 | Sepia | 세피아 |
| 61 | Black and White | 흑백 |
| 62 | High Contrast Mono | 고대비 흑백 |
| 63 | Soft Monochrome | 부드러운 흑백 |
| 64 | Film Noir | 필름 누아르 |
| 65 | Silver Mono | 실버 흑백 |
| 66 | Documentary Mono | 다큐 흑백 |
| 67 | Dramatic Mono | 극적인 흑백 |
| 68 | Vintage Mono | 빈티지 흑백 |
| 69 | Cool Monochrome | 차가운 흑백 |
| 70 | Warm Monochrome | 따뜻한 흑백 |
| 71 | YouTube Bright | 유튜브 밝게 |
| 72 | YouTube Vibrant | 유튜브 선명 |
| 73 | Shorts Impact | 쇼츠 임팩트 |
| 74 | Travel Warm | 따뜻한 여행 |
| 75 | Sunset Gold | 노을빛 |
| 76 | Ocean Blue | 바다 블루 |
| 77 | Forest Green | 숲 그린 |
| 78 | Neon City | 네온 도시 |
| 79 | Dreamy Pastel | 꿈결 파스텔 |
| 80 | Premium Gold | 프리미엄 골드 |

[자동 보정](AUTO_COLOR.md) · [색상 일치](COLOR_MATCH.md) · [렌더링](COLOR_RENDERING.md)
