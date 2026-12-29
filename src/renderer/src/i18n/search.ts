import { translations } from './index'
const groups = [
  'opacity 불투명도',
  'scale 크기 배율',
  'rotation rotate 회전',
  'keyframe 키프레임 animation 애니메이션',
  'transition 전환효과 트랜지션',
  'subtitle captions 자막',
  'rendering render 렌더링 내보내기 export',
  'language 언어 지역 region langRegion 한국어 영어 대본 내레이션 날짜 시간 숫자 자막',
  'recovery 백업 복구 자동저장 autosave',
  'performance 성능 캐시 cache',
  'general 일반 기본',
  'shortcuts keyboard 키보드 단축키',
  'transform 변형',
  'playhead 재생헤드',
  'audio 소리 음성 오디오',
  'motion 모션',
  'effects 효과',
  'template 템플릿 서식',
  'director ai디렉터',
  'script 대본',
  'research 자료조사',
  'storyboard 스토리보드',
  'thumbnail 썸네일',
  'production 제작',
  'image 이미지 imageGen 이미지생성',
  'visualPrompts 이미지프롬프트',
  'writer 대본 script',
  'library 프롬프트라이브러리',
  'models 모델',
  'play 실험실',
  'cloud 클라우드',
  'local 로컬',
  'voice 음성',
  'video 영상',
  'fade 페이드',
  'wipe 와이프',
  'dissolve 디졸브',
  'zoom 확대',
  'slide 슬라이드',
  'blur 흐림 블러',
  'color 색상'
]
const norm = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s_-]+/gu, '')
const aliases = groups.map((g) => g.split(' ').map(norm))
export function matches(query: string, ...fields: string[]) {
  const q = norm(query)
  if (!q) return true
  const text = fields
    .flatMap((k) => [
      k,
      ...Object.values(translations).map((dict) =>
        Object.hasOwn(dict, k) ? dict[k as keyof typeof dict] : ''
      )
    ])
    .map(norm)
  return (
    text.some((x) => x.includes(q)) ||
    aliases.some(
      (group) =>
        group.some((word) => word.includes(q)) && group.some((word) => text.some((x) => x.includes(word)))
    )
  )
}
