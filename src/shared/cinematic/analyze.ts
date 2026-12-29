import type { Version } from '../director/model'
import type { Project } from '../project'
import { existing } from '../camera/plan'
import { context } from '../director/context'
import { plan, save, validAsset } from '../director/plan'
import { defaults } from '../director/presets'
import { digest } from '../duck/model'
import { emotions, type Preferences, type CameraSubject, centerOf, clamp } from './schema'
import { sampleAt, steady } from './vision'
import { clipTime } from '../time/mapping'
import type { Size } from '../geometry'

export function analyzeSequence(p: Project, offline: string[] = [], live?: Version) {
  const x = context(p, offline),
    prior =
      live?.revision === x.revision && live.sequence === x.s.id
        ? live
        : p.ai?.director?.versions.find(
            (v) => v.sequence === x.s.id && (v.revision === x.revision || v.output === x.timeline)
          )
  const v = save(x, prior?.config ?? defaults(), 'Camera'),
    d = plan(x, v)
  const revision = digest([x.revision, v.id, x.s.transitions, x.s.captions, offline.slice().sort()])
  const rows = x.clips.map(({ c, t }, index) => {
    const m = x.assets.get(c.assetId ?? ''),
      matches = x.rows.filter((r) => r.media.some((q) => q.c.id === c.id)),
      r = matches[0],
      scene = r && d.scenes[r.index],
      hint = scene?.cameras[r.media.findIndex((q) => q.c.id === c.id)]
    const fallback: Partial<Record<string, (typeof emotions)[number]>> = {
      Calmness: 'Calm',
      Reflection: 'Nostalgia',
      Relief: 'Resolution',
      Confidence: 'Determination',
      Concern: 'Tension',
      Excitement: 'Surprise'
    }
    const mood = scene?.analysis.emotion ?? 'Neutral',
      emotion = emotions.find((e) => e === mood) ?? fallback[mood] ?? 'Neutral'
    const swap = Math.abs(m?.metadata.rotation ?? 0) % 180 === 90
    const src = {
      width: (swap ? m?.metadata.height : m?.metadata.width) ?? 0,
      height: (swap ? m?.metadata.width : m?.metadata.height) ?? 0
    }
    const transitions = (x.s.transitions ?? []).filter(
      (a) => a.enabled && (a.incomingClipId === c.id || a.outgoingClipId === c.id)
    )
    const titles = matches.flatMap((a) =>
        a.overlays.map((o) => (o.type === 'text' ? o.text.design?.box : undefined)).filter((b) => !!b)
      ),
      cues = matches.flatMap((a) => a.cues.map((q) => q.c.position ?? { x: 0.5, y: 0.85 }))
    const protectedScene = !!(
      t.locked ||
      c.camera?.excluded ||
      matches.some((q) => d.scenes[q.index].locked) ||
      c.camera?.layers.some((l) => l.locked)
    )
    const missing = !src.width || !src.height || !validAsset(x, m?.id ?? '')
    const locked = !!(protectedScene || c.camera?.locked)
    return {
      index,
      c,
      m,
      src,
      protectedScene,
      locked,
      missing,
      protected: existing(c),
      emotion,
      sceneId: r?.id ?? c.id,
      shotId: hint?.shot ?? c.id,
      description: hint?.subject ?? c.name,
      script: r?.script ?? '',
      hint,
      titles,
      cues,
      transitions,
      analysis: scene?.analysis,
      sourceKey: digest([
        m?.id,
        m?.modifiedAt,
        m?.bytes,
        m?.absolutePath,
        src,
        c.sourceInFrame,
        c.sourceOutFrame,
        c.remap,
        c.holdSeconds,
        c.playbackRate
      ])
    }
  })
  return { p, x, revision, rows, format: x.format, fps: x.fps }
}
export type Analysis = ReturnType<typeof analyzeSequence>
export type Scene = Analysis['rows'][number]
export function primary(a: CameraSubject[], k: Preferences) {
  const s = a
    .filter((s) => s.visible)
    .sort(
      (a, b) =>
        Number(b.selected) - Number(a.selected) || b.priority - a.priority || b.confidence - a.confidence
    )
  if (k.reframe === 'Face') return s.find((q) => q.category === 'Face') ?? s[0]
  return s[0]
}
export function framing(r: Scene, format: Size, k: Preferences, subjects: CameraSubject[], fps: number) {
  const { width: w, height: h } = format,
    main = primary(subjects, k),
    group = k.composition === 'Group' || k.reframe === 'Group'
  const ratio = r.src.width / r.src.height,
    fill = Math.max(w / r.src.width, h / r.src.height)
  const points = group ? subjects.filter((s) => s.visible) : main ? [main] : []
  const bound = (n: number) => {
    const time = clipTime(r.c, fps, n)
    if (!points.length || k.reframe === 'Center' || k.reframe === 'Fit' || k.reframe === 'Blur')
      return {
        x:
          k.reframe === 'Center' || k.reframe === 'Fit' || k.reframe === 'Blur'
            ? 0.5
            : (r.hint?.focus[0] ?? 0.5),
        y:
          k.reframe === 'Center' || k.reframe === 'Fit' || k.reframe === 'Blur'
            ? 0.5
            : (r.hint?.focus[1] ?? 0.5)
      }
    const all = points.map((s) => ({ ...sampleAt(s, time), ...{ w: s.box.w, h: s.box.h } }))
    return {
      x: (Math.min(...all.map((a) => a.x - a.w / 2)) + Math.max(...all.map((a) => a.x + a.w / 2))) / 2,
      y: (Math.min(...all.map((a) => a.y - a.h / 2)) + Math.max(...all.map((a) => a.y + a.h / 2))) / 2
    }
  }
  const side = k.gaze === 'Right' ? -1 : k.gaze === 'Left' ? 1 : main && centerOf(main.box).x > 0.5 ? 1 : -1
  const comp = k.composition
  let tx =
    (
      {
        Thirds: 0.5 + side / 6,
        Golden: 0.5 + side * 0.118,
        Left: 0.35,
        Right: 0.65,
        'Lead room': 0.5 + side * 0.15,
        'Negative space': 0.5 + side * 0.21,
        Documentary: 0.5 + side * 0.06,
        Interview: 0.5 + side * 0.13
      } as Partial<Record<string, number>>
    )[comp] ?? 0.5
  let ty =
    (
      {
        Headroom: 0.54,
        Portrait: 0.43,
        Landscape: 0.47,
        Interview: 0.42,
        'Subtitle safe': 0.39,
        Product: 0.48
      } as Partial<Record<string, number>>
    )[comp] ?? 0.5
  if (r.cues.length) ty = Math.min(ty, 0.44)
  const title = r.titles.find((t) => Math.abs(t.x - 0.5) > 0.15)
  if (title) tx = title.x < 0.5 ? 0.66 : 0.34
  if (!main || k.reframe === 'Center' || k.reframe === 'Fit' || k.reframe === 'Blur' || group) {
    tx = 0.5
    ty = 0.5
  }
  const move = points.some((s) => s.samples.length > 0)
  const last = r.c.durationFrames - 1,
    step = move ? Math.max(1, Math.ceil(last / 4000), Math.round(fps / 12)) : Math.max(1, last)
  let prev = bound(0)
  const focus = []
  for (let n = 0; n <= last; n = Math.min(last, n + step)) {
    const pos = bound(Math.min(last, n + Math.round(k.tracking.ahead * fps)))
    if (n) prev = steady(prev, pos, Math.min(step, n) / fps, k.tracking)
    focus.push({ frame: n, x: clamp(prev.x), y: clamp(prev.y) })
    if (n === last || !move) break
  }
  return {
    focus,
    tx: (tx - 0.5) * w,
    ty: (ty - 0.5) * h,
    main,
    group,
    move,
    fill,
    ratio,
    safeZoom: Math.min(k.maxZoom, Math.max(1.035, 1.12 / fill))
  }
}
