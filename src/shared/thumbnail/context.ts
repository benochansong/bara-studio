import { active, type Project } from '../project'
import { thumbnail } from '../shorts/report'
import { outputKey } from '../production/pipeline'
import { source } from './model'
export function context(p: Project) {
  const s = active(p),
    t = s.shorts ? thumbnail(p) : undefined,
    r = p.ai?.production?.creator?.request
  return source.parse({
    projectId: p.id,
    sequenceId: s.id,
    revision: outputKey(p),
    title: (t?.videoTitle || r?.topic || s.ranking?.title || p.name).slice(0, 500),
    description: (t?.mainTopic || r?.description || '').slice(0, 3000),
    sample: r?.sample,
    ranking: s.ranking?.items
      .slice(0, 500)
      .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999))
      .map((v) => v.title.slice(0, 500)),
    script: (t?.keySentences.join('\n') || r?.script || '').slice(0, 60000),
    short: !!t,
    keywords: t?.mainKeywords.slice(0, 64),
    channel: r?.channel.slice(0, 160),
    frames:
      t?.representativeFrames.slice(0, 120) ??
      [...s.markers.map((m) => m.frame), ...s.tracks.flatMap((t) => t.clips.map((c) => c.startFrame))].slice(
        0,
        120
      ),
    references: t?.sourceReferences.slice(0, 60) ?? (r?.source ? [r.source] : [])
  })
}
