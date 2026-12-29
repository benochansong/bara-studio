import { active, type Project } from './project'
import { emptyBook, makeCue } from './subtitles/model'
import { titleClip } from './titles/plan'
import { template } from './titles/templates'

export const starterNames = ['report60', 'news60', 'lesson60', 'children60', 'model60'] as const
export const examples = ['Welcome', 'News', 'Cinematic', 'Education', 'Studio3D', 'Shorts'] as const
export type ExampleId = (typeof examples)[number]
export function starter(p: Project, id: string, ko: boolean) {
  const s = active(p),
    fps = p.settings.frameRate.num / p.settings.frameRate.den
  const label = (en: string, k: string) => (ko ? k : en)
  const track = (key: string) => s.tracks.find((t) => t.id === key)!
  const text = (start: number, len: number, style: number, value: string) => {
    const face = template(style, value, fps)
    track('V4').clips.push(
      titleClip(
        face,
        'V4',
        Math.round(start * fps),
        Math.round((start + len) * fps) - Math.round(start * fps)
      )
    )
    return face
  }
  if (!starterNames.some((k) => k === id)) return p
  track('A1').name = label('Narration', '내레이션')
  const book = emptyBook(s),
    t = book.tracks[0]
  t.languageCode = ko ? 'ko' : 'en'
  s.captions = book
  if (id === 'news60') {
    track('V1').name = label('Charts', '차트')
    text(0, 3, 21, label('Industry report', '산업 리포트'))
    const counter = text(3, 4, 24, label('Sample index', '가상 지수'))
    if (counter.design.counter) counter.design.counter.to = '100'
    text(7, 4, 41, label('Presenter', '진행자'))
  } else if (id === 'lesson60') {
    track('V2').name = label('Highlights', '강조 표시')
    const steps = [label('Observe', '관찰하기'), label('Compare', '비교하기'), label('Explain', '설명하기')]
    steps.forEach((title, i) => {
      text(i * 5, 3, 9, String(i + 1) + '   ' + title)
      t.cues.push(makeCue(t.id, title, i * 150, (i + 1) * 150))
    })
  } else if (id === 'children60') {
    track('V2').name = label('Character', '캐릭터')
    track('V3').name = label('Animation', '애니메이션')
    text(0, 4, 11, 'Hello, sunshine!').color = '#ffe278'
    t.languageCode = 'en'
    t.cues.push(makeCue(t.id, 'Let’s explore together!', 0, 120))
  } else if (id === 'model60') {
    track('V1').name = label('Simulation · Camera A', '시뮬레이션 · 카메라 A')
    track('V2').name = label('Camera B', '카메라 B')
    track('V3').name = label('Annotations', '설명 그래픽')
    text(0, 4, 29, label('Mechanism', '작동 원리'))
  }
  return p
}
