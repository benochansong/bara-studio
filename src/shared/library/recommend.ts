import { active, sequenceSettings, type Project } from '../project'
import { nameOf, seconds, tempo, type Item, type Kind } from './model'
import { warnings } from './credits'
import { indexText, phrases } from './search'
import { labels } from '../transitions/registry'
export type Context = {
  style: string
  mood: string
  energy: number
  bpm: number
  description: string
  duration: number
}
const matches: [RegExp, string][] = [
  [/공장|산업용|industrial|factory/i, 'industrial machinery factory'],
  [/용접|작업장|건설|construction|welding/i, 'machine workshop construction site'],
  [/도심|거리|city/i, 'city traffic'],
  [/사무|office/i, 'office room tone'],
  [/숲|산속|forest|nature/i, 'forest wind birds'],
  [/바다|해변|beach|ocean/i, 'ocean waves'],
  [/선박|모빌리티|자동차|vehicle|ship/i, 'engine vehicles'],
  [/빗|비가|rain/i, 'rain'],
  [/지하|tunnel/i, 'tunnel underground'],
  [/연구실|인공지능|science|laboratory/i, 'laboratory science technology'],
  [/경제|주식|econom/i, 'economic news business'],
  [/순위|ranking/i, 'ranking reveal'],
  [/기술|테크/i, 'technology'],
  [/교육|educat/i, 'educational'],
  [/다큐|documentary/i, 'documentary'],
  [/감성|emotional/i, 'piano calm'],
  [/여행|travel/i, 'acoustic bright'],
  [/면접|interview|history/i, 'calm documentary'],
  [/sports|shorts|gaming/i, 'energetic electronic'],
  [/presentation|business/i, 'corporate professional']
]
export const eligible = (a: Item) =>
  !a.offline &&
  seconds(a) > 0 &&
  a.note.rights.status !== 'Restricted' &&
  a.note.rights.modification !== 'Denied'
