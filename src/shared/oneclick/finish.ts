import { active, projectSchema, validName, type Project } from '../project'
import { defaults, create, parents } from '../production/model'
import { snapshot, outputKey } from '../production/pipeline'
import { empty } from '../ai/project'
import { order, type Request, type Shot } from './model'
export const fileName = (s: string) => {
  const name = s
    .replace(/[<>:"/\\|?*%]/g, ' ')
    .trim()
    .slice(0, 80)
    .trim()
    .replace(/[. ]+$/, '')
  return validName(name) ? name : 'BARA Video'
}
export function existing(p: Project, r: Request) {
  const q = structuredClone(p)
  q.id = r.projectId
  q.name = fileName(r.title || r.topic)
  q.createdAt = q.updatedAt = new Date().toISOString()
  const a = active(q)
  if (a.ranking) a.ranking.projectId = q.id
  return q
}
export function described(p: Project): Shot[] {
  const a = active(p)
  if (a.ranking)
    return a.ranking.chapters.flatMap((ch) =>
      ch.scenes.map((s) => ({
        id: s.id,
        chapter: ch.id,
        heading: s.heading.slice(0, 500),
        script: s.script,
        spoken: s.spoken,
        caption: s.caption,
        prompt: s.prompt,
        voice: s.voice ?? '',
        media: s.media ?? '',
        start: s.start,
        frames: s.frames,
        choices: s.media ? [s.media] : [],
        locked: s.locked || ch.locked
      }))
    )
  const clips =
    a.tracks
      .filter((t) => t.kind === 'video')
      .reverse()
      .find((t) => t.clips.length)?.clips ?? []
  const audio = a.tracks.find((t) => t.id === 'A1')?.clips
  const subs = a.captions?.tracks[0]?.cues ?? []
  return clips.map((c) => {
    const start = c.startFrame,
      end = start + c.durationFrames,
      text = subs
        .filter((v) => v.startFrame >= start && v.startFrame < end)
        .map((c) => c.text)
        .join(' ')
        .slice(0, 4000)
    return {
      id: c.id,
      chapter: a.markers.filter((m) => m.frame <= start).at(-1)?.name ?? '',
      heading: c.name.slice(0, 500),
      script: text,
      caption: text,
      spoken: '',
      voice: audio?.find((v) => v.startFrame >= start && v.startFrame < end)?.assetId ?? '',
      media: c.assetId ?? '',
      prompt: '',
      choices: [],
      start,
      frames: c.durationFrames,
      locked: true
    }
  })
}
export function finish(
  q: Project,
  r: Request,
  sourceRevision: string,
  started: number,
  offline: string[],
  scenes = described(q),
  notices: string[] = []
) {
  order(parents)
  const a = active(q),
    k = defaults(r.height > r.width ? 8 : a.ranking ? 1 : [6, 7].includes(r.contentType) ? 4 : 3, r.topic)
  Object.assign(k, {
    language: r.language,
    target: r.targetDuration,
    channel: r.channel,
    audience: r.targetAudience,
    portrait: r.height > r.width,
    local: true,
    research: r.source ? 'Documents' : 'None',
    references: r.source.slice(0, 500),
    music: !!r.music,
    budget: r.budget
  })
  const base = create(q, k),
    skips = [12, 13]
  if (!r.source) skips.push(2, 3, 4)
  if (!a.transcript) skips.push(8)
  if (!a.tracks.some((t) => t.id === 'A1' && t.clips.length)) skips.push(7)
  if (!a.tracks.some((t) => t.kind === 'audio' && t.clips.length)) skips.push(18)
  if (!a.captions?.tracks.some((t) => t.cues.length)) skips.push(16)
  if (!scenes.some((s) => s.prompt)) skips.push(11)
  if (!scenes.some((s) => s.script)) skips.push(5, 6)
  const p = projectSchema.parse({ ...q, ai: { ...(q.ai ?? empty()), production: base } })
  const revision = outputKey(p)
  p.ai!.production!.creator = {
    request: r,
    sourceRevision,
    revision,
    reviewed: r.approved ? revision : '',
    started,
    elapsed: Date.now() - started,
    scenes,
    skips,
    notices
  }
  return snapshot(projectSchema.parse(p), offline, 'creator', 0, {
    steps: order(parents).filter((i) => i < 20 && !skips.includes(i)),
    start: started
  })
}
