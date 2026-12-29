import { active, initialTransform, projectSchema, type Project, type TimelineTrack } from '../project'
import type { Title } from '../titles/model'
import { digest } from '../duck/model'
import { analyze } from './director'
import { planSchema, uid, type MotionGraphicPlan } from './model'
export function compileGraphics(p: Project, input: MotionGraphicPlan[], offline: string[] = []) {
  const a = analyze(p, offline),
    out = structuredClone(p),
    s = active(out),
    now = new Date().toISOString(),
    used = new Set<string>()
  if (!input.length) throw Error('empty')
  for (const value of input) {
    const q = planSchema.parse(value),
      d = q.document
    if (
      q.status !== 'Approved' ||
      d.projectId !== p.id ||
      d.sourceRevision !== a.revision ||
      d.sequenceId !== s.id ||
      used.has(q.replace ?? d.id)
    )
      throw Error('stale')
    used.add(q.replace ?? d.id)
    const row = a.rows.find((r) => r.c.id === d.clipId)
    if (
      d.layers.some(
        (l) =>
          l.space !== 'screen' &&
          (!row ||
            row.missing ||
            (l.space === 'subject' && !row.c.camera?.direction?.subjects.some((v) => v.id === d.subject)))
      )
    )
      throw Error('tracking')
    if (
      d.layers.some(
        (l) =>
          l.type === 'image' &&
          (!l.asset || offline.includes(l.asset) || a.x.assets.get(l.asset)?.type !== 'image')
      )
    )
      throw Error('asset')
    const len = d.endFrame - d.startFrame
    const open = (t: TimelineTrack) =>
      !t.locked &&
      t.visible &&
      t.enabled !== false &&
      !t.clips.some(
        (c) =>
          c.id !== q.replace && c.startFrame < d.endFrame && c.startFrame + c.durationFrames > d.startFrame
      )
    let t = q.replace
      ? s.tracks.find((t) => t.clips.some((c) => c.id === q.replace))
      : s.tracks.find((t) => t.kind === 'video' && (t.id === 'V3' || t.name === 'graphics') && open(t))
    const prev = t?.clips.find((c) => c.id === q.replace)
    if (q.replace) {
      if (!t || !open(t) || prev?.type !== 'text' || !prev.text.motionGraphic || prev.text.design?.locked)
        throw Error('locked')
      const before = prev.text.motionGraphic
      if (
        before.locked ||
        (before.timeLocked && (d.startFrame !== prev.startFrame || len !== prev.durationFrames)) ||
        before.layers.some(
          (l) => l.locked && digest(l) !== digest({ ...d.layers.find((a) => a.id === l.id), locked: true })
        )
      )
        throw Error('locked')
    }
    if (!t) {
      const base = s.tracks.find((v) => v.kind === 'video')
      if (!base) throw Error('track')
      t = {
        id: uid(),
        kind: 'video',
        name: 'graphics',
        locked: false,
        visible: true,
        muted: false,
        solo: false,
        clips: []
      }
      s.tracks.splice(Math.max(0, s.tracks.indexOf(base) + (base.name === 'titles' ? 1 : 0)), 0, t)
    }
    if (
      prev &&
      prev.type === 'text' &&
      (prev.animation ||
        prev.keyframes.length ||
        s.transitions?.some((v) => v.incomingClipId === prev.id || v.outgoingClipId === prev.id)) &&
      (prev.durationFrames !== len || prev.startFrame !== d.startFrame)
    )
      throw Error('time')
    const title = d.layers.find((l) => l.role === 'title')?.text || d.name
    const clip: Title = {
      ...(prev?.type === 'text'
        ? prev
        : { id: uid(), transform: { ...initialTransform }, enabled: true, effects: [], keyframes: [] }),
      type: 'text',
      assetId: null,
      trackId: t.id,
      name: title.slice(0, 100),
      startFrame: d.startFrame,
      durationFrames: len,
      sourceInFrame: 0,
      sourceOutFrame: len,
      text: {
        font: 'Malgun Gothic',
        color: d.brand.text,
        size: 50,
        value: title,
        motionGraphic: { ...d, updatedAt: now }
      }
    }
    t.clips = t.clips
      .filter((v) => v.id !== q.replace)
      .concat(clip)
      .sort((x, y) => x.startFrame - y.startFrame)
  }
  s.updatedAt = out.updatedAt = now
  return projectSchema.parse(out)
}
