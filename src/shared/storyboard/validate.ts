import { active, type Project } from '../project'
import { frame, seconds } from '../subtitles/timing'
import { type Board, type Scene } from './model'
import { revision } from './source'
import { review } from './requirements'
export type Issue = {
  code: string
  level: 'Critical' | 'Warning' | 'Suggestion' | 'Information' | 'Passed'
  id: string
  detail: string
  fix?: string
}
export function validate(p: Project, b: Board, r = review(p, b)) {
  const issues: Issue[] = [],
    assets = new Set<string>(),
    seen = new Set<string>(),
    ranges = new Map<string, [number, number][]>(),
    duplicates = new Map<string, string>()
  const log = (s: Scene, code: string, level: Issue['level'] = 'Warning', detail = '', fix?: string) =>
    issues.push({ id: s.id, code, level, detail, fix })
  const first = b.scenes[0]
  if (!first) throw Error('empty')
  for (const code of b.warnings) log(first, code)
  if (b.sourceRevision !== revision(p, b.settings)) log(first, 'stale')
  if (b.total !== b.scenes.at(-1)!.end || (b.settings.target && b.total !== frame(b.settings.target, b.rate)))
    log(first, 'length')
  if (b.profile.reference && !p.mediaAssets.some((a) => a.id === b.profile.reference)) log(first, 'offline')
  const cues = active(p).captions?.tracks.flatMap((t) => t.cues.filter((v) => !v.disabled)) ?? []
  for (const [i, s] of b.scenes.entries()) {
    if (!Number.isSafeInteger(s.start) || !Number.isSafeInteger(s.end) || s.end <= s.start || s.start < 0)
      log(s, 'timing', 'Critical')
    const last = b.scenes[i - 1]?.end ?? 0
    if (last !== s.start) log(s, s.start > last ? 'gap' : 'overlap', 'Critical')
    if (s.shots.reduce((n, h) => n + h.frames, 0) !== s.end - s.start) log(s, 'shots', 'Critical')
    if (seconds(s.end - s.start, b.rate) < b.settings.min * 0.6) log(s, 'short', 'Suggestion')
    if (s.exception && s.exception !== b.profile.style) log(s, 'continuity', 'Suggestion')
    for (const [id, lo, hi] of s.parts) {
      const list = ranges.get(id) ?? []
      list.push([lo, hi])
      ranges.set(id, list)
      const l = r.map.get(id)
      if (!l || hi > l.text.length) log(s, 'stale', 'Critical')
      if (l && !l.verified && l.claims.some((x) => ['number', 'statistic', 'ranking', 'money'].includes(x)))
        log(s, 'numbers')
    }
    let duplicate = s.repeat === 'Auto' ? 'Unique' : s.repeat
    for (const { h, plan, status, ready, license, sources, start, end } of r.byScene.get(s.id) ?? []) {
      if (!ready) log(s, status === 'Offline' ? 'offline' : 'missing', 'Warning', h.visual)
      if (ready && !license) log(s, 'license')
      if (s.footage === 'Required' && !ready) log(s, 'original')
      if (
        (h.visual.startsWith('AI ') && h.disclosure !== 'AI Generated') ||
        (plan.simulation && h.disclosure !== 'Simulation')
      )
        log(s, 'label', 'Warning', '', 'label')
      if (plan.chart && !plan.datasets.length) log(s, 'data')
      if (sources.length !== plan.sourceIds.length || (plan.requiresSource && !sources.length))
        log(s, 'sources')
      if (seconds(h.frames, b.rate) > b.settings.max && h.motion === 'Static') log(s, 'still', 'Suggestion')
      if (h.intensity > 0.76 && h.motion !== 'Static') log(s, 'motion', 'Warning', '', 'static')
      if (h.graphic !== 'None' && cues.some((v) => v.startFrame < end && v.endFrame > start))
        log(s, 'captions', 'Suggestion')
      if (h.transition !== 'Cut' && 2 * frame(h.fade, b.rate) > h.frames)
        log(s, 'transition', 'Warning', '', 'cut')
      const key = h.description.trim().toLowerCase(),
        look = [h.camera, h.motion, h.transition, h.graphic, ...s.keywords.slice(0, 3)].join('|')
      if (s.repeat === 'Auto') {
        if (h.asset && assets.has(h.asset)) duplicate = 'Repeated Asset'
        else if (seen.has(look)) duplicate = 'Excessive Similarity'
        else if (key && seen.has(key)) duplicate = 'Possible Duplicate'
      }
      if (h.asset) assets.add(h.asset)
      seen.add(key)
      seen.add(look)
    }
    duplicates.set(s.id, duplicate)
    if (!['Unique', 'Intentional', 'Approved'].includes(duplicate))
      log(s, 'repeat', 'Suggestion', duplicate, 'angle')
  }
  for (const l of b.lines) {
    let offset = 0
    for (const [a, end] of (ranges.get(l.id) ?? []).sort((a, b) => a[0] - b[0])) {
      if (a !== offset)
        log(
          b.scenes.find((s) => s.parts.some(([id]) => id === l.id)) ?? first,
          a < offset ? 'duplicate' : 'unassigned',
          'Warning',
          l.text.slice(0, 50)
        )
      offset = end
    }
    if (offset < l.text.length)
      log(
        b.scenes.find((s) => s.chapter === l.chapter) ?? first,
        'unassigned',
        'Warning',
        l.text.slice(0, 50)
      )
  }
  if (!issues.length) log(first, 'pass', 'Passed')
  return { issues, duplicates }
}
export function fix(s: Scene, key: string): Scene {
  return {
    ...s,
    shots: s.shots.map((h) => ({
      ...h,
      manual: true,
      ...(key === 'static'
        ? { motion: 'Static' as const }
        : key === 'cut'
          ? { transition: 'Cut' as const }
          : key === 'angle'
            ? { camera: h.camera === 'Detail' ? ('Wide' as const) : ('Detail' as const) }
            : {
                disclosure: h.visual === '3D Simulation' ? ('Simulation' as const) : ('AI Generated' as const)
              })
    }))
  }
}
