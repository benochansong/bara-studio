import { uid, type Settings, type Chapter, type Doc, type Paragraph, type Sentence } from './model'
import type { Plan, Passage } from './outputs'
import { sentences } from '../korean/segment'

export const sentence = (text: string): Sentence => ({
  id: uid(),
  text,
  revision: 0,
  locked: false,
  pause: 0,
  emphasis: false,
  parents: [],
  sources: [],
  notes: '',
  review: 'unverified',
  stale: false
})
export function paragraph(text: string, s: Settings, art?: Passage): Paragraph {
  const parts = sentences(text)
    .map((x) => x.trim())
    .filter(Boolean)
  if (!parts.length) throw Error('invalid')
  const ko = s.language === 'ko',
    doc = s.content === 'Documentary',
    short = s.content === 'Shorts'
  return {
    id: uid(),
    original: text,
    locked: false,
    sentences: parts.map(sentence),
    clips: [],
    assets: [],
    cues: [],
    direction: {
      type: doc ? 'Footage' : short ? 'Text' : s.content === 'Ranking' ? 'Table' : 'Stock',
      visual: art?.visual ?? '',
      search: art?.search ?? '',
      english: art?.english ?? '',
      real: doc,
      camera: short
        ? ko
          ? '세로 구도 · 강조 자막'
          : 'Vertical · emphasized captions'
        : doc
          ? ko
            ? '천천히 전진'
            : 'Slow push in'
          : ko
            ? '고정'
            : 'Static',
      transition: short ? (ko ? '빠른 컷' : 'Quick cut') : ko ? '컷' : 'Cut',
      sound: doc ? (ko ? '현장 환경음' : 'Location ambience') : ''
    }
  }
}
export const prose = (p: Paragraph) => p.sentences.map((s) => s.text).join(' ')
export const body = (c: Chapter) => c.paragraphs.map(prose).join('\n\n')
export const protectedText = (c: Chapter) =>
  c.locked || c.paragraphs.some((p) => p.locked || p.sentences.some((v) => v.locked))
export const complete = (d: Doc) =>
  d.chapters.length > 0 &&
  d.chapters.every(
    (c) =>
      c.paragraphs.length >= c.parts && c.paragraphs.every((p) => p.sentences.every((v) => v.text.trim()))
  )
export const names = (s: Settings) =>
  s.items
    .split(/[,|\n]+/)
    .map((x) => x.trim())
    .filter(Boolean)
export function count(s: Settings) {
  return (
    names(s).length ||
    s.count ||
    (s.content === 'Ranking'
      ? 5
      : s.content === 'Shorts'
        ? Math.ceil(s.target / 60)
        : Math.max(1, Math.min(20, Math.round(s.target / 130))))
  )
}
export function allocate(chapters: Chapter[], s: Settings, keep?: string): Chapter[] {
  const flex = chapters.filter((c) => !(c.fixed || c.locked || c.id === keep))
  const spare = s.target - chapters.reduce((n, c) => n + (flex.includes(c) ? 1 : c.target), 0)
  if (spare < 0 || (!flex.length && spare)) throw Error('duration')
  if (!flex.length) return chapters
  const weight = (c: Chapter) =>
    s.distribution === 'equal' ? 1 : s.distribution === 'custom' ? c.target : c.weight
  // Keep rounding boundaries stable on a round trip if every lock matches the full allocation.
  if (flex.length < chapters.length && s.distribution !== 'custom') {
    const baseline = allocate(
      chapters.map((c) => ({ ...c, fixed: false, locked: false })),
      s
    )
    if (chapters.every((c, i) => flex.includes(c) || c.target === baseline[i].target))
      return chapters.map((c, i) => (flex.includes(c) ? baseline[i] : c))
  }
  const total = flex.reduce((a, c) => a + weight(c), 0)
  let sum = 0,
    used = 0
  return chapters.map((c) => {
    if (!flex.includes(c)) return c
    sum += weight(c)
    const end = Math.round((spare * sum) / total),
      target = 1 + end - used
    used = end
    return { ...c, target, parts: c.paragraphs.length ? c.parts : Math.ceil(target / 64) }
  })
}
export function chapter(title: string, role: Chapter['role'] = 'body', weight = 1): Chapter {
  return {
    id: uid(),
    role,
    title,
    weight,
    target: 1,
    purpose: '',
    message: '',
    keywords: '',
    visual: '',
    check: '',
    fixed: false,
    locked: false,
    parts: 1,
    paragraphs: []
  }
}
export function outline(d: Doc, plan: Plan, selectedHook = d.hooks[0]) {
  const s = d.settings,
    ko = s.language === 'ko',
    items = names(s),
    n = count(s)
  if (
    !s.topic.trim() ||
    n > 30 ||
    plan.chapters.length !== n ||
    d.chapters.some((c) => protectedText(c) || c.fixed)
  )
    throw Error('outline')
  const short = s.target <= 90 || s.content === 'Shorts'
  const hook = chapter(ko ? '도입' : 'Hook', 'hook', Math.min(s.hookSeconds, s.target * 0.2))
  const parts = plan.chapters.map((p, i) => ({
    ...chapter(items[i] || p.title, 'body', (s.target * 0.83) / n),
    ...p,
    title: items[i] || p.title
  }))
  const rows = [
    hook,
    ...(s.intro && !short ? [chapter(ko ? '소개' : 'Introduction', 'intro', s.target * 0.046)] : []),
    ...parts,
    ...(s.summary ? [chapter(ko ? '요약' : 'Summary', 'summary', s.target * (short ? 0.18 : 0.065))] : []),
    ...(!short || s.cta ? [chapter(ko ? '마무리' : 'Outro', 'outro', Math.min(28, s.target * 0.04))] : [])
  ]
  const chapters = allocate(rows, s)
  if (selectedHook) chapters[0].paragraphs = [paragraph(selectedHook, s)]
  return { ...d, chapters, title: d.title || d.titles[0] || s.topic, message: plan.message }
}
export function structure(
  d: Doc,
  index: number,
  mode: 'add' | 'delete' | 'move' | 'split' | 'merge',
  to = index + 1
) {
  const a = d.chapters.slice(),
    c = a[index]
  if (mode !== 'add' && (!c || protectedText(c) || c.fixed)) throw Error('locked')
  if (mode === 'add') a.splice(index + 1, 0, chapter('', 'body', c?.weight))
  if (mode === 'delete') a.splice(index, 1)
  if (mode === 'move') a.splice(to, 0, ...a.splice(index, 1))
  if (mode === 'split') {
    const at = Math.ceil(c.paragraphs.length / 2),
      weight = c.weight / 2
    const create = (ps: Paragraph[]) => ({ ...c, weight, paragraphs: ps, parts: ps.length || 1 })
    a.splice(index, 1, create(c.paragraphs.slice(0, at)), {
      ...create(c.paragraphs.slice(at)),
      id: uid(),
      title: (c.title + ' II').slice(0, 500)
    })
  }
  if (mode === 'merge') {
    const b = a[index + 1]
    if (!b || b.fixed || protectedText(b)) throw Error('locked')
    a.splice(index, 2, {
      ...c,
      weight: c.weight + b.weight,
      parts: c.parts + b.parts,
      paragraphs: [...c.paragraphs, ...b.paragraphs]
    })
  }
  return { ...d, chapters: a.length ? allocate(a, d.settings) : a }
}
