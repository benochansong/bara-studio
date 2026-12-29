import { active, type Project, type MediaAsset } from '../project'
import { type RankingProject } from '../ranking/model'
import { compile } from '../ranking/compile'
import { plan, schedule, sourceKey, speechRequest, voiceKey } from '../ranking/planning'
import { type Input, type Voice } from '../tts/model'
import { type Request, rational } from './model'
import { blank, metric, makeItem } from '../ranking/model'
import { numberValue, makeData } from '../visualization/values'
import { table } from './plan'
import { existing } from './finish'
export type Services = {
  offline: string[]
  voice?: Voice
  speak?: (x: Input) => Promise<MediaAsset>
  tick?: (i: number, n: number) => Promise<void>
}
export async function ranked(
  p: Project,
  r: Request,
  svc: Services,
  source: RankingProject | undefined = active(p).ranking
) {
  if (r.data) {
    const { columns, rows } = table(r.data)
    if (!r.source && !r.sample) throw Error('source')
    source = blank(p, r.language === 'ko')
    const key = metric(columns.at(-1)!)
    source.criteria = [key]
    source.allowed = r.assets
    source.count = Number(
      r.topic.match(/TOP\s*(\d+)/i)?.[1] ?? (r.template === 1 ? 5 : Math.min(rows.length, 10))
    )
    if (source.count > rows.length || source.count < 1 || source.count > 100) throw Error('ranking')
    source.original = makeData(r.projectId, columns, rows, r.topic.slice(0, 150), 'Creator')
    const ref = source.original.sources[0]
    ref.status = r.sample ? 'Sample' : 'User'
    ref.publisher = r.source.slice(0, 350) || 'Sample'
    source.items = rows.map((row) => makeItem(row[0], { [key.id]: numberValue(row.at(-1))! }, ref))
    source.style = Math.max(0, r.template - 1) % 20
    source.reveal = (r.template * 3) % 50
    source.category = r.contentType === 3 ? 0 : 4
  }
  if (!source) throw Error('ranking')
  const base = existing(p, r),
    seed = structuredClone(source)
  seed.projectId = base.id
  seed.title = r.topic
  seed.duration = r.targetDuration
  seed.frameRate = rational(r.frameRate)
  seed.height = r.height
  seed.width = r.width
  seed.vertical = r.height > r.width
  seed.language = r.language
  seed.speed = r.speed
  if (r.subtitles === 'Off') seed.auto = seed.auto.filter((i) => i !== 'Subtitles')
  if (r.narration === 'Recorded') throw Error('recording')
  seed.voice = r.narration
  if (svc.voice) seed.speaker = svc.voice.voice
  const q = plan(base, seed, 'All', '', svc.offline)
  if (q.status !== 'Ready') throw Error('ranking')
  const lines = q.chapters.flatMap((c) => c.scenes).filter((s) => s.script)
  if (q.voice === 'Local')
    for (const [i, s] of lines.entries()) {
      if (!s.voice || svc.offline.includes(s.voice) || !base.mediaAssets.some((a) => a.id === s.voice)) {
        if (!svc.voice || !svc.speak) throw Error('voice')
        const a = await svc.speak(speechRequest(q, s, svc.voice))
        if (!base.mediaAssets.some((m) => m.id === a.id)) base.mediaAssets.push(a)
        s.voice = a.id
        s.voiceKey = voiceKey(q, s)
      }
      await svc.tick?.(i + 1, lines.length)
    }
  schedule(q, base.mediaAssets)
  q.sourceRevision = sourceKey(base)
  q.status = 'Approved'
  const out = compile(base, q, svc.offline)
  out.sequences = [active(out)]
  return out
}
