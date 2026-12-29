import { active, sequenceSettings, type Project } from '../project'
import { body } from '../script/chapters'
import { serialize } from '../subtitles/formats'
import { current } from '../visualPrompt/model'
import { credits } from '../stock/plan'
import type { Charge } from '../ai/cloud'
import { directionBrief } from './director'
import { assess } from './pipeline'
import type { Request } from './ipc'
export function budget(rows: Charge[], project: string, cap: number | null, now = new Date()) {
  const items = rows.filter((x) => x.project === project)
  const sum = (a: Charge[]) => a.reduce((s, v) => s + v.reserved, 0)
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime(),
    month = new Date(now.getFullYear(), now.getMonth(), 1).getTime()
  return {
    estimate: sum(items.filter((x) => x.state === 'estimated')),
    held: sum(items.filter((x) => x.state === 'reserved')),
    unknown: items.filter((x) => x.state === 'uncertain').length,
    available: cap === null ? null : cap - sum(items),
    daily: sum(rows.filter((x) => x.at >= day)),
    monthly: sum(rows.filter((x) => x.at >= month)),
    tokens: items.reduce((a, b) => a + b.tokens, 0),
    items
  }
}
const csv = (a: unknown[][]) =>
  a
    .map((r) =>
      r
        .map((v) => {
          const s = String(v ?? '')
          return '"' + (/^[\s]*[=@+\-]/.test(s) ? "'" : '') + s.replaceAll('"', '""') + '"'
        })
        .join(',')
    )
    .join('\r\n')
export function reports(
  p: Project,
  include: Request['include'],
  costs: Charge[] = [],
  offline: string[] = []
) {
  const files = new Map<string, string>()
  function add(group: Request['include'][number], name: string, value: string) {
    if (include.includes(group) && value.trim()) files.set(group + '/' + name, value)
  }
  const s = active(p),
    ai = p.ai!,
    d = ai.writer?.draft,
    b = ai.storyboard,
    plan = ai.production!,
    visual = ai.visualPrompts?.docs ?? []
  if (d?.chapters.length) {
    add('Scripts', 'Script.txt', d.chapters.map(body).join('\n\n'))
    add('Scripts', 'Script.json', JSON.stringify(d, null, 2))
  }
  if (s.narration) add('Scripts', 'Narration_Script.txt', s.narration.original)
  for (const [i, t] of (s.captions?.tracks ?? []).entries())
    if (t.cues.some((x) => !x.disabled))
      for (const ext of ['srt', 'vtt'] as const)
        add('Subtitles', 'Track_' + (i + 1) + '.' + ext, serialize(t, ext, sequenceSettings(p).frameRate))
  if (b) {
    add('Storyboard', 'Storyboard.json', JSON.stringify(b, null, 2))
    add(
      'Storyboard',
      'Storyboard.csv',
      csv([
        ['id', 'title', 'start', 'end', 'shots'],
        ...b.scenes.map((x) => [x.id, x.title, x.start, x.end, x.shots.length])
      ])
    )
  }
  if (visual.length) {
    add('Visual_Prompts', 'Visual_Prompts.json', JSON.stringify(ai.visualPrompts, null, 2))
    for (const lang of ['en', 'ko'] as const)
      add(
        'Visual_Prompts',
        'Visual_Prompts_' + lang.toUpperCase() + '.txt',
        visual
          .map((x) => current(x)?.[lang])
          .filter(Boolean)
          .join('\n\n')
      )
  }
  const sources = ai.research?.studies.flatMap((x) => x.sources) ?? [],
    c = credits(p)
  const used = new Set(s.tracks.flatMap((t) => t.clips.map((v) => v.assetId)))
  const img = ai.images?.results.filter((x) => used.has(x.media)) ?? []
  const lines = [
    ...sources.map((x) => [x.title, x.publisher, x.reference, x.url, x.role].filter(Boolean).join(' · ')),
    ...c.map((x) => [x.title, x.creator, x.source, x.terms].join(' · ')),
    ...img.map((x) => 'AI · ' + x.media + ' · ' + x.status)
  ]
  if (p.metadata.description) lines.push(p.metadata.description)
  if (lines.length)
    add(
      'Sources',
      'Sources.md',
      '# Sources / 자료 기록\n\n' +
        lines.map((x) => '- ' + x.replaceAll('<', '&lt;').replaceAll('](', '] (')).join('\n')
    )
  if (c.length)
    add(
      'Sources',
      'Media_Attribution.txt',
      c.map((x) => [x.title, x.creator, x.provider, x.source, x.terms].join(' · ')).join('\n')
    )
  if (include.includes('Reports')) {
    const a = assess(p, offline),
      cost = budget(costs, p.id, plan.config.budget)
    const { findings, target, actual, breakdown, total, approved } = a.q
    add(
      'Reports',
      'Quality_Report.json',
      JSON.stringify({ findings, target, actual, breakdown, total, approved, stale: a.stale }, null, 2)
    )
    add(
      'Reports',
      'Production_Report.json',
      JSON.stringify({ plan, done: a.done, pending: a.pending, stages: a.stages }, null, 2)
    )
    add(
      'Reports',
      'Quality_Report.md',
      '# Quality / 품질 검토\n\n' +
        a.done.length +
        ' / ' +
        (a.done.length + a.pending.length) +
        '\n\n' +
        findings.map((x) => '- ' + x.level + ' · ' + x.message.join(' / ') + ' × ' + x.count).join('\n')
    )
    if (plan.sequence === p.activeSequenceId)
      add('Reports', 'Direction_Brief.json', JSON.stringify(directionBrief(p), null, 2))
    const assets = new Map(p.mediaAssets.map((x) => [x.id, x]))
    const licenses = new Map(ai.stock?.records.map((x) => [x.media, x.license.state]))
    const usage = s.tracks.flatMap((t) =>
      t.clips.flatMap((v) =>
        v.assetId
          ? [
              [
                t.id,
                v.startFrame,
                v.durationFrames,
                v.assetId,
                assets.get(v.assetId)?.name,
                assets.get(v.assetId)?.source.type,
                licenses.get(v.assetId) ?? 'Review'
              ]
            ]
          : []
      )
    )
    if (usage.length)
      add(
        'Reports',
        'Media_Report.csv',
        csv([['Track', 'Frame', 'Length', 'Asset', 'Name', 'Origin', 'License'], ...usage])
      )
    if (cost.items.length)
      add(
        'Reports',
        'Cost_Report.csv',
        csv([
          ['Task', 'Provider', 'State', 'USD', 'Tokens'],
          ...cost.items.map((x) => [x.task, x.model.provider, x.state, x.reserved, x.tokens])
        ])
      )
  }
  return files
}
