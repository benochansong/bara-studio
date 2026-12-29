import { active, contentLength, type Project } from '../project'
import { outputKey } from '../production/pipeline'
import { gate } from '../oneclick/gate'
import { fileName } from '../oneclick/finish'
import { type Candidate, type Options, result } from './schema'
export function nameFor(o: Options, c: Candidate, i: number) {
  return fileName(
    [o.prefix || 'Short', String(i + 1).padStart(3, '0'), c.title.slice(0, 36), o.suffix]
      .filter(Boolean)
      .join('_')
  )
}
export function thumbnail(p: Project) {
  const s = active(p),
    v = s.shorts!,
    o = v.request.options,
    c = v.candidate
  return {
    projectId: p.id,
    sequenceId: s.id,
    contentType: c.mode,
    videoTitle: c.title,
    mainTopic: c.description.slice(0, 250),
    keySentences: c.segments
      .filter((x) => x.text)
      .slice(0, 6)
      .map((x) => x.text),
    mainKeywords: c.keywords,
    sourceMedia: p.mediaAssets.map((x) => x.id),
    representativeFrames: c.segments.map((x) => x.offset + Math.floor(x.span * 0.48)),
    mainSubject: c.segments[0].topic || c.title,
    subjectBounds: o.regions,
    faceRegions: o.regions.filter((x) => x.kind === 'Face'),
    focusPoint: [o.focusX, o.focusY],
    brandColors: [o.accent, p.settings.background],
    visualStyle: o.style,
    emotionalTone: o.pace,
    rankingInformation: c.segments.filter((x) => x.rank).map((x) => [x.rank, x.item, x.topic, x.score]),
    dataHighlights: s.tracks.flatMap((t) =>
      t.clips.flatMap((x) =>
        x.type === 'text' ? (x.text.motionGraphic?.visualization?.panels.map((v) => v.title) ?? []) : []
      )
    ),
    targetAspectRatio: [o.width, o.height],
    sourceReferences: [...new Set(c.segments.map((x) => x.reference).filter(Boolean))]
  }
}
export type ThumbnailProductionContext = ReturnType<typeof thumbnail>
export function quality(p: Project) {
  const s = active(p),
    v = s.shorts!,
    o = v.request.options,
    g = gate(p),
    errors: string[] = [],
    warnings = new Set(v.diagnostics)
  if (g.blocked) errors.push(...g.findings.filter((x) => x.level === 'Blocked').map((x) => x.code))
  if (outputKey(p) !== v.revision || v.sequence !== s.id) errors.push('stale')
  let end = 0
  for (const m of v.mapping) {
    if (m.start !== end || m.end <= m.start || (m.to !== null && m.to > v.request.sourceFrames))
      errors.push('mapping')
    end = m.end
  }
  if (end !== contentLength(s)) errors.push('mapping')
  if (
    o.captionY > 1 - o.safe[3] - 0.05 ||
    o.captionY < o.safe[1] + 0.05 ||
    o.graphicY < 0.24 ||
    o.graphicY > 0.54
  )
    warnings.add('safe')
  if (o.safe[0] + o.safe[2] > 0.6 || o.safe[1] + o.safe[3] > 0.65) errors.push('safe')
  if (o.regions.some((r) => r.x - r.w / 2 < o.safe[0] || r.x + r.w / 2 > 1 - o.safe[2])) warnings.add('crop')
  if (o.suspectBurn && o.caption) warnings.add('baked')
  if (o.caption && !g.cues.length) warnings.add('noText')
  if (o.caption && g.cues.some((c) => c.wordTimings?.some((w) => w.timingSource === 'Estimated')))
    warnings.add('estimated')
  if (o.caption && g.cues.some((c) => c.text.split('\n').length > 4)) warnings.add('lines')
  if (v.tracking.some((x) => x.confidence < 0.25)) warnings.add('lost')
  if (o.audio === 'Local' && !s.tracks.find((t) => t.id === 'A1')?.clips.length) errors.push('voice')
  return {
    status: errors.length
      ? 'Error'
      : v.candidate.status !== 'Approved'
        ? 'Requires Review'
        : warnings.size
          ? 'Warning'
          : 'Passed',
    errors: [...new Set(errors)],
    warnings: [...warnings],
    findings: g.findings,
    notChecked: [
      'identity',
      'visual occlusion',
      'flashes',
      'speech semantics',
      'platform compliance',
      'listening'
    ]
  }
}
export function metadata(p: Project) {
  const s = active(p),
    v = s.shorts!,
    c = v.candidate,
    ko = v.request.options.language === 'ko',
    stem = c.title
  return {
    id: v.id,
    episode: p.name,
    title: stem,
    titles: [
      stem,
      stem + (ko ? ' · 무엇을 살펴볼까요?' : ' · What matters?'),
      (ko ? '핵심 정리 · ' : 'Overview · ') + stem
    ],
    coverText: c.hook,
    description: [
      v.request.options.sample ? (ko ? '가상 자료를 사용한 예시입니다.' : 'Illustrative sample data.') : '',
      c.description
    ]
      .filter(Boolean)
      .join('\n'),
    source: v.request.sourceProjectId,
    sourceSequence: v.request.sourceSequenceId,
    criteria: v.criteria,
    sourceReferences: thumbnail(p).sourceReferences,
    keywords: c.keywords,
    hashtags: c.keywords.map((x) => '#' + x.replace(/[^\p{L}\d]/gu, '')).filter((x) => x.length > 1),
    profile: { version: 1, platform: v.request.options.platform, checked: null }
  }
}
export function files(p: Project) {
  const s = active(p),
    v = s.shorts!,
    m = metadata(p),
    out: Record<string, string> = {}
  for (const [name, body] of Object.entries({
    'Title.txt': m.titles.join('\n'),
    'Description.txt': m.description,
    'Hashtags.txt': m.hashtags.join(' '),
    'Script.txt': v.candidate.segments.map((x) => x.text).join('\n'),
    'Sources.txt': [v.criteria, ...m.sourceReferences].filter(Boolean).join('\n'),
    'Metadata.json': m,
    'Source_Mapping.json': v.mapping,
    'Quality_Report.json': quality(p),
    'Thumbnail_Context.json': thumbnail(p)
  })) {
    const text = typeof body === 'string' ? body : JSON.stringify(body, null, 2)
    if (text.trim()) out['08_Reports/Shorts/' + name] = text
  }
  return out
}
export function summary(items: { p: Project; files: string[] }[]) {
  const rows = items.map(({ p, files }) => {
    const s = active(p),
      v = s.shorts!,
      q = quality(p)
    return result.parse({
      id: v.id,
      projectId: p.id,
      sequenceId: s.id,
      title: v.candidate.title,
      durationFrames: contentLength(s),
      files,
      warnings: q.warnings,
      quality: q.status,
      createdAt: v.request.createdAt
    })
  })
  const csv = (s: string) => '"' + (/^[=+@-]/.test(s) ? "'" : '') + s.replaceAll('"', '""') + '"'
  const json = (x: unknown) => JSON.stringify(x, null, 2)
  return {
    'Shorts_Production_Report.json': json(rows),
    'Shorts_Source_Mapping.json': json(
      items.map(({ p }) => {
        const v = active(p).shorts!
        return {
          id: v.id,
          source: v.request.sourceProjectId,
          revision: v.request.sourceRevision,
          sourceRate: v.request.sourceRate,
          outputRate: p.settings.frameRate,
          mapping: v.mapping
        }
      })
    ),
    'Batch_Quality_Report.json': json(items.map(({ p }) => ({ id: p.id, ...quality(p) }))),
    'Shorts_Candidate_List.csv':
      '\uFEFFid,title,score,frames,status\r\n' +
      rows
        .map((r, i) =>
          [r.id, csv(r.title), active(items[i].p).shorts!.candidate.score, r.durationFrames, r.quality].join(
            ','
          )
        )
        .join('\r\n')
  }
}
