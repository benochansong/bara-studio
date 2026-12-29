import { customize, specialty } from './special'
import { categories, type BrandGraphicProfile, type GraphicDocument, type Layer, element, uid } from './model'
import type { Brand } from '../titles/model'
const en = [
  'Modern Interview',
  'Classic Broadcast',
  'Professional Name',
  'Minimal Name',
  'Corporate Title',
  'Dark Interview',
  'Technology Profile',
  'Documentary Profile',
  'Industrial Expert',
  'Soft Introduction',
  'Basic Fact',
  'Important Point',
  'Key Summary',
  'Definition',
  'Career Profile',
  'Technology Detail',
  'Warning Information',
  'Educational Tip',
  'Source Reference',
  'Quick Explanation',
  'Straight Line',
  'Elbow Line',
  'Circle Pointer',
  'Engineering Label',
  'Precision Target',
  'Product Feature',
  'Technical Detail',
  'Numbered Pointer',
  'Highlight Connector',
  'Magnifier Label',
  'Main Opening',
  'Chapter Opening',
  'Section Title',
  'Large Statement',
  'Documentary Title',
  'Bold Introduction',
  'Cinematic Header',
  'Breaking Topic',
  'Question Title',
  'Final Message',
  'Underline',
  'Marker',
  'Highlight Circle',
  'Focus Box',
  'Direction Arrow',
  'Spotlight',
  'Pulse Ring',
  'Animated Bracket',
  'Magnifying Glass',
  'Detail Zoom',
  'Before After',
  'Left Right',
  'Advantages Disadvantages',
  'Two Column',
  'Three Column',
  'Choice A B',
  'Split Comparison',
  'Feature Comparison',
  'Differences',
  'Summary Comparison',
  'Step One',
  'Step Sequence',
  'Horizontal Process',
  'Vertical Process',
  'Arrow Flow',
  'Connected Nodes',
  'Checklist',
  'Task Progress',
  'Procedure',
  'Milestone',
  'Minimal Quote',
  'Emotional Quote',
  'Classic Quote',
  'Bold Quote',
  'Center Quote',
  'Side Quote',
  'Paper Quote',
  'Warm Quote',
  'Inspirational Message',
  'Closing Wisdom',
  'News Banner',
  'Topic Banner',
  'Scrolling Ticker',
  'Location Marker',
  'Time Indicator',
  'Source Label',
  'Alert Banner',
  'Category Badge',
  'Live Style Label',
  'Information Strip',
  'Subscribe Reminder',
  'Like Reminder',
  'Comment Reminder',
  'Next Topic',
  'Previous Topic',
  'Key Takeaway',
  'Related Content',
  'Chapter Progress',
  'End Screen Guide',
  'Channel Identity'
]
const ko =
  `모던 인터뷰|클래식 방송|전문가 이름|미니멀 이름|기업 소개|다크 인터뷰|기술 프로필|다큐 프로필|산업 전문가|부드러운 소개
기본 정보|중요 포인트|핵심 요약|정의|직업 소개|기술 상세|경고 정보|학습 팁|출처 표시|빠른 설명
직선 연결|꺾은선 연결|원형 포인터|공학 라벨|정밀 타깃|제품 기능|기술 상세선|번호 포인터|강조 연결|확대 라벨
메인 오프닝|장 시작|섹션 제목|큰 문장|다큐 제목|강렬한 소개|시네마틱 헤더|속보 주제|질문 제목|마지막 메시지
밑줄|형광 마커|원형 강조|초점 상자|방향 화살표|스포트라이트|펄스 링|움직이는 괄호|확대경|세부 확대
전과 후|좌우 비교|장점과 단점|두 열|세 열|선택 A B|분할 비교|기능 비교|차이점|비교 요약
첫 단계|단계 순서|가로 절차|세로 절차|화살표 흐름|연결된 지점|체크리스트|작업 진행|절차|이정표
미니멀 인용|감성 인용|고전 인용|굵은 인용|가운데 인용|측면 인용|종이 인용|따뜻한 인용|영감 메시지|마무리 문장
뉴스 배너|주제 배너|흐르는 띠|장소 표시|시간 표시|출처 라벨|알림 배너|분류 배지|라이브 라벨|정보 띠
구독 안내|좋아요 안내|댓글 안내|다음 주제|이전 주제|핵심 정리|관련 콘텐츠|챕터 진행|종료 화면 안내|채널 아이덴티티`
    .replaceAll('\n', '|')
    .split('|')