export function recommend(pool: Item[], kind: Kind, o: Context, previous: string[] = []) {
  const info = [o.style, o.mood, o.description].join(' '),
    terms = phrases(
      info +
        ' ' +
        matches
          .filter(([rx]) => rx.test(info))
          .map(([, s]) => s)
          .join(' ')
    ).slice(0, 150)
  return pool
    .filter(
      (a) => eligible(a) && (a.note.kind === kind || (kind === 'Sound Effects' && a.note.kind === 'Foley'))
    )
    .map((item) => {
      const text = indexText(item),
        n = item.note,
        b = tempo(item),
        energy = item.summary?.energy,
        reasons: string[] = []
      let score = 0
      function add(label: string, points: number) {
        score += points
        if (points) reasons.push(label + ' ' + (points > 0 ? '+' : '') + points)
      }
      const hits = [
        ...new Set(terms.map((g) => g.find((t) => t.length > 1 && text.includes(t))).filter(Boolean))
      ]
      if (hits.length) add(hits.slice(0, 5).join(' · '), Math.min(60, hits.length * 12))
      if (n.title && o.description.toLowerCase().includes(n.title.toLowerCase())) add(n.title, 80)
      if (o.duration && seconds(item) >= o.duration) add('Duration', 5)
      if (b && o.bpm) add('BPM', Math.max(-10, 10 - Math.round(Math.abs(b - o.bpm) / 3)))
      if (energy !== undefined) add('Energy', Math.round(8 - Math.abs(energy - o.energy) / 5))
      if (n.favorite) add('★', 5)
      if (n.rating) add('Rating', n.rating)
      if (warnings(n.rights).length) add('License', -15)
      if (previous.includes(item.id)) add('Repeat', -36)
      else if (!item.uses) add('New', 3)
      return { item, score, reasons }
    })
    .sort((a, b) => b.score - a.score || nameOf(a.item).localeCompare(nameOf(b.item)))
}
export function sceneText(p: Project, start: number, end: number) {
  const s = active(p),
    k = sequenceSettings(p).frameRate,
    fps = k.num / k.den
  const media = new Map(p.mediaAssets.map((a) => [a.id, a]))
  let position = 0
  const script = p.scriptScenes.flatMap((part) => {
    const at = position
    position += part.durationFrames / fps
    return position > start && at < end ? [part.script] : []
  })
  return [
    ...s.markers
      .filter((m) => m.frame >= start * fps && m.frame < end * fps)
      .map((m) => m.name + ' ' + (m.comment ?? '')),
    ...s.tracks
      .filter((t) => t.kind === 'video')
      .flatMap((t) =>
        t.clips
          .filter((c) => c.startFrame < end * fps && c.startFrame + c.durationFrames > start * fps)
          .map((c) =>
            c.type === 'text' ? c.text.value : [c.name, media.get(c.assetId)?.tags.join(' ')].join(' ')
          )
      ),
    ...(s.captions?.tracks.flatMap((t) =>
      t.cues.filter((c) => c.endFrame > start * fps && c.startFrame < end * fps).map((c) => c.text)
    ) ?? []),
    ...script,
    ...(s.transitions ?? [])
      .filter((t) => t.enabled && t.cutFrame >= start * fps && t.cutFrame < end * fps)
      .map((t) => labels[t.presetId - 1][0]),
    p.name
  ]
    .join(' ')
    .slice(0, 1800)
}
export type SoundEvent = { at: number; tag: string; search: string; priority: number }
export function eventKey(e: SoundEvent) {
  return e.tag + '@' + Math.round(e.at * 1000000)
}
export function events(p: Project, end: number) {
  const s = active(p),
    k = sequenceSettings(p).frameRate,
    fps = k.num / k.den,
    out: SoundEvent[] = []
  function add(at: number, tag: string, search: string, priority = 2) {
    out.push({ at, tag, search, priority })
  }
  for (const t of s.transitions ?? [])
    if (t.enabled) {
      const label = labels[t.presetId - 1][0]
      if (/zoom/i.test(label)) add(t.cutFrame / fps, 'Zoom', 'zoom sweep', 4)
      else if (/slide|push|wipe/i.test(label)) add(t.cutFrame / fps, 'Slide', 'whoosh sweep', 4)
      else add(t.cutFrame / fps, 'Transition', 'transition whoosh sweep', 3)
    }
  for (const t of s.tracks.filter((t) => t.kind === 'video' && t.visible && t.enabled !== false))
    for (const c of t.clips.filter((c) => c.enabled)) {
      const at = c.startFrame / fps
      if (c.type === 'text') {
        const text = c.text.value
        if (/rank|순위|TOP/i.test(text)) add(at, 'Ranking', 'rank reveal impact', 5)
        else if (/logo|로고/i.test(text)) add(at, 'Logo', 'cinematic hit', 5)
        else if (/\d/.test(text)) add(at, 'Counter', 'number click tick', 4)
        else if (/알림|callout|notification/i.test(text)) add(at, 'Callout', 'notification', 4)
        else add(at, t.id === 'V4' ? 'Title' : 'Text', 'soft hit reveal', 3)
        add((c.startFrame + c.durationFrames) / fps, 'Exit', 'soft sweep', 1)
      } else {
        if (at > 0) add(at, 'Cut', 'whoosh transition', 1)
        if (c.camera || c.animation) add(at, 'Zoom', 'zoom movement', 2)
        if (c.holdSeconds || c.remap?.mode === 'freeze') add(at, 'Freeze', 'short impact', 4)
        else if (c.remap || c.playbackRate) add(at, 'Ramp', 'riser sweep', 4)
        if (/logo|로고/i.test(c.name)) add(at, 'Logo', 'cinematic hit', 5)
      }
    }
  for (const m of s.markers) add(m.frame / fps, 'Highlight', m.name + ' ' + (m.comment ?? '') + ' impact', 4)
  add(Math.max(0, end - 1.5), 'End', 'Ending Chime', 5)
  return out.sort((a, b) => a.at - b.at || b.priority - a.priority)
}
