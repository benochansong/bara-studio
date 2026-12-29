import { analyzeSequence, type Analysis, type Scene } from '../cinematic/analyze'
import { digest } from '../duck/model'
import type { Project } from '../project'
import { brands, compose, library } from './catalog'
import { arrange } from './layout'
import { clamp, type BrandGraphicProfile, type GraphicDocument, type MotionGraphicPlan } from './model'
export const syncModes = [
  'Scene Start',
  'Scene End',
  'Sentence Start',
  'Sentence End',
  'Word Start',
  'Word End',
  'Subtitle Cue',
  'Audio Marker',
  'Manual'
] as const
export function analyze(p: Project, offline: string[] = []) {
  const a = analyzeSequence(p, offline)
  return {
    ...a,
    revision: digest([
      a.revision,
      a.x.s.tracks,
      a.x.s.markers,
      a.x.s.captions,
      p.scriptScenes,
      p.ai?.writer?.draft,
      a.format
    ])
  }
}
export function timing(a: Analysis, r: Scene, mode: string, word = '', manual = 0) {
  const start = r.c.startFrame,
    end = start + r.c.durationFrames
  const cues = a.x.rows
    .flatMap((row) => row.cues.map((q) => q.c))
    .filter((c) => c.startFrame < end && c.endFrame > start)
  const cue = cues.find((c) => c.text.includes(word)) ?? cues[0],
    w = cue?.wordTimings?.find((w) => w.text.includes(word))
  const row = a.x.rows.find((row) => row.media.some((m) => m.c.id === r.c.id))
  const marker = a.x.s.markers.find((m) => m.frame >= start && m.frame < end)
  let f = start,
    estimated = false
  switch (mode) {
    case 'Manual':
      f = manual
      break
    case 'Audio Marker':
      f = marker?.frame ?? start
      estimated = !marker
      break
    case 'Scene End':
      f = end - 1
      break
    case 'Subtitle Cue':
    case 'Sentence Start':
    case 'Sentence End':
      f =
        mode === 'Sentence End'
          ? (cue?.endFrame ?? row?.end ?? end) - 1
          : (cue?.startFrame ?? row?.start ?? start)
      estimated = !cue || cue.timingSource === 'Estimated'
      break
    case 'Word Start':
    case 'Word End': {
      const text = cue?.text ?? r.script,
        idx = Math.max(0, text.indexOf(word))
      if (w) f = Math.round((mode === 'Word End' ? w.endTime : w.startTime) * a.fps)
      else
        f = Math.round(
          (cue?.startFrame ?? start) +
            ((idx + (mode === 'Word End' ? word.length : 0)) / Math.max(1, text.length)) *
              ((cue?.endFrame ?? end) - (cue?.startFrame ?? start))
        )
      estimated = !w || w.timingSource === 'Estimated'
      break
    }
  }
  return { frame: Math.max(0, f), estimated }
}
export function seed(
  a: Analysis,
  r?: Scene,
  start = r?.c.startFrame ?? 0,
  end = start + (r?.c.durationFrames ?? Math.round(5 * a.fps))
) {
  return {
    projectId: a.p.id,
    sequenceId: a.x.s.id,
    sceneId: r?.sceneId ?? a.x.s.id,
    clipId: r?.c.id ?? a.x.s.id,
    width: a.format.width,
    height: a.format.height,
    fps: a.fps,
    startFrame: start,
    endFrame: end,
    sourceRevision: a.revision
  }
}
export function bind(
  d: GraphicDocument,
  r: Scene | undefined,
  space: 'screen' | 'source' | 'subject',
  id?: string
) {
  const subject = r?.c.camera?.direction?.subjects.find((s) => s.id === id)
  return {
    ...d,
    subject: subject?.id,
    clipId: r?.c.id ?? d.clipId,
    layers: d.layers.map((l) =>
      !l.locked && (l.role === 'target' || l.type === 'line' || l.type === 'lens' || l.space !== 'screen')
        ? { ...l, space }
        : l
    )
  }
}
export function cuesFor(text: string) {
  const find = (re: RegExp) =>
    Array.from(text.matchAll(re), (v) => ({ value: v[0], start: v.index, end: v.index + v[0].length }))
  return {
    numbers: find(/[-+]?\d+(?:[,.]\d+)*(?:\s?(?:%|원|명|건|회|kg|km|kW|Hz|USD))?/gu),
    dates: find(/\d{4}(?:년|[-/.])\s?\d{1,2}(?:월|[-/.])\s?\d{1,2}일?/gu),
    jobs: find(
      /[가-힣]{1,18}(?:기술자|기능사|전문가|관리자|산업기사|기술사)|\b(?:technician|engineer|manager)\b/giu
    ),
    technical: find(
      /인공지능|기계|제어장치|시스템|전동기|센서|밸브|변압기|\b(?:sensor|AI|motor|system)\b/giu
    ),
    quotes: find(/[“「"][^”」"\n]+[”」"]/gu),
    organizations: find(/[가-힣A-Za-z]{2,20}(?:대학교|연구원|재단|공단|협회|주식회사)/gu),
    comparisons: find(/반면|비교|차이|장점|단점|\bversus\b/giu),
    warnings: find(/경고|위험|주의|안전|\bwarning\b/giu)
  }
}
export const densities = { None: 0, Minimal: 1, Low: 3, Balanced: 6, High: 10, Maximum: 20, Custom: 8 }
export type Rules = {
  density: keyof typeof densities
  gap: number
  minimum: number
  perMinute: number
  coverage: number
  speed: number
  style: BrandGraphicProfile
  ko: boolean
}
export const defaults: Rules = {
  density: 'Balanced',
  gap: 1,
  minimum: 2,
  perMinute: 8,
  coverage: 0.5,
  speed: 12,
  style: brands[0],
  ko: true
}
export function suggest(
  a: Analysis,
  r: Scene,
  k: Rules = defaults,
  template?: string
): MotionGraphicPlan | undefined {
  if (r.missing || r.protectedScene || k.density === 'None') return
  const rows = a.x.rows.filter((x) => x.media.some((m) => m.c.id === r.c.id))
  const row = rows.find((x) => x.script.trim()) ?? rows[0],
    text = (row?.script || r.script || a.p.scriptScenes[r.index]?.script || '').trim()
  if (!text || text.length > 4000) return
  const claim = row?.refs.find((l) => l.verified && l.text.trim() === text && !l.changed && l.sources.length)
  const tokens = cuesFor(text)
  const sensitive =
    tokens.numbers.length > 0 ||
    tokens.warnings.length > 0 ||
    /\d|연봉|통계|순위|위험|안전|자격|법률|의료|salary|safety|percent/i.test(text)
  const subject = r.c.camera?.direction?.subjects.find(
    (s) => s.visible && s.confidence >= 0.65 && s.id === r.c.camera?.direction?.target
  )
  const machine = tokens.technical.length > 0 || /장치|기계|센서|모터|부품|machine|sensor|motor/i.test(text)
  const [key, reason] = /자격|기능사|기사|면허|certificat/i.test(text)
    ? ['g119', 'qualification']
    : machine && subject
      ? ['g24', 'part']
      : tokens.jobs.length || /직업|기술자|관리자|engineer/i.test(text)
        ? [k.style.lower, 'career']
        : /위험|주의|경고|warning/i.test(text)
          ? ['g17', 'warning']
          : /습관|인생|마음|“|”|habit|life/i.test(text)
            ? ['g79', 'quote']
            : tokens.comparisons.length
              ? ['g52', 'comparison']
              : machine
                ? [k.style.card, 'technology']
                : ['g33', 'sentence']
  const t = library.find((t) => t.id === (template ?? key))!
  const duration = Math.min(
    r.c.durationFrames,
    Math.round(Math.max(k.minimum, t.seconds, text.length / k.speed) * a.fps)
  )
  const sync = timing(a, r, row?.cues.length ? 'Subtitle Cue' : 'Scene Start')
  const start = clamp(sync.frame, r.c.startFrame, r.c.startFrame + r.c.durationFrames - duration)
  let d = compose(seed(a, r, start, start + duration), t.id, k.style, text, '', k.ko)
  d.sync = row?.cues.length ? 'Subtitle Cue' : 'Scene Start'
  d.estimated = sync.estimated
  if (subject) d = bind(d, r, 'subject', subject.id)
  d.sourceReferenceId = claim?.sources[0]
  d.reduce = (r.c.camera?.direction?.settings.intensity ?? 0) > 0.72
  const { doc, warnings } = arrange(a, r, d)
  if (sensitive && !claim) warnings.push('source')
  if (t.category === 'Callout' && (!subject?.locked || !claim)) warnings.push('verifyPoint')
  if (text.length > (duration * k.speed) / a.fps || duration < k.minimum * a.fps) warnings.push('timing')
  if (doc.layers.some((l) => l.w * l.h > k.coverage)) warnings.push('coverage')
  if (t.category === 'Callout' && !subject) warnings.push('tracking')
  return {
    document: doc,
    warnings,
    reason,
    confidence: sensitive && !claim ? 0.42 : subject || claim ? 0.92 : 0.78,
    source: claim ? 'Verified' : sensitive ? 'Review' : row?.cues.length ? 'Subtitle' : 'Script',
    status: 'Pending'
  }
}
export async function batch(
  a: Analysis,
  k: Rules,
  signal: AbortSignal,
  onProgress: (n: number) => void,
  checkpoint = new Map<string, MotionGraphicPlan | null>()
) {
  const limit = k.density === 'Custom' ? k.perMinute : densities[k.density]
  let last = -Infinity
  const window: number[] = []
  for (const [i, r] of a.rows.entries()) {
    if (signal.aborted) break
    const start = r.c.startFrame
    while (window.length && window[0] <= start - 60 * a.fps) window.shift()
    if (!checkpoint.has(r.c.id)) {
      const plan = window.length < limit && start >= last + k.gap * a.fps ? suggest(a, r, k) : undefined
      checkpoint.set(r.c.id, plan ?? null)
    }
    const q = checkpoint.get(r.c.id)
    if (q) {
      last = q.document.endFrame
      window.push(q.document.startFrame)
    }
    onProgress(i + 1)
    if (i % 4 === 0) await new Promise((resolve) => setTimeout(resolve, 0))
  }
  return checkpoint
}
