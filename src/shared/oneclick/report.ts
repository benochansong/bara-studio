import { active, contentLength, sequenceSettings, type Project } from '../project'
import { serialize } from '../subtitles/formats'
import { researchPlan, evidence, restrictions } from './evidence'
import { gate } from './gate'
import { estimate } from './model'
import { parents, labels } from '../production/model'
export function shorts(p: Project, sourceVideo = '') {
  const s = active(p),
    ctx = p.ai!.production!.creator!,
    v = s.tracks.flatMap((t) => t.clips)
  const used = new Set(v.flatMap((c) => (c.enabled && c.assetId ? [c.assetId] : [])))
  const restricted = new Set(restrictions(p, used))
  const subtitleCues = s.captions?.tracks.flatMap((t) => t.cues) ?? []
  const cameraData = v.filter((c) => c.camera).map((c) => ({ clip: c.id, camera: c.camera }))
  const graphicData = v.flatMap((c) =>
    c.type === 'text' && c.text.motionGraphic ? [c.text.motionGraphic.id] : []
  )
  return {
    sourceProjectId: p.id,
    sourceSequenceId: s.id,
    sourceDuration: contentLength(s),
    sourceVideo,
    chapters: s.markers,
    scenes: ctx.scenes,
    transcript: s.transcript,
    wordTimings: subtitleCues.flatMap((c) => c.wordTimings ?? []),
    subtitleCues,
    highlightCandidates: ctx.scenes
      .filter((x, i) => i === 0 || i === ctx.scenes.length - 1 || /[?!]|\d+\s*위(?![가-힣])/.test(x.script))
      .map((x) => x.id),
    emotionalArc: [],
    subjectTracking: cameraData.flatMap((c) => c.camera?.direction?.subjects ?? []),
    cameraData,
    graphicData,
    audioEnergy: [],
    rankingData: s.ranking?.snapshot,
    sourceReferences: [ctx.request.source].filter(Boolean),
    protectedRegions: ctx.scenes.filter((x) => x.locked).map((x) => [x.start, x.frames]),
    mediaPermissions: p.mediaAssets.map((m) => ({
      id: m.id,
      license: m.license,
      source: m.source.type,
      approved: ctx.request.rights && used.has(m.id) && !restricted.has(m.id)
    })),
    thumbnail: {
      topic: ctx.request.topic,
      title: p.name,
      channel: ctx.request.channel,
      brand: ctx.request.graphicStyle,
      keySentences: ctx.scenes
        .filter((x) => !!x.script)
        .slice(0, 5)
        .map((x) => x.script),
      ranking: s.ranking?.snapshot,
      subjects: cameraData.flatMap((c) => c.camera?.direction?.subjects ?? []),
      candidates: ctx.scenes
        .filter((x) => x.media)
        .slice(0, 12)
        .map((x) => [x.heading, x.media, x.start])
    }
  }
}
export type ShortsProductionContext = ReturnType<typeof shorts>
export function materials(p: Project, video: string, stats: Record<string, unknown>) {
  const plan = p.ai!.production!,
    ctx = plan.creator!,
    r = ctx.request,
    s = active(p),
    q = gate(p),
    fmt = sequenceSettings(p)
  const rate = fmt.frameRate.num / fmt.frameRate.den
  const csv = (a: string[]) => a.filter(Boolean).join('\n'),
    json = (v: unknown) => JSON.stringify(v, null, 2)
  const title = r.title || r.topic
  const chapters = s.markers
    .map((m) => [Math.floor(m.frame / rate), m.name] as const)
    .map(([t, n]) => [Math.floor(t / 60), t % 60].map((x) => String(x).padStart(2, '0')).join(':') + ' ' + n)
    .join('\n')
  const tags = title
    .split(/\s+/)
    .map((x) => x.replace(/[^\p{L}\p{N}]/gu, ''))
    .filter(Boolean)
    .slice(0, 6)
    .map((x) => '#' + x)
    .join(' ')
  const text = csv(ctx.scenes.map((x) => x.script)),
    sources = csv([
      r.source,
      ...(s.ranking?.items.map((i) => i.source.publisher + ' ' + i.source.period) ?? [])
    ])
  const lang = r.language.toUpperCase()
  const summary = {
    jobId: r.id,
    projectId: p.id,
    sequenceId: s.id,
    video,
    revision: ctx.revision,
    durationFrames: q.actual,
    settings: fmt,
    stages: plan.stages.map((v) => ({
      ...v,
      name: labels[v.id - 1],
      dependencies: parents[v.id - 1],
      skipped: ctx.skips.includes(v.id)
    })),
    stats
  }
  const files: Record<string, string> = {
    '01_Project/Project_Manifest.json': json({
      id: p.id,
      revision: ctx.revision,
      assets: p.mediaAssets.map((a) => [a.id, a.name, a.relativePath])
    }),
    '03_Script/Chapters.txt': chapters,
    '07_References/Media_Attribution.txt': csv(
      p.mediaAssets.map((a) =>
        [a.name, a.license, a.attribution, a.source.creator, a.source.type].filter(Boolean).join(' · ')
      )
    ),
    '07_References/Research_Data.json': json({
      suggestedQueries: researchPlan(p, r),
      externalSearch: false,
      source: r.source,
      claims: evidence(p)
    }),
    '08_Reports/Production_Request.json': json(r),
    '08_Reports/Production_Plan.json': json(plan),
    '08_Reports/Production_Report.json': json(summary),
    '08_Reports/Quality_Report.json': json({
      passed: !q.blocked,
      findings: q.findings,
      coverage: q.approved,
      actual: q.actual,
      target: q.target,
      notChecked: ['external facts', 'visual semantics', 'pronunciation by ear']
    }),
    '08_Reports/Usage_Report.json': json({
      externalCalls: 0,
      externalCost: 0,
      localOnly: true,
      estimatedBytes: estimate(r),
      assemblyMs: ctx.elapsed,
      voiceClips: s.tracks.find((t) => t.id === 'A1')?.clips.length,
      ...stats
    }),
    '08_Reports/Shorts_Context.json': json(shorts(p, video)),
    'YouTube_Title.txt': csv([
      title,
      r.channel ? r.channel + ' · ' + title : title + ' — ' + (r.language === 'ko' ? '핵심 정리' : 'Overview')
    ]),
    'YouTube_Chapters.txt': chapters,
    'YouTube_Hashtags.txt': tags,
    'YouTube_Sources.txt': sources,
    'YouTube_Description.txt': csv([
      title,
      r.sample ? (r.language === 'ko' ? '가상 자료를 사용한 예시입니다.' : 'Illustrative sample data.') : '',
      text.slice(0, 480),
      chapters,
      sources,
      tags
    ])
  }
  if (text) {
    files['03_Script/Script_' + lang + '.txt'] = r.script || text
    files['03_Script/Narration_' + lang + '.txt'] = csv(ctx.scenes.map((s) => s.spoken || s.script))
  }
  if (s.rhythm) files['08_Reports/Editing_Report.json'] = json(s.rhythm)
  if (r.data) files['07_References/Data.csv'] = r.data
  if (sources) files['07_References/Sources.txt'] = sources
  const graphics = s.tracks.flatMap((t) =>
    t.clips.flatMap((c) => (c.type === 'text' && c.text.motionGraphic ? [c.text.motionGraphic] : []))
  )
  if (graphics.length) files['06_Graphics/Graphics.json'] = json(graphics)
  for (const [i, t] of (s.captions?.tracks ?? []).entries())
    if (t.cues.length)
      for (const ext of ['srt', 'vtt'] as const) {
        const code = t.languageCode === 'ko' ? 'KO' : t.languageCode === 'en' ? 'EN' : 'S' + (i + 1)
        const root = '04_Subtitles/Subtitles_' + code
        files[root + (files[root + '.' + ext] ? '_' + i : '') + '.' + ext] = serialize(t, ext, fmt.frameRate)
      }
  return Object.fromEntries(Object.entries(files).filter(([, v]) => v.trim()))
}