const presets = [
  ['BARA Professional', '바라 프로페셔널', '101c30', 'eef6ff', '4cdbc5', 'Fade In'],
  ['Modern News', '모던 뉴스', '102e65', 'ffffff', 'f55b44', 'Slide Right'],
  ['Economic Analysis', '경제 분석', '142743', 'ffffff', '72d4fc', 'Mask Reveal'],
  ['Technology Blue', '테크 블루', '0a1833', 'f0faff', '43baff', 'Slide Up'],
  ['Industrial Safety', '산업 안전', '182437', 'ffffff', 'ffbb39', 'Slide Left'],
  ['Minimal Documentary', '미니멀 다큐', '191e26', 'fff8ed', 'e3cba2', 'Fade In'],
  ['Educational Clean', '교육', 'f4f9ff', '112d44', '1477a7', 'Scale Up'],
  ['Motivational Warm', '균형잡힌 성장', 'fff6df', '503422', 'ae7825', 'Fade In'],
  ['Luxury Dark', '럭셔리 다크', '171518', 'fff7de', 'ebc871', 'Gradient Sweep'],
  ['Creative Colorful', '크리에이티브', '311768', 'ffffff', 'ff86ab', 'Elastic'],
  ['Science Future', '미래 과학', '041428', 'ddf6ff', '5df1fd', 'Rotation Reveal'],
  ['YouTube Shorts', '세로 쇼츠', '141321', 'ffffff', 'f8e453', 'Pop In']
] as const
export const brandNames = presets.map((a) => a[1])
export const brands: BrandGraphicProfile[] = presets.map(([name, channelName, b, t, a, animation], i) => ({
  name,
  channelName,
  id: 'brand-' + i,
  background: '#' + b,
  text: '#' + t,
  primary: '#' + b,
  secondary: '#' + t,
  accent: '#' + a,
  font: 'Malgun Gothic',
  secondaryFont: 'Malgun Gothic',
  numberFont: 'Segoe UI',
  radius: [1, 2, 4].includes(i) ? 2 : 18,
  shadow: 12,
  strokeWidth: 3,
  iconStyle: 'Outline',
  intensity: i === 7 ? 0.34 : 0.86,
  animation,
  lower: 'g1',
  card: 'g11',
  callout: 'g22'
}))
export function fromKit(b: Brand): BrandGraphicProfile {
  return {
    ...brands[0],
    id: b.id,
    name: b.name,
    channelName: b.name,
    font: b.font,
    secondaryFont: b.secondaryFont,
    numberFont: b.numberFont,
    logo: b.logo,
    primary: b.primary,
    accent: b.accent,
    secondary: b.secondary,
    background: b.background
  }
}
const basics = en.map((name, i) => ({
  id: 'g' + (i + 1),
  schemaVersion: 1 as const,
  category: categories[Math.floor(i / 10)],
  name,
  ko: ko[i],
  seconds: [5, 6, 5, 4, 3, 7, 7, 6, 5, 4][Math.floor(i / 10)],
  aspects: ['16:9', '9:16', '1:1', '4:5', '21:9', '4:3', 'custom'],
  fields: ['title', 'detail', 'accent', 'background'],
  effect: (
    [
      'Slide Right',
      'Mask Reveal',
      'Slide Up',
      'Fade In',
      'Pop In',
      'Slide Left',
      'Scale Down',
      'Gradient Sweep',
      'Slide Down',
      'Elastic'
    ] as const
  )[i % 10]
}))
export const library = [
  ...basics,
  ...specialty.map(([name, ko, base], i) => ({ ...basics[base - 1], name, ko, id: 'g' + (i + 101) }))
]
type Seed = {
  projectId: string
  sequenceId: string
  sceneId: string
  clipId: string
  width: number
  height: number
  fps: number
  startFrame: number
  endFrame: number
  sourceRevision: string
}
export function compose(
  seed: Seed,
  key: string,
  b: BrandGraphicProfile,
  title: string,
  detail = '',
  ko = true
) {
  const t = library.find((t) => t.id === key) ?? library[0],
    extra = library.indexOf(t) - 100,
    i = (extra >= 0 ? specialty[extra][2] - 1 : library.indexOf(t)) % 10,
    cat = t.category,
    layers: Layer[] = [],
    now = new Date().toISOString()
  const d: GraphicDocument = {
    ...seed,
    id: uid(),
    schemaVersion: 1,
    name: ko ? t.ko : t.name,
    offset: 0,
    layers,
    brand: b,
    templateId: t.id,
    templateVersion: 1,
    dataBindings: [],
    createdAt: now,
    updatedAt: now,
    entry: Math.round(seed.fps * 0.7),
    exit: Math.round(seed.fps * 0.38),
    reduce: false,
    target: { x: 0.36, y: 0.52 },
    loss: 'Hold',
    route: i === 0 ? 'Straight' : i === 5 ? 'Curve' : i === 6 ? 'Double' : 'Elbow',
    padding: 30,
    locked: false,
    timeLocked: false,
    sync: 'Manual',
    estimated: false
  }
  const tall = seed.width < seed.height,
    scale = tall ? 1.15 : 1,
    sec = (n: number) => Math.round(seed.fps * n)
  const add = (
    type: Layer['type'],
    role: string,
    x: number,
    y: number,
    w: number,
    h: number,
    o: Partial<Layer> = {}
  ) => {
    const l = element(b, type, { name: role, role, x, y, w, h, effect: t.effect, ...o })
    layers.push(l)
    return l
  }
  function panel(x: number, y: number, w: number, h: number, shape: Layer['shape'] = 'Rounded Rectangle') {
    return add('shape', 'panel', x, y, w, h, { fill: b.background, shadow: b.shadow, opacity: 0.97, shape })
  }
  function rule(x: number, y: number, w: number, h: number) {
    return add('shape', 'accent', x, y, w, h, { shape: 'Rectangle', effect: 'Mask Reveal' })
  }
  function label(
    text: string,
    x: number,
    y: number,
    w: number,
    h: number,
    fontSize: number,
    role = 'title',
    align: Layer['align'] = 'center'
  ) {
    return add('text', role, x, y, w, h, {
      text,
      fontSize: fontSize * scale,
      weight: role === 'detail' ? 400 : 700,
      font: role === 'detail' ? b.secondaryFont : b.font,
      align,
      delay: sec(role === 'detail' ? 0.25 : 0.13),
      effect: b.animation
    })
  }
  function icon(x: number, y: number, size: number, j: number) {
    return add('icon', 'icon', x, y, size, (size * seed.width) / seed.height, {
      icon: j,
      effect: 'Trim Paths',
      strokeWidth: 5
    })
  }
  const a = title || (ko ? t.ko : t.name)
  switch (cat) {
    case 'Lower Third':
    case 'Information':
    case 'Callout': {
      const card = cat === 'Information',
        call = cat === 'Callout',
        showIcon = card || [2, 4, 6, 8].includes(i),
        right = [2, 5, 7].includes(i)
      const w = tall
          ? 0.82
          : call
            ? 0.33
            : card
              ? 0.39
              : Math.min(
                  0.78,
                  Math.max(
                    0.36,
                    0.13 + Math.max(Array.from(a).length * 0.031, Array.from(detail).length * 0.017)
                  )
                ),
        h = tall ? (card ? 0.23 : 0.155) : card ? 0.31 : call ? 0.166 : 0.163
      const x = tall ? 0.5 : call ? 0.73 : card ? (right ? 0.3 : 0.7) : right ? 0.92 - w / 2 : 0.08 + w / 2,
        y = tall
          ? call
            ? 0.22
            : card
              ? 0.32
              : 0.71
          : call
            ? 0.29
            : card
              ? 0.36
              : [1, 9].includes(i)
                ? 0.68
                : 0.76
      if (call) {
        const space: Layer['space'] = 'screen'
        add('line', 'connector', x - w * 0.38, y, w * 0.2, 0.02, {
          space,
          effect: 'Trim Paths',
          delay: sec(0.15),
          strokeWidth: i === 3 ? 5 : 3,
          dash: i === 8 ? [10, 5] : []
        })
        add('shape', 'target', d.target.x, d.target.y, 0.035, 0.065, {
          shape: i === 4 ? 'Target Marker' : i === 3 ? 'Focus Box' : 'Ring',
          space,
          outline: true,
          strokeWidth: 5,
          effect: 'Pop In'
        })
        if (i === 2 || i === 4)
          add('shape', 'target', d.target.x, d.target.y, 0.06, 0.11, {
            outline: true,
            strokeWidth: 2,
            shape: 'Ring',
            effect: 'Outline Pulse'
          })
        if (i === 9) add('lens', 'lens', x, y + h + 0.04, 0.15, 0.266, { mask: 'Ellipse', strokeWidth: 4 })
      }
      const bg = panel(
        x,
        y,
        w,
        h,
        !call && i === 1 ? 'Banner' : i === 8 ? 'Label' : i === 3 ? 'Rectangle' : 'Rounded Rectangle'
      )
      if (i === 3) bg.opacity = 0.8
      if ([5, 9].includes(i))
        bg.gradient =
          b.primary === b.background
            ? '#' +
              [1, 3, 5]
                .map((j) =>
                  Math.round(
                    parseInt(b.background.slice(j, j + 2), 16) * 0.8 +
                      parseInt(b.accent.slice(j, j + 2), 16) * 0.2
                  )
                    .toString(16)
                    .padStart(2, '0')
                )
                .join('')
            : b.primary
      if (i === 6 || i === 4) bg.strokeWidth = b.strokeWidth
      if (call) bg.delay = sec(0.3)
      if ([1, 4, 5, 7].includes(i)) rule(x, y + (i === 1 || i === 7 ? -1 : 1) * h * 0.49, w * 0.91, 0.006)
      else if (i !== 3) rule(x - w * 0.49, y, 0.006, h * 0.83)
      const pad = Math.min(w * 0.12, b.radius / seed.width + 0.018),
        extra = showIcon ? w * 0.17 : 0
      if (showIcon)
        icon(
          x - w * 0.39,
          y,
          tall ? 0.081 : 0.043,
          card ? [19, 4, 5, 12, 13, 3, 11, 12, 14, 17][i] : [0, 3, 18, 0, 0, 0, 3, 0, 7, 0][i]
        )
      const tx = x + extra / 2,
        tw = w - pad * 2 - extra
      const main = label(
        a,
        tx,
        y - (detail ? h * 0.15 : 0),
        tw,
        h * (detail ? 0.44 : 0.78),
        card ? 56 : call ? 42 : 54,
        'title',
        i === 3 ? 'center' : 'left'
      )
      if (call) main.delay = sec(0.44)
      if (detail) {
        const second = label(detail, tx, y + h * 0.215, tw, h * 0.34, card ? 34 : 29, 'detail', 'left')
        if (call) second.delay = sec(0.58)
      }
      if (call && i === 7) icon(x + w * 0.42, y - h * 0.5, 0.029, 14)
      if (card && [1, 2, 6].includes(i)) rule(x + w * 0.34, y - h * 0.45, w * 0.18, 0.012)
      break
    }
    case 'Highlight': {
      const sh = (
        [
          'Line',
          'Highlight Box',
          'Ellipse',
          'Focus Box',
          'Arrow',
          'Circle',
          'Ring',
          'Bracket',
          'Circle',
          'Rectangle'
        ] as const
      )[i]
      const v = add(
        i > 7 ? 'lens' : i === 5 ? 'spotlight' : 'shape',
        i > 7 ? 'lens' : 'target',
        0.5,
        0.5,
        i === 6 ? 0.16 : 0.3,
        i === 0 ? 0.04 : 0.25,
        {
          shape: sh,
          outline: i !== 1,
          strokeWidth: i === 1 ? 0 : 7,
          effect: i === 6 ? 'Outline Pulse' : i >= 5 ? 'Pop In' : 'Trim Paths',
          opacity: i === 1 ? 0.5 : 1,
          mask: i === 8 ? 'Ellipse' : 'None'
        }
      )
      if (i === 1) {
        v.shape = 'Rounded Rectangle'
        v.effect = 'Mask Reveal'
      }
      if (i < 8) d.target = { x: 0.5, y: i === 0 ? 0.6 : 0.5 }
      break
    }
    case 'Title':
    case 'Quote': {
      const quote = cat === 'Quote',
        cx = tall ? 0.5 : [2, 5].includes(i) ? 0.395 : 0.5,
        cy = i === 9 ? 0.62 : i === 1 ? 0.38 : 0.5,
        w = tall ? 0.82 : cx === 0.5 ? 0.78 : 0.62
      if ((quote && i !== 0) || [1, 7].includes(i))
        panel(cx, cy, w, 0.32, i === 3 ? 'Banner' : 'Rounded Rectangle')
      else if (!quote) {
        const v = panel(cx, cy, w, 0.25)
        v.opacity = 0.68
        v.radius = 0
      }
      if (quote && i !== 4)
        label(i === 2 ? '❝' : '“', cx - w * 0.43, cy - 0.09, 0.078, 0.12, 102, 'quote').fill = b.accent
      if (i % 3 === 0) rule(cx, cy + 0.115, w * (i === 3 ? 0.92 : 0.35), 0.008)
      if (i % 3 === 1) rule(cx - w * 0.48, cy, 0.006, 0.22)
      if (i === 6 || i === 8) rule(cx, cy - 0.128, w * 0.75, 0.004)
      const v = label(
        a,
        cx,
        cy - (detail ? 0.027 : 0),
        w * 0.84,
        0.16,
        [3, 5].includes(i) ? 84 : quote ? 54 : 68,
        'title',
        i === 5 ? 'left' : 'center'
      )
      v.effect = (
        [
          'Word Reveal',
          'Drop In',
          'Slide Right',
          'Impact Text',
          'Fade In',
          'Tracking Expansion',
          'Blur Reveal',
          'Staggered Words',
          'Highlight Sweep',
          'Character Reveal'
        ] as const
      )[i]
      v.unit = i === 9 ? 'Grapheme' : 'Word'
      if (detail) label(detail, cx, cy + 0.088, w * 0.82, 0.07, 30, 'detail')
      break
    }
    case 'Comparison':
    case 'Process': {
      const process = cat === 'Process',
        vertical = tall || (process ? [3, 6, 8].includes(i) : [0, 7, 9].includes(i)),
        items = [a, ...detail.split('|')].slice(0, process ? 6 : i === 4 ? 3 : 2)
      if (!detail) items.splice(1)
      const count = items.length
      items.forEach((s, j) => {
        const x = vertical ? 0.5 : 0.1 + (0.8 * (j + 0.5)) / count,
          y = vertical ? 0.5 + 0.58 * ((j + 0.5) / count - 0.5) : 0.5,
          w = vertical ? 0.77 : 0.76 / count,
          h = vertical ? 0.52 / count : 0.25
        const p = panel(
          x,
          y,
          w,
          h,
          process && i === 4 ? 'Label' : i === 6 ? 'Banner' : i === 5 ? 'Badge' : 'Rounded Rectangle'
        )
        p.delay = sec(j * 0.15)
        p.strokeWidth = i % 2 ? 3 : 0
        if (process && i === 6) icon(x - w * 0.42, y, 0.036, 19)
        else if (process)
          label(String(j + 1).padStart(2, '0'), x - w * 0.35, y, w * 0.2, h * 0.55, 40, 'index').fill =
            b.accent
        else rule(x, y - h * 0.45, w * (i === 2 ? 0.8 : 0.29), 0.009)
        const v = label(
          s,
          x + (process ? w * 0.09 : 0),
          y,
          w * (process ? 0.65 : 0.88),
          h * 0.7,
          46,
          j ? 'detail' : 'title'
        )
        v.delay = sec(j * 0.15 + 0.13)
        v.effect = t.effect
        if (process && i === 7) rule(x, y + h * 0.43, w * 0.9, 0.009)
        if (!vertical && j && [2, 4, 5].includes(i))
          add('shape', 'link', x - 0.4 / count, y, 0.04, 0.04, {
            shape: 'Arrow',
            effect: 'Trim Paths',
            strokeWidth: 4,
            outline: true
          })
      })
      break
    }
    default: {
      const social = cat === 'YouTube',
        wide = !social && [0, 1, 2, 6, 9].includes(i),
        w = tall ? 0.8 : wide ? 0.86 : i === 8 ? 0.43 : 0.32,
        x = wide || tall ? 0.5 : i % 2 ? 0.26 : 0.74,
        y = social ? 0.71 : [2, 5, 9].includes(i) ? 0.78 : 0.15
      const p = panel(x, y, w, 0.107, i === 6 ? 'Ribbon' : i === 3 ? 'Label' : 'Rounded Rectangle')
      if (i === 8 || i === 4) p.strokeWidth = 3
      if (social || !wide) icon(x - w * 0.38, y, tall ? 0.064 : 0.035, [5, 18, 0, 8, 17, 14, 11, 3, 4, 19][i])
      const v = label(a, x + (social || !wide ? w * 0.07 : 0), y, w * (wide ? 0.92 : 0.67), 0.09, 39)
      v.effect = i === 2 && !social ? 'Ticker' : t.effect
      if (wide || i === 7 || i === 9) rule(x, y + 0.052, w, 0.007)
      if (social && i === 7) {
        const bar = rule(x, y + 0.052, w, 0.009)
        bar.effect = 'Mask Reveal'
        d.entry = Math.max(1, d.endFrame - d.startFrame - d.exit)
      }
      break
    }
  }
  return extra < 0 ? d : customize(d, extra, title, ko)
}
export function applyBrand(d: GraphicDocument, b: BrandGraphicProfile) {
  return {
    ...d,
    brand: b,
    layers: d.layers.map((l) => {
      if (l.locked) return l
      const next = { ...l }
      if (l.role === 'channel' && !l.overrides.includes('text')) next.text = b.channelName || b.name
      for (const k of ['fill', 'stroke', 'gradient'] as const)
        if (!l.overrides.includes(k))
          for (const token of ['text', 'accent', 'background', 'primary', 'secondary'] as const)
            if (l[k] === d.brand[token]) {
              next[k] = b[token]
              break
            }
      if (!l.overrides.includes('font')) next.font = l.role === 'detail' ? b.secondaryFont : b.font
      if (l.radius === d.brand.radius && !l.overrides.includes('radius')) next.radius = b.radius
      if (l.effect === d.brand.animation && !l.overrides.includes('effect')) next.effect = b.animation
      if (l.shadow === d.brand.shadow && !l.overrides.includes('shadow')) next.shadow = b.shadow
      if (l.role === 'logo' && !l.overrides.includes('asset')) next.asset = b.logo
      return next
    })
  }
}
