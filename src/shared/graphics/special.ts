import { element, type GraphicDocument, type Layer } from './model'
export const specialty = [
  ['Modern News', '모던 뉴스', 1],
  ['Classic News', '클래식 뉴스', 2],
  ['Luxury Gold', '럭셔리 골드', 3],
  ['Financial Report', '금융 리포트', 4],
  ['Education', '교육 방송', 5],
  ['Sports', '스포츠', 6],
  ['Cinematic', '시네마틱', 7],
  ['Glass Panel', '반투명 패널', 8],
  ['Vertical Label', '세로 라벨', 9],
  ['Custom Brand', '맞춤 브랜드', 10],
  ['Quote card', '인용 카드', 11],
  ['Question card', '질문 카드', 12],
  ['Answer card', '답변 카드', 13],
  ['Pros and Cons', '장단점 카드', 14],
  ['Comparison', '비교 카드', 15],
  ['Checklist', '체크 카드', 16],
  ['Step by Step', '단계별 카드', 17],
  ['Salary Information', '급여 정보', 18],
  ['Qualification', '자격 정보', 19],
  ['Historical Information', '역사 정보', 20],
  ['Medical Style', '메디컬 설명선', 21],
  ['Double Line', '이중 설명선', 22],
  ['Background Dim', '배경 어둡게', 46],
  ['Glowing Outline', '빛나는 테두리', 44],
  ['Hand Drawn Circle', '손그림 원', 43],
  ['Check Mark', '체크 표시', 41],
  ['Cross Mark', '가위표', 41],
  ['Number Marker', '숫자 마커', 47],
  ['Attention Banner', '주의 배너', 42],
  ['Flash Accent', '한 번 강조', 42],
  ['Corner Reticle', '조준점', 44],
  ['Pointer Trail', '포인터 이동', 45]
] as const
export function customize(d: GraphicDocument, index: number, title: string, ko: boolean) {
  const [name, kr] = specialty[index],
    b = d.brand,
    ls = d.layers,
    p = ls.find((l) => l.role === 'panel')!
  d.name = ko ? kr : name
  d.templateId = 'g' + (101 + index)
  const part = (role: string, params: Partial<Layer>) => element(b, 'shape', { name: role, role, ...params })
  if (index < 10) {
    const top = p.y - p.h / 2
    const tag = part('accent', {
      x: p.x - p.w * 0.31,
      y: top - 0.023,
      w: p.w * 0.32,
      h: 0.043,
      shape: index % 2 ? 'Banner' : 'Rounded Rectangle',
      radius: 6,
      effect: 'Slide Right'
    })
    if (index === 8)
      Object.assign(tag, { x: p.x - p.w / 2 - 0.017, y: p.y, h: p.h, w: 0.026, shape: 'Rectangle' })
    if (index === 6) Object.assign(tag, { x: p.x, y: top, w: p.w * 0.75, h: 0.004 })
    ls.push(tag)
    if (index !== 6 && index !== 8)
      ls.push(
        element(b, 'text', {
          role: 'channel',
          name: 'channel',
          text: b.channelName || b.name,
          x: tag.x,
          y: tag.y,
          w: tag.w * 0.84,
          h: tag.h * 0.93,
          fontSize: 23,
          fill: b.background,
          delay: Math.round(0.22 * d.fps)
        })
      )
    if (index === 2) p.strokeWidth = 4
    if (index === 3)
      ls.push(
        part('accent', {
          shape: 'Custom Path',
          points: [
            { x: 0, y: 1 },
            { x: 0.4, y: 0.1 },
            { x: 0.6, y: 0.8 },
            { x: 1, y: 0 }
          ],
          x: p.x + p.w * 0.38,
          y: top - 0.024,
          w: 0.08,
          h: 0.05,
          outline: true,
          strokeWidth: 3,
          effect: 'Trim Paths'
        })
      )
    if (index === 5) Object.assign(p, { shape: 'Banner', effect: 'Slide Left' })
    if (index === 7) Object.assign(p, { opacity: 0.68, strokeWidth: 2, stroke: b.text })
    if (index === 9 && b.logo)
      ls.push(
        element(b, 'image', {
          x: p.x + p.w * 0.38,
          y: top - 0.03,
          w: 0.07,
          h: 0.05,
          asset: b.logo,
          role: 'logo'
        })
      )
  } else if (index < 20) {
    const glyph = ls.find((l) => l.type === 'icon')!
    glyph.icon = [0, 4, 19, 2, 1, 19, 8, 2, 14, 12][index - 10]
    if (index === 10 || index === 11) {
      glyph.type = 'text'
      glyph.text = index === 10 ? '“' : '?'
      glyph.fontSize = 70
      glyph.effect = 'Pop In'
      glyph.outline = false
    }
    const y = p.y + p.h * 0.39,
      x = p.x + p.w * 0.065
    ls.push(
      part('accent', {
        shape: index === 16 ? 'Arrow' : 'Line',
        x,
        y,
        w: p.w * 0.62,
        h: 0.02,
        effect: 'Trim Paths',
        strokeWidth: 3,
        outline: true
      })
    )
    if (index === 13 || index === 14)
      ls.push(part('accent', { shape: 'Diamond', x, y, w: 0.014, h: 0.025, effect: 'Rotation Reveal' }))
    if (index === 15 || index === 16)
      ls.push(
        part('accent', {
          shape: 'Circle',
          x: x - p.w * 0.24,
          y,
          w: 0.012,
          h: 0.022,
          repeat: 4,
          dx: p.w * 0.16,
          effect: 'Scale Up'
        })
      )
    if (index === 17) {
      const text = ls.find((l) => l.role === 'title')!
      text.font = b.numberFont
      text.effect = 'Character Reveal'
    }
    if (index === 19)
      ls.push(
        part('accent', {
          shape: 'Line',
          x,
          y,
          w: 0.004,
          h: 0.035,
          rotation: 90,
          repeat: 5,
          dx: 0.017,
          strokeWidth: 4,
          outline: true
        })
      )
  } else if (index < 22) {
    d.route = index === 20 ? 'Curve' : 'Double'
    ls.push(
      part('target', {
        ...d.target,
        shape: index === 20 ? 'Line' : 'Diamond',
        w: 0.06,
        h: 0.094,
        outline: true,
        strokeWidth: 4,
        effect: 'Rotation Reveal',
        rotation: index === 20 ? 90 : 45
      })
    )
  } else {
    const v = ls[0]
    switch (index) {
      case 22:
        Object.assign(v, { w: 0.65, h: 0.53, opacity: 0.65 })
        break
      case 23:
        Object.assign(v, { shape: 'Rounded Rectangle', shadow: 40, strokeWidth: 9, effect: 'Outline Pulse' })
        break
      case 24:
        Object.assign(v, {
          shape: 'Custom Path',
          points: Array.from({ length: 90 }, (_, j) => ({
            x: 0.49 + 0.49 * Math.cos(j * 0.076) + j * 0.0004,
            y: 0.5 + 0.48 * Math.sin(j * 0.076) + 0.02 * Math.cos(j * 0.19)
          })),
          effect: 'Trim Paths'
        })
        break
      case 25:
      case 26: {
        Object.assign(v, {
          shape: 'Custom Path',
          points:
            index === 25
              ? [
                  { x: 0, y: 0.5 },
                  { x: 0.3, y: 1 },
                  { x: 1, y: 0 }
                ]
              : [
                  { x: 0, y: 0 },
                  { x: 1, y: 1 }
                ],
          w: 0.105,
          h: 0.15,
          strokeWidth: 12
        })
        if (index === 26)
          ls.push({
            ...part('target', {
              ...v,
              points: [
                { x: 0, y: 1 },
                { x: 1, y: 0 }
              ],
              delay: 8
            }),
            id: v.id + '-b'
          })
        break
      }
      case 27:
      case 28: {
        if (index === 28) Object.assign(v, { shape: 'Ribbon', w: 0.66, h: 0.17, opacity: 1 })
        ls.push(
          element(b, 'text', {
            role: 'title',
            name: 'title',
            text: title || d.name,
            x: v.x,
            y: v.y,
            w: v.w * 0.82,
            h: v.h * 0.82,
            fontSize: 66,
            fill: index === 28 ? b.background : b.text
          })
        )
        break
      }
      case 29:
        Object.assign(v, { effect: 'Scale Down', opacity: 0.32, w: 0.6, h: 0.12 })
        break
      case 30:
        Object.assign(v, { shape: 'Target Marker', rotation: 45, effect: 'Outline Pulse' })
        break
      case 31:
        Object.assign(v, {
          shape: 'Pointer',
          effect: 'Path Follow',
          points: [
            { x: 0.24, y: 0.34 },
            { x: 0.5, y: 0.5 }
          ],
          w: 0.053,
          h: 0.09,
          outline: false
        })
        break
    }
  }
  return d
}
