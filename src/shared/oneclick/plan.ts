import { active, type Project, type MediaAsset } from '../project'
import { speak } from '../ranking/script'
import { frames, rational, type Request, type Shot } from './model'
import { described } from './finish'
import { sentences } from '../korean/segment'
import { delimited } from '../visualization/import'
import { numberValue } from '../visualization/values'
export function table(data: string) {
  const [columns, ...rows] = delimited(data)
  if (
    !columns ||
    columns.length < 2 ||
    !rows.length ||
    rows.length > 5000 ||
    rows.some(
      (row) => row.length !== columns.length || !row[0].trim() || numberValue(row.at(-1)!) === undefined
    )
  )
    throw Error('data')
  const race = columns.length === 3 && rows.every((row) => /^\d{4}$/.test(row[0]))
  if (race && new Set(rows.map((row) => JSON.stringify(row.slice(0, 2)))).size !== rows.length)
    throw Error('data')
  return { columns, rows, race }
}
export function outline(r: Request) {
  const ko = r.language === 'ko',
    topic = r.topic
  const points = r.description
    .split(/\n/)
    .map((s) => s.trim())
    .filter(Boolean)
  return (
    ko
      ? [
          topic + '에 대해 어떤 질문부터 던져 볼까요?',
          ...points,
          '지금까지 살펴본 내용 중 내 상황과 맞닿은 부분은 무엇인가요?',
          '오늘 직접 확인할 수 있는 한 가지를 적어 보세요.'
        ]
      : [
          'Where should we begin with ' + topic + '?',
          ...points,
          'Which part connects with your own experience?',
          'Write down one thing you can check today.'
        ]
  ).join('\n')
}
export function choices(r: Request, p: Project, offline: string[] = []) {
  return p.mediaAssets.filter(
    (m) =>
      r.assets.includes(m.id) &&
      !offline.includes(m.id) &&
      m.preview !== 'unsupported' &&
      (m.type === 'image' || m.type === 'video') &&
      !(
        (r.mediaStrategy === 'Images' && m.type === 'video') ||
        (r.mediaStrategy === 'Videos' && m.type === 'image') ||
        ['Graphics', 'Charts'].includes(r.mediaStrategy)
      )
  )
}
export function ready(r: Request, p: Project, offline: string[] = []) {
  const list: string[] = [],
    m = choices(r, p, offline),
    a = active(p)
  if (r.inputType === 'Existing') {
    if (!a.tracks.some((t) => t.kind === 'video' && t.clips.length)) list.push('empty')
  } else if (r.inputType === 'Ranking') {
    if (!a.ranking && !r.data) list.push('ranking')
  } else {
    if ((r.inputType === 'Data' || r.mediaStrategy === 'Charts') && !r.data) list.push('data')
    if (r.data) {
      try {
        table(r.data)
      } catch {
        list.push('data')
      }
      if (!r.source && !r.sample) list.push('source')
    }
    if (!r.script.trim() && !['Image', 'Data'].includes(r.inputType)) list.push('script')
    if (
      (['Library', 'Videos', 'Images'].includes(r.mediaStrategy) ||
        r.inputType === 'Image' ||
        (!r.auto.includes('Graphics') && !r.data)) &&
      !m.length
    )
      list.push('media')
    if (r.assets.some((id) => !p.mediaAssets.some((a) => a.id === id) || offline.includes(id)))
      list.push('missing')
    if (
      (r.narration === 'Recorded' || r.inputType === 'Audio') &&
      (!r.recording || r.narration !== 'Recorded')
    )
      list.push('recording')
    if (r.subtitles === 'Bilingual' && !r.translation.trim()) list.push('translation')
  }
  if (
    [r.recording, r.music, r.sound, r.ambience].some(
      (id) => id && (offline.includes(id) || !p.mediaAssets.some((m) => m.id === id && m.type === 'audio'))
    )
  )
    list.push('missing')
  if (r.narration === 'Local' && !r.voice) list.push('voice')
  if (r.narration === 'Local' && !r.rights) list.push('rights')
  if (
    !r.rights &&
    (m.length ||
      r.recording ||
      r.music ||
      r.sound ||
      r.ambience ||
      ['Existing', 'Ranking'].includes(r.inputType))
  )
    list.push('rights')
  return [...new Set(list)]
}
export function linesFor(r: Request, p: Project) {
  if (!r.script.trim() && r.inputType === 'Image')
    return choices(r, p).map((m) => m.name.replace(/\.[^.]*$/, ''))
  if (!r.script.trim() && r.data) return [r.topic]
  const lines = (r.script || outline(r))
    .split(/\r?\n/)
    .flatMap((s) => sentences(s))
    .map((s) => s.trim())
    .filter(Boolean)
  return lines
}
function score(m: MediaAsset, words: string[], r: Request, index: number) {
  const w = m.metadata.width ?? 1,
    h = m.metadata.height ?? 1
  return (
    words.filter((s) => s.length >= 2 && m.name.toLowerCase().includes(s)).length * 4 +
    Math.min(w / r.width, h / r.height, 1) -
    Math.abs(Math.log(((w / h) * r.height) / r.width)) -
    0.18 * index
  )
}
export function planShots(p: Project, r: Request, offline: string[] = []): Shot[] {
  if (r.inputType === 'Existing' || (r.inputType === 'Ranking' && active(p).ranking)) return described(p)
  const lines = linesFor(r, p),
    assets = choices(r, p, offline)
  if (lines.length > 1000 || lines.some((x) => x.length > 2000)) throw Error('limit')
  const used = new Map<string, number>(),
    ko = r.language === 'ko'
  const shots = lines.map((text, i) => {
    const words = text.toLowerCase().split(/\s+/),
      edit = r.overrides.find((x) => x.index === i)
    const options = assets
      .map((m) => ({ m, v: score(m, words, r, 0) - 2 * (used.get(m.id) ?? 0) }))
      .sort((a, b) => b.v - a.v)
      .slice(0, 10)
      .map((x) => x.m.id)
    const media = edit?.image || (r.auto.includes('Match') ? (options[0] ?? '') : '')
    if (media && !assets.some((m) => m.id === media)) throw Error('missing')
    used.set(media, (used.get(media) ?? 0) + 1)
    const heading =
      i === 0
        ? r.topic
        : text
            .replace(/[.!?]$/, '')
            .split(/\s+/)
            .slice(0, ko ? 4 : 6)
            .join(' ')
            .slice(0, 100)
    const chapter = String(
      1 + Math.floor(i / Math.max(1, Math.ceil(lines.length / (r.contentType === 11 ? 3 : 7))))
    ).padStart(2, '0')
    return {
      id: crypto.randomUUID(),
      chapter,
      heading,
      script: text,
      spoken: speak(text, ko),
      caption: edit?.caption || text,
      media,
      choices: options,
      voice: '',
      locked: edit?.locked ?? false,
      prompt: r.auto.includes('Prompts')
        ? [r.topic, text, r.channel, r.width > r.height ? 'landscape' : 'portrait']
            .filter(Boolean)
            .join(' · ')
            .slice(0, 4000)
        : '',
      start: 0,
      frames: 1
    }
  })
  schedule(shots, r, [])
  return shots
}
export function schedule(s: Shot[], r: Request, assets: MediaAsset[]) {
  const { num, den } = rational(r.frameRate),
    fps = num / den
  const min = s.map((x) => {
    const duration = assets.find((m) => m.id === x.voice)?.metadata.duration
    return duration
      ? Math.ceil(duration * fps) + Math.round(0.18 * fps)
      : Math.max(Math.round(1.2 * fps), Math.ceil((x.script.length * fps) / (r.language === 'ko' ? 10 : 21)))
  })
  const sum = min.reduce((a, b) => a + b, 0)
  const recording = assets.find((m) => m.id === r.recording)
  const length =
    recording && r.narration === 'Recorded' ? Math.ceil((recording.metadata.duration ?? 0) * fps) : 0
  const total = r.durationMode === 'Content' ? Math.max(sum, length) : Math.max(sum, frames(r), length)
  let cursor = 0
  for (const [i, x] of s.entries()) {
    const spare = total - sum
    x.start = cursor
    x.frames = min[i] + Math.round(((i + 1) * spare) / s.length) - Math.round((i * spare) / s.length)
    cursor += x.frames
  }
  return total
}
