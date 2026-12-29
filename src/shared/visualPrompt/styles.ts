import type { Pair } from './model'
const entries = [
  ['Photorealistic', '사실적 묘사', 'true surface flaws', '실제 표면의 잔결'],
  ['Professional Photography', '전문 사진', 'controlled highlights', '절제한 밝은 면'],
  ['Documentary Photography', '다큐 사진', 'observational framing', '관찰자의 시선'],
  ['Editorial Photography', '편집 사진', 'decisive visual metaphor', '명확한 시각적 비유'],
  ['Industrial Photography', '산업 사진', 'steel reflections', '강철 반사광'],
  ['Architectural Photography', '건축 사진', 'corrected verticals', '수직선 교정'],
  ['Product Photography', '제품 사진', 'clean contact shadow', '깔끔한 접촉 그림자'],
  ['Nature Photography', '자연 사진', 'translucent leaves', '반투명 잎맥'],
  ['Street Photography', '거리 사진', 'candid gesture', '자연스러운 몸짓'],
  ['Aerial Photography', '항공 사진', 'terrain contours', '지형의 등고선'],
  ['Cinematic Realism', '영화적 사실주의', 'motivated practical lights', '극중 광원'],
  ['Epic Cinematic', '서사 영화', 'monumental scale', '기념비적인 규모'],
  ['Dramatic Lighting', '극적 조명', 'hard shadow shapes', '단단한 그림자 윤곽'],
  ['Dark Cinematic', '어두운 영화풍', 'deep cool shadows', '깊은 한색 음영'],
  ['Warm Cinematic', '따뜻한 영화풍', 'amber halation', '호박색 번짐'],
  ['Film Noir', '필름 누아르', 'slatted shadows', '블라인드 그림자'],
  ['Historical Cinema', '역사 영화', 'period fabrics', '시대에 맞는 직물'],
  ['Science Fiction Cinema', '공상과학 영화', 'luminous seams', '빛나는 접합부'],
  ['Atmospheric Cinema', '분위기 중심 영화', 'haze between planes', '공간 사이 안개'],
  ['Vintage Film', '빈티지 필름', 'faded grain', '바랜 필름 입자'],
  ['Classical Oil Painting', '고전 유화', 'layered glazing', '투명 물감 중첩'],
  ['Modern Oil Painting', '현대 유화', 'broad planar strokes', '넓은 평면 붓질'],
  ['Impressionistic Painting', '인상주의 회화', 'broken color', '분할된 색점'],
  ['Watercolor', '수채화', 'wet pigment blooms', '젖은 안료의 번짐'],
  ['Gouache', '과슈', 'matte opaque shapes', '불투명한 무광 면'],
  ['Acrylic Painting', '아크릴화', 'crisp saturated edges', '선명한 고채도 경계'],
  ['Pastel Painting', '파스텔화', 'powdery blends', '가루 질감의 혼색'],
  ['Traditional Ink Painting', '전통 수묵화', 'ink wash and blank paper', '먹의 농담과 여백'],
  ['Textured Canvas Painting', '질감 있는 캔버스', 'pronounced woven ground', '두드러진 바탕 직조'],
  ['Emotional Fine Art', '감성 순수미술', 'subtle human gesture', '섬세한 몸짓'],
  ['Digital Illustration', '디지털 일러스트', 'layered brush masks', '겹친 붓 자국'],
  ['Editorial Illustration', '편집 삽화', 'symbolic silhouette', '상징적인 실루엣'],
  ['Flat Illustration', '평면 삽화', 'solid unshaded shapes', '명암 없는 단색 면'],
  ['Vector Illustration', '벡터 삽화', 'precise closed contours', '정밀한 닫힌 윤곽'],
  ['Hand Drawn Sketch', '손 스케치', 'searching ink lines', '반복해 찾은 선'],
  ['Pencil Drawing', '연필화', 'graphite hatching', '흑연 해칭'],
  ['Charcoal Drawing', '목탄화', 'smudged dark masses', '문지른 어두운 덩어리'],
  ['Storybook Illustration', '동화 삽화', 'gentle paper grain', '부드러운 종이결'],
  ['Minimal Illustration', '미니멀 삽화', 'spare contour', '간결한 외곽선'],
  ['Graphic Novel', '그래픽 노블', 'bold ink blocks', '굵은 먹 면'],
  ['Realistic 3D Render', '사실적 3D', 'roughness variation', '거칠기 차이'],
  ['Stylized 3D', '스타일 3D', 'rounded forms', '둥근 형태'],
  ['Low Poly', '로우 폴리', 'faceted geometry', '각진 다면체'],
  ['Isometric 3D', '등각 3D', 'parallel axes', '평행한 축'],
  ['Clay Render', '점토 렌더', 'fingerprints in clay', '점토 지문'],
  ['Miniature Diorama', '미니어처 디오라마', 'tilt shift scale', '미니어처 초점'],
  ['Industrial 3D Visualization', '산업 3D 시각화', 'exploded mechanical view', '기계 분해도'],
  ['Architectural Visualization', '건축 시각화', 'interior bounce light', '실내 반사광'],
  ['Technical Cutaway', '기술 단면', 'exposed inner layers', '내부 층 노출'],
  ['Futuristic 3D Concept', '미래형 3D 콘셉트', 'translucent civic structures', '반투명 도시 구조물'],
  ['Technical Illustration', '기술 일러스트', 'clear part hierarchy', '명확한 부품 위계'],
  ['Blueprint', '청사진', 'cyan construction lines', '청록색 작도선'],
  ['Scientific Illustration', '과학 삽화', 'controlled specimen lighting', '표본 조명'],
  ['Educational Diagram', '교육 도해', 'separated stages', '단계 분리'],
  ['Infographic', '인포그래픽', 'clean icon groups', '정돈된 아이콘 묶음'],
  [
    'Minimal Data Visualization',
    '미니멀 데이터 표현',
    'unlabeled visual scaffolding',
    '글자 없는 그래프 배치'
  ],
  ['Concept Art', '콘셉트 아트', 'exploratory silhouettes', '형태 탐색'],
  ['Mixed Media', '혼합 매체', 'paper collage seams', '종이 콜라주 경계'],
  ['Retro Futuristic', '복고 미래풍', 'chrome and analog dials', '크롬과 아날로그 다이얼'],
  ['Custom Visual Style', '사용자 스타일', 'intentional material contrast', '의도적인 재질 대비'],
  [
    'Warm Emotional Oil Painting',
    '따뜻한 감성 유화',
    'gentle amber light on linen',
    '리넨 위 부드러운 호박빛'
  ],
  ['Realistic Oil Painting', '사실적 유화', 'anatomically observed planes', '인체의 면 관찰'],
  ['Impressionistic Oil Painting', '인상주의 유화', 'short optical color marks', '짧은 색점'],
  ['Cinematic Oil Painting', '영화적 유화', 'wide filmic staging', '넓은 영화 구도'],
  ['Vintage Oil Painting', '빈티지 유화', 'aged varnish', '오래된 바니시'],
  ['Soft Brush Oil Painting', '부드러운 붓질 유화', 'feathered edges', '부드럽게 푼 경계'],
  ['Heavy Texture Oil Painting', '두꺼운 질감 유화', 'palette knife ridges', '나이프 물감 능선']
]
const group = [
  [
    'neutral daylight|중립적인 자연광',
    'true color|자연색',
    'fine grain|고운 입자',
    'real surfaces|실제 재질',
    'clear depth|분명한 깊이',
    'documentary|기록',
    'plastic skin|인공 피부'
  ],
  [
    'directional key|방향성 주광',
    'graded midtones|보정한 중간톤',
    'film grain|필름 입자',
    'practical sets|실물 세트',
    'layered depth|다층 공간',
    'story|서사',
    'flat lighting|단조로운 빛'
  ],
  [
    'soft shadows|부드러운 그림자',
    'harmonized hues|조화로운 색',
    'visible handwork|손길이 남는 질감',
    'pigment|안료',
    'balanced masses|균형 잡힌 덩어리',
    'reflection|성찰',
    'photographic finish|사진 질감'
  ],
  [
    'diffuse fill|확산 보조광',
    'limited hues|절제한 색',
    'designed marks|의도한 흔적',
    'illustration board|일러스트 보드',
    'readable shapes|잘 읽히는 형태',
    'explanation|설명',
    'clutter|혼잡'
  ],
  [
    'ambient bounce|환경 반사광',
    'clear value groups|분명한 명도군',
    'material gradients|재질별 농담',
    'modeled volumes|입체 모형',
    'spatial separation|공간 분리',
    'concept|개념',
    'flat cutouts|납작한 오려내기'
  ],
  [
    'even light|고른 빛',
    'color coding|색상 구분',
    'precise edges|정밀한 경계',
    'graphic planes|그래픽 평면',
    'ordered hierarchy|정돈된 위계',
    'education|교육',
    'fake labels|가짜 표기'
  ]
]
export const styles = entries.map(([en, ko, x, y], i) => {
  const [lighting, palette, texture, material, composition, use, avoid] = group[
    i >= 60 ? 2 : Math.floor(i / 10)
  ].map((t) => t.split('|') as Pair)
  const oil = /oil painting/i.test(en)
  const description: Pair = [
    en +
      ', ' +
      x +
      ', ' +
      texture[0] +
      (oil ? ', natural brushwork over fine canvas, soft shadow transitions, believable anatomy' : ''),
    ko +
      ', ' +
      y +
      ', ' +
      texture[1] +
      (oil ? ', 섬세한 캔버스 위 자연스러운 붓질과 부드러운 그림자, 자연스러운 신체 비율' : '')
  ]
  return {
    name: [en, ko] as Pair,
    lighting,
    palette,
    texture,
    material,
    composition,
    use,
    avoid,
    description,
    oil
  }
})
