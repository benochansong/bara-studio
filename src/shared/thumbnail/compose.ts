import { type Doc, type L, type Asset, make, uid, document } from './model'
import { copy, templates, rank, recommend } from './catalog'
export const label = (i: number) =>
  String.fromCharCode(65 + (i % 26)) + (i >= 26 ? 1 + Math.floor(i / 26) : '')
export function place(a: Asset): Partial<L> {
  return {
    asset: a.id,
    name: a.name.slice(0, 300),
    w: 1,
    h: 1,
    bounds: a.bounds,
    focus: a.bounds ? { x: a.bounds.x + a.bounds.w / 2, y: a.bounds.y + a.bounds.h / 2 } : { x: 0.5, y: 0.5 }
  }
}
export function compose(
  base: Doc,
  assets: Asset[],
  i = 0,
  template = base.templateId || recommend(base.source),
  useBrand = false,
  custom?: number,
  manualCopy?: string
): Doc {
  const s = base.source,
    t = templates[template - 1],
    b = useBrand || base.brand.locked ? base.brand : t.profile,
    v = base.height > base.width,
    k = t.index,
    idx = t.category,
    top = rank(s)
  const photos = assets.filter((a) => a.id !== b.logo),
    image = photos[i % photos.length],
    subject = image?.bounds
  const layout =
    custom ??
    (b.locked
      ? b.layout
      : i === 1
        ? t.layout === 0
          ? 1
          : 0
        : i === 2
          ? top
            ? 3
            : idx === 6
              ? 1
              : 8
          : i >= 3
            ? (t.layout + 7 * i) % 20
            : t.layout)
  const auto = t.id === recommend(s) && !base.templateId
  const warm = idx === 6 || t.id === 99,
    job = /기술직|산업안전|직업/.test(s.title),
    tech = idx === 3
  const d: Doc = {
    ...base,
    id: uid(),
    brand: b,
    background: b.background,
    templateId: t.id,
    layers: [],
    sourceMediaId: image?.id || '',
    sourceFrame: image?.frame,
    variant: label(i),
    strategy: ['Information', 'Question', 'Comparison'][i] || t.name,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    protected: false
  }
  const add = (type: L['type'], role: string, p: Partial<L>) =>
    d.layers.push(make(type, { name: role, role, ...p }, b))
  function box(name: string, x: number, y: number, w: number, h: number, fill: string, p: Partial<L> = {}) {
    add('shape', name, { shape: 'Rectangle', x, y, w, h, fill, ...p })
  }
  function text(
    name: string,
    value: string,
    x: number,
    y: number,
    w: number,
    h: number,
    fill = b.text,
    p: Partial<L> = {}
  ) {
    if (value.trim())
      add('text', name, {
        x,
        y,
        w,
        h,
        text: value,
        fill,
        weight: warm ? 700 : 900,
        fontSize: 320,
        textStyle: b.style,
        accent: b.accent,
        spacing: warm ? 0 : -2,
        ...p
      })
  }
  const icon = (id: number, x: number, y: number, w: number, h: number, stroke = b.accent) =>
    add('icon', 'Symbol', { icon: id, x, y, w, h, stroke, strokeWidth: 10, outline: true, shadow: 5 })
  const photo = (a: Asset, x: number, y: number, w: number, h: number, opts: Partial<L> = {}) => {
    const prepared = base.layers.find((l) => l.role === 'Media' && l.asset === a.id && !l.locked)
    add('image', 'Subject', {
      ...place(a),
      x,
      y,
      w,
      h,
      ...(prepared
        ? {
            alpha: prepared.alpha,
            correction: prepared.correction,
            crop: prepared.crop,
            stroke: prepared.stroke,
            strokeWidth: prepared.strokeWidth,
            shadow: prepared.shadow
          }
        : {}),
      ...opts
    })
  }
  const candidates = copy(s)
  let title = manualCopy ?? candidates[i % candidates.length]?.main ?? ''
  if (s.hideWinner && s.ranking[0] && title.includes(s.ranking[0]))
    title = title.replaceAll(s.ranking[0], '…')
  if (top && !manualCopy && !s.hideWinner && i === 2)
    title = s.title
      .replace(/TOP\s*\d+/i, '')
      .replace(/에 새롭게 준비할 수 있는/, '')
      .trim()
  if (!manualCopy && /산업안전기사 기계안전/.test(s.title) && !i) title = '산업안전기사\n기계안전 핵심'
  if (!manualCopy && /양자컴퓨팅 산업과 주요 기업/.test(s.title) && !i) title = '양자컴퓨팅\n산업의 변화'
  const n = top ? (b.badge || 'TOP') + ' ' + top : s.series || s.channel,
    accent = b.accent,
    dark = b.background,
    light = b.text
  const tag = (value: string, x: number, y: number, w: number, h: number) => {
    if (!value) return
    box('Badge', x, y, w, h, accent, { shape: 'Rounded Rectangle', radius: k % 2 ? 36 : 10 })
    text('Label', value, x, y, w * 0.89, h * 0.79, dark, {
      font: b.secondaryFont,
      wrap: false,
      textStyle: 'Solid',
      spacing: 0
    })
  }
  const full = [2, 9, 10, 11, 18].includes(layout)
  let left = [0, 5, 7, 12, 17].includes(layout)
  if (auto && subject && !i && !job && !tech) left = subject.x + subject.w / 2 < 0.5
  let x = left ? 0.735 : 0.305
  const symbol = [13, 2, 11, 17, 12, 15, 18, 3, 9, 14][idx]
  const inset = [0.063, 0.048, 0.056, 0.038, 0.072, 0.08, 0.094, 0.061, 0.033, 0.09][idx]
  const accentWidth = [0.64, 0.53, 0.62, 0.56, 0.67, 0.44, 0.48, 0.72, 0.78, 0.52][idx]
  box('Surface', 0.5, 0.5, 1, 1, dark, {
    pattern: warm ? 'Paper' : t.pattern,
    glowColor: accent,
    seed: t.id,
    intensity: 0.17
  })
  if (v) {
    const middle =
        [0.48, 0.505, 0.445, 0.56, 0.46, 0.525, 0.435, 0.515, 0.47, 0.5][k] + [0, -0.035, 0.025][i % 3],
      width = [0.86, 0.91, 0.8, 0.94, 0.85, 0.82, 0.93, 0.84, 0.88, 0.9][k],
      height = [0.41, 0.39, 0.36, 0.43, 0.32, 0.45, 0.42, 0.38, 0.46, 0.35][k]
    if (i % 3 === 2) {
      if (image) photo(image, 0.5, 0.5, 1, 1, { opacity: 0.26, blur: 13 })
      box('Rule', 0.103, 0.465, 0.018, 0.49, accent)
      const big = top ? 'TOP ' + top : s.title.match(/^\d+위/)?.[0] || ''
      text('Number', big, 0.48, 0.328, 0.68, 0.178, accent, {
        font: b.numberFont,
        textStyle: 'Extrude',
        depth: 10,
        side: '#b87816'
      })
      const secondary =
        title.replace(big, '').trim() ||
        s.channel ||
        s.keywords
          .filter((x) => !/[0-9]/.test(x))
          .slice(0, 2)
          .join(' · ')
      text(
        'Headline',
        secondary || (/[가-힣]/.test(s.title) ? '순위 모음' : 'Rankings'),
        0.48,
        0.51,
        0.64,
        0.185,
        light,
        { shadow: 6 }
      )
      tag(s.series || s.channel || s.keywords[0], 0.44, 0.669, 0.53, 0.063)
    } else {
      if (image) {
        photo(image, 0.5, 0.5, 1, 1, { opacity: 0.32, blur: 18 })
        photo(image, 0.47, middle, width, height, {
          stroke: light,
          strokeWidth: i === 1 ? 5 : 0,
          fit: image.height > image.width ? 'contain' : 'cover',
          focus: { x: 0.5, y: 0.5 },
          shadow: 18
        })
      } else icon(symbol, 0.45, middle, 0.42, 0.26)
      const above = i % 3 !== 1,
        ty = above ? middle - height / 2 - 0.106 : middle + height / 2 + 0.09
      box('Band', 0.5, ty, 1, 0.205, dark, { opacity: 0.96 })
      box('Rule', 0.09, ty, 0.012, 0.119, accent)
      text('Headline', title, 0.475, ty, 0.69, 0.13, light, {
        align: 'left',
        highlight: candidates[0]?.highlight || '',
        shadow: 6
      })
      tag(
        s.series || n || s.keywords[0],
        0.31,
        above ? middle + height / 2 + 0.052 : middle - height / 2 - 0.047,
        0.45,
        0.062
      )
    }
  } else if ((layout === 3 && top) || layout === 8 || layout === 7 || layout === 6 || layout === 5) {
    const cols = layout === 8 || layout === 3 ? 3 : 2,
      axis = [0.43, 0.56, 0.5, 0.47, 0.6][k % 5]
    for (let j = 0; j < cols; j++) {
      const w = cols === 2 ? (j ? 1 - axis : axis) : 1 / 3,
        c = cols === 2 ? (j ? 1 - w / 2 : w / 2) : (j + 0.5) / cols
      const a = photos[j % photos.length]
      if (a) photo(a, c, 0.5, w - 0.006, 1, { focus: { x: (j + 0.5) / cols, y: 0.5 }, opacity: 0.54 })
      box('Tint', c, 0.5, w - 0.006, 1, j % 2 ? dark : b.primary, {
        opacity: 0.5,
        pattern: j % 2 ? 'Grid' : 'Light',
        glowColor: accent
      })
      if (!j || j === cols - 1 || layout !== 3)
        icon(
          job ? [9, 11, 10][j] : symbol + j > 19 ? j : symbol + j,
          c,
          0.36 + 0.013 * k,
          0.108 + inset,
          0.2 + inset,
          light
        )
      if (j && cols === 2) box('Divider', axis, 0.5, 0.005, 1, accent, { rotation: layout === 5 ? -8 : 0 })
    }
    if (layout === 3 && top) {
      text('Rank', 'TOP', 0.5, 0.129, 0.25, 0.13, light, { font: b.numberFont, spacing: 10 })
      text('Number', top, 0.5, 0.466, 0.45, 0.535, accent, {
        font: b.numberFont,
        textStyle: 'Extrude',
        depth: 18,
        side: '#c66916',
        shadow: 14,
        fontSize: 512,
        spacing: -10
      })
    } else if (layout === 6) tag('VS', axis, 0.43, 0.14, 0.15)
    else tag(n, 0.5, 0.133, 0.32, 0.105)
    box('Footer', 0.5, 0.836, 1, 0.286, dark, { opacity: 0.94 })
    box('Rule', 0.5, 0.7, 1 - inset * 2, 0.009, accent)
    text('Headline', title, 0.5, 0.832, 0.86, 0.197)
  } else if (full) {
    const pos = [0.8, 0.82, 0.18, 0.74, 0.21, 0.76, 0.24, 0.78, 0.22, 0.69][k],
      ty = layout === 10 ? 0.22 + inset * 0.6 : pos - inset * 0.22
    if (image) photo(image, 0.5, 0.5, 1, 1, { opacity: 0.86 })
    else icon(symbol, 0.49, ty > 0.5 ? 0.325 : 0.68, 0.28, 0.4)
    box('Title plate', 0.5, ty, 1, 0.34, dark, {
      opacity: layout === 11 ? 0.64 : 0.88,
      rotation: layout === 9 ? -3 : 0
    })
    text('Headline', title, 0.5, ty, 0.87, 0.24, light, {
      highlight: candidates[0]?.highlight || '',
      shadow: 12
    })
    tag(n, 0.205, ty > 0.5 ? 0.15 : 0.84, 0.19 + inset, 0.12)
  } else {
    const width = [0.44, 0.47, 0.425, 0.5, 0.38, 0.456, 0.41, 0.53, 0.395, 0.46][k],
      cx = left ? width / 2 : 1 - width / 2
    if (image)
      photo(image, cx, 0.5, width, 1, {
        opacity: job ? 0.66 : 1,
        focus: warm ? { x: 0.29, y: 0.35 } : image.bounds ? place(image).focus : { x: 0.5, y: 0.5 }
      })
    if (layout === 15 && s.numbers.length) {
      const nums = s.numbers
        .slice(0, 5)
        .map(Number)
        .filter((n) => Number.isFinite(n) && n > 0)
      nums.forEach((value, j) => {
        const w = (width * 0.65 * value) / Math.max(...nums),
          y = 0.27 + j * 0.125
        box('Bar', cx - width * 0.41 + w / 2, y, w, 0.064, accent)
        text('Value', String(value), cx + width * 0.345, y, width * 0.16, 0.08, light, { font: b.numberFont })
      })
    } else if (job && idx === 2 && layout !== 14) {
      add('shape', 'Technician', {
        x: cx,
        y: 0.585,
        w: width * 0.94,
        h: 0.83,
        pattern: 'Technician',
        fill: accent,
        stroke: light,
        strokeWidth: 6,
        shadow: 22
      })
    } else if (tech) {
      box('Atom', cx, 0.5, width * 0.98, 0.83, dark, {
        pattern: 'Orbits',
        glowColor: accent,
        intensity: 0.92,
        opacity: 0.95
      })
    } else if (!image || idx === 4) {
      icon(job && idx === 4 ? 11 : symbol, cx, idx === 4 ? 0.25 : 0.5, width * 0.42, width * 0.63)
    }
    x = left ? width + (1 - width) / 2 : (1 - width) / 2
    const w = 1 - width - 0.04 - inset,
      side = left ? width : 1 - width
    box('Spine', side, 0.5, layout === 13 ? 0.038 : 0.007, 1, accent, { rotation: layout === 13 ? 13 : 0 })
    const y = [0.535, 0.54, 0.51, 0.56, 0.47, 0.55, 0.5, 0.52, 0.486, 0.56][k]
    if (warm) {
      box('Rule', x, 0.282, w * 0.9, 0.004, accent)
      text('Channel', n || b.channelName, x, 0.205, w * 0.94, 0.075, accent, { spacing: 6 })
      title = title.replace('습관의 힘', '습관의\n힘').replace('바꾸는 하루', '바꾸는\n하루')
      box('Rule', x, 0.805, w * 0.9, 0.004, accent)
    } else {
      tag(n, x - w * 0.5 + (w * accentWidth) / 2, 0.189, w * accentWidth, 0.123)
      box('Rule', x, 0.831, w, 0.014, accent)
      if (tech)
        text(
          'Detail',
          /주요 기업/.test(s.title) ? '주요 기업' : s.keywords[0] || '',
          x,
          0.904,
          w,
          0.073,
          accent,
          { align: 'left' }
        )
    }
    if (!manualCopy && title === '50대 기술직') title = '50대\n기술직'
    const highlight = warm
      ? '힘'
      : job
        ? /기계안전/.test(title)
          ? '기계안전'
          : '기술직'
        : tech
          ? '양자'
          : candidates[0]?.highlight || ''
    text('Headline', title, x, y, w, warm ? 0.412 : 0.461, light, {
      align: warm ? 'center' : 'left',
      highlight: i === 1 ? '' : highlight,
      shadow: warm ? 3 : 8,
      skew: layout === 13 ? -8 : 0,
      leading: 1.11
    })
  }
  if (idx === 8 && !v) {
    if (k === 3)
      add('shape', 'Arrow', {
        x: 0.53,
        y: 0.68,
        w: 0.18,
        h: 0.13,
        shape: 'Arrow',
        stroke: accent,
        strokeWidth: 17,
        rotation: 12
      })
    if (k === 4)
      add('shape', 'Focus', {
        x: 0.24,
        y: 0.47,
        w: 0.37,
        h: 0.655,
        shape: 'Ring',
        stroke: accent,
        strokeWidth: 14
      })
  }
  if (b.logo && assets.some((a) => a.id === b.logo))
    add('image', 'Logo', {
      asset: b.logo,
      x: 0.87,
      y: 0.096,
      w: 0.14,
      h: 0.095,
      fit: 'contain',
      locked: b.locked
    })
  const keep = base.layers.filter(
    (l) => l.locked || (l.modified && l.role !== 'Media') || l.parent || l.type === 'group'
  )
  const roles = new Set(keep.map((l) => l.role))
  const remaining = keep.slice()
  d.layers = d.layers
    .flatMap((l) => {
      if (!roles.has(l.role)) return [l]
      const index = remaining.findIndex((a) => a.role === l.role)
      return index < 0 ? [] : remaining.splice(index, 1)
    })
    .concat(remaining)
  return document.parse(d)
}
