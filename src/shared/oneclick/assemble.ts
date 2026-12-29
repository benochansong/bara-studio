import { newProject, type Project, defaults, projectSchema } from '../project'
import { configure, prepare } from '../production/prepare'
import { defaults as config } from '../production/model'
import { paragraph, chapter } from '../script/chapters'
import { generate } from '../storyboard/generate'
import { defaults as settings } from '../storyboard/model'
import { analyze } from '../storyboard/source'
import { settings as voiceSettings } from '../tts/model'
import { schedule, planShots, ready } from './plan'
import { fileName } from './finish'
import { type Request, rational } from './model'
import { type Services } from './rank'
import { restrictions } from './evidence'
import { tracks } from './tracks'
import { layers } from './layers'
export async function assemble(source: Project, r: Request, svc: Services) {
  const failures = ready(r, source, svc.offline)
  if (failures.length) throw Error(failures[0])
  const shots = planShots(source, r, svc.offline)
  if (!shots.length) throw Error('script')
  const base = newProject(fileName(r.title || r.topic), {
    ...defaults,
    width: r.width,
    height: r.height,
    frameRate: rational(r.frameRate)
  })
  base.id = r.projectId
  const preset = r.height > r.width ? 8 : [6, 7].includes(r.contentType) ? 4 : r.contentType === 8 ? 5 : 3
  const k = config(preset, r.topic)
  Object.assign(k, {
    target: r.targetDuration,
    research: r.source ? 'Documents' : 'None',
    references: r.source.slice(0, 500),
    language: r.language,
    channel: r.channel,
    audience: r.targetAudience,
    portrait: r.height > r.width
  })
  const ids = new Set(
    [...shots.map((s) => s.media), r.recording, r.music, r.sound, r.ambience].filter(Boolean)
  )
  base.mediaAssets = source.mediaAssets.filter((m) => ids.has(m.id)).map((m) => ({ ...m, folderId: null }))
  if (restrictions(source, ids).length) throw Error('rights')
  const p = configure(base, k)
  if (source.ai?.stock?.records.some((x) => ids.has(x.media)))
    p.ai.stock = {
      ...source.ai.stock,
      records: source.ai.stock.records.filter((x) => ids.has(x.media)),
      plan: undefined
    }
  p.settings = base.settings
  p.sequences[0].settings = base.settings
  const draft = p.ai.writer!.draft
  draft.title = r.topic
  draft.chapters = [...new Set(shots.map((x) => x.chapter))].map((label) => {
    const group = shots.filter((x) => x.chapter === label)
    const c = chapter(group[0].heading.slice(0, 100))
    c.parts = 1
    c.target = Math.max(1, Math.round((group.length / shots.length) * r.targetDuration))
    c.fixed = true
    c.paragraphs = group.map((x) => paragraph(x.script, draft.settings))
    return c
  })
  for (const [i, x] of shots.entries()) {
    if (r.narration === 'Local') {
      if (!svc.speak || !svc.voice || svc.voice.provider === 'azure' || svc.voice.voice !== r.voice)
        throw Error('voice')
      const a = await svc.speak({
        text: x.script,
        spoken: x.spoken,
        settings: voiceSettings.parse({ ...svc.voice, rate: r.speed, profile: 'Natural' })
      })
      if (a.type !== 'audio' || !a.metadata.duration) throw Error('voice')
      if (!p.mediaAssets.some((m) => m.id === a.id)) p.mediaAssets.push({ ...a, folderId: null })
      x.voice = a.id
    }
    await svc.tick?.(i + 1, shots.length)
  }
  const total = schedule(shots, r, p.mediaAssets)
  const opt = settings(preset === 8 ? 'Shorts' : preset === 4 ? 'Growth' : 'Industrial', total, r.language)
  opt.mode = 'Marker'
  opt.markers = shots.slice(1).map((x) => x.start)
  const info = analyze(p, opt)
  info.end = total
  const board = generate(p, opt, info)
  if (board.scenes.length === shots.length)
    for (const [i, s] of board.scenes.entries()) {
      const x = shots[i],
        h = s.shots[0]
      h.frames = s.end - s.start
      s.shots = [h]
      h.visual = x.media ? 'Existing Media' : 'Infographic'
      if (x.media) {
        h.asset = x.media
        h.review = x.locked ? 'Approved' : 'Draft'
      }
    }
  p.ai.storyboard = board
  const q = await prepare(p, r.auto.includes('Prompts') ? [11] : [], svc.offline)
  q.scriptScenes = shots.map((x) => ({ id: x.id, durationFrames: x.frames, script: x.script }))
  tracks(q, r, shots, total)
  if (r.rights && r.approved)
    for (const s of q.ai.storyboard?.scenes ?? []) for (const h of s.shots) if (h.asset) h.review = 'Approved'
  return { p: projectSchema.parse(layers(q, r, shots)), shots }
}
