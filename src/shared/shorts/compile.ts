import {
  active,
  newProject,
  initialTransform,
  sequenceSettings,
  projectSchema,
  type TimelineClip,
  type Project,
  type MediaAsset
} from '../project'
import { buildRequest, rational, type Shot } from '../oneclick/model'
import { duckMusic } from '../oneclick/tracks'
import { finish, fileName } from '../oneclick/finish'
import { restrictions } from '../oneclick/evidence'
import { gate } from '../oneclick/gate'
import { outputKey } from '../production/pipeline'
import { revision, type Context } from './context'
import {
  rate,
  frameCount,
  uid,
  candidate,
  settings,
  type Candidate,
  type ShortsSequencePlan,
  type Segment
} from './schema'
import { allocate, protect } from './select'
import { criteria } from './ranking'
import { graphics } from './graphics'
import { captions } from './captions'
import { smooth, transform } from './reframe'
export function build(
  a: Context,
  raw: Candidate,
  name = '',
  offline: string[] = [],
  extra: MediaAsset[] = []
) {
  const started = Date.now(),
    c = candidate.parse(raw),
    o = settings.parse(c.options ?? a.r.options),
    f = rate(o),
    n = frameCount(o)
  if (
    a.r.sourceRevision !== revision(a.p) ||
    a.r.sourceSequenceId !== active(a.p).id ||
    a.r.sourceProjectId !== a.p.id
  )
    throw Error('stale')
  if (
    c.status === 'Rejected' ||
    !c.title.trim() ||
    c.segments.some((x) => x.to > a.r.sourceFrames || x.from > x.to)
  )
    throw Error('invalid')
  const assets = [...a.p.mediaAssets, ...extra]
  const rows = allocate({ ...a, p: { ...a.p, mediaAssets: assets } }, c)
  const p = newProject(fileName(name || c.title), {
    ...sequenceSettings(a.p),
    width: o.width,
    height: o.height,
    frameRate: rational(o.fps),
    sampleRate: 48000,
    channels: 'stereo',
    background: [6, 7].includes(o.style) ? '#261b15' : '#091827'
  })
  const s = active(p),
    warn = new Set(c.warnings),
    path = smooth(a.subjectTracking, o, a.fps)
  const mapping: ShortsSequencePlan['mapping'] = []
  const shots: Shot[] = []
  const get = (id: string) => {
    const m = assets.find((v) => v.id === id)
    if (!m || offline.includes(m.id) || m.preview === 'unsupported') throw Error('missing')
    if (!p.mediaAssets.some((x) => x.id === id)) p.mediaAssets.push({ ...m, folderId: null })
    return m
  }
  const put = (id: string, t: string, start: number, length: number, source: number, x: Segment) => {
    const m = get(id),
      audio = t.startsWith('A')
    if (m.type === 'subtitle' || (audio ? m.type === 'image' : m.type === 'audio')) throw Error('media')
    const from = Math.round(source * f)
    const base = {
      id: uid(),
      name: m.name,
      trackId: t,
      assetId: id,
      startFrame: start,
      durationFrames: length,
      sourceInFrame: from,
      sourceOutFrame: from + length,
      enabled: true,
      effects: [],
      keyframes: [],
      transform: { ...initialTransform }
    }
    const clip: TimelineClip = audio
      ? {
          ...base,
          type: 'audio',
          audio: {
            gainDb: t === 'A2' ? -20 : o.gain,
            pan: 0,
            muted: false,
            fadeIn: Math.min(0.015, length / f / 6),
            fadeOut: Math.min(0.04, length / f / 6)
          }
        }
      : { ...base, type: m.type === 'image' ? 'image' : 'video' }
    if (!audio) {
      if ((m.metadata.width || o.width) < o.width * 0.8 || (m.metadata.height || o.height) < o.height * 0.7)
        warn.add('resolution')
      const focus = a.scan?.focus?.[m.id]
      transform(
        clip,
        m,
        x,
        focus !== undefined && o.focusX === 0.5 && !o.regions.length && ['Auto', 'Subject'].includes(o.layout)
          ? { ...o, focusX: focus }
          : o,
        path,
        a.fps
      )
    }
    s.tracks.find((v) => v.id === t)!.clips.push(clip)
    if (!audio && t === 'V1' && !x.rank && (o.layout === 'Inset' || o.layout === 'Split')) {
      const detail = { ...structuredClone(clip), id: uid(), trackId: 'V2' }
      const split = o.layout === 'Split'
      transform(clip, m, x, { ...o, layout: split ? 'Fit' : 'Subject' }, path, a.fps)
      if (split) clip.transform.y = (o.ratio * 0.5 - 0.5) * o.height
      const fit = Math.min(
        o.width / (m.metadata.width || o.width),
        o.height / (m.metadata.height || o.height)
      )
      const height = (m.metadata.height || o.height) * fit
      const scale = split
        ? Math.max(1, ((1 - o.ratio) * o.height) / height)
        : Math.min(0.41, (0.24 * o.height) / height)
      if (split) {
        const half = Math.max(0, 1 - ((1 - o.ratio) * o.height) / (scale * height)) * 50
        detail.transform.top = detail.transform.bottom = half
        detail.transform.x =
          (0.5 - o.focusX) * Math.max(0, (m.metadata.width || o.width) * fit * scale - o.width)
      }
      if (split)
        clip.transform.scaleX = clip.transform.scaleY = 100 * Math.min(1, (o.ratio * o.height) / height)
      Object.assign(detail.transform, {
        scaleX: 100 * scale,
        scaleY: 100 * scale,
        x: split ? detail.transform.x : 0.14 * o.width,
        y: split ? o.ratio * 0.5 * o.height : -0.12 * o.height
      })
      s.tracks.find((v) => v.id === 'V2')!.clips.push(detail)
    }
    return clip
  }
  for (const [i, x] of rows.entries()) {
    const id = uid(),
      end = x.offset + x.span
    if (x.kind === 'Source' && a.media?.metadata.variableFrameRate) warn.add('vfr')
    if (x.kind === 'Source' && a.media?.metadata.rotation) warn.add('rotation')
    if (x.rank) {
      const item = a.rankingData?.snapshot.find((v) => v.id === x.item)
      if (!item || item.rank !== x.rank || item.title !== x.topic || item.score !== x.score)
        throw Error('ranking')
    }
    if (x.caption && protect(x.caption).join('|') !== protect(x.text).join('|')) throw Error('context')
    if (x.kind === 'Source') {
      if (x.to <= x.from) throw Error('duration')
      const prior = s.tracks.reduce((n, t) => n + t.clips.length, 0)
      const len = Math.max(1, Math.round(((x.to - x.from) * f) / a.fps))
      if (a.media) {
        if (a.media.type !== 'audio') put(a.media.id, 'V1', x.offset, len, x.from / a.fps, x)
        if (o.audio === 'Original' && (a.media.type === 'audio' || a.media.metadata.hasAudio))
          put(a.media.id, 'A1', x.offset, len, x.from / a.fps, x)
      } else {
        for (const track of active(a.p).tracks.filter(
          (t) =>
            (t.enabled !== false && t.id === 'V1') ||
            (t.id === 'A1' && !t.muted && t.enabled !== false && o.audio === 'Original')
        )) {
          for (const clip of track.clips) {
            const from = Math.max(clip.startFrame, x.from),
              to = Math.min(clip.startFrame + clip.durationFrames, x.to)
            if (!clip.enabled || from >= to || !clip.assetId) continue
            if (clip.remap || (clip.playbackRate && clip.playbackRate !== 1) || clip.holdSeconds)
              throw Error('remap')
            const start = Math.round(((from - x.from) * f) / a.fps),
              duration = Math.round(((to - x.from) * f) / a.fps) - start
            const src = clip.sourceRate ?? a.r.sourceRate
            if (duration)
              put(
                clip.assetId,
                track.id,
                x.offset + start,
                duration,
                (clip.sourceSeconds?.start ?? (clip.sourceInFrame * src.den) / src.num) +
                  (from - clip.startFrame) / a.fps,
                x
              )
          }
        }
      }
      if (!a.media && prior === s.tracks.reduce((n, t) => n + t.clips.length, 0) && !x.text)
        throw Error('missing')
      if (o.audio === 'Local' && x.voice)
        put(
          x.voice,
          'A1',
          x.offset,
          Math.min(x.span, Math.ceil((get(x.voice).metadata.duration ?? 0) * f)),
          0,
          x
        )
      if (len < x.span) {
        warn.add('tail')
        mapping.push(
          {
            from: x.from,
            to: x.to,
            start: x.offset,
            end: x.offset + len,
            kind: x.kind,
            sourceId: x.sourceId,
            media: x.visual,
            rate: 1
          },
          {
            from: null,
            to: null,
            start: x.offset + len,
            end,
            kind: 'Generated',
            sourceId: '',
            media: '',
            rate: 0
          }
        )
      } else
        mapping.push({
          from: x.from,
          to: x.to,
          start: x.offset,
          end,
          kind: x.kind,
          sourceId: x.sourceId,
          media: x.visual,
          rate: 1
        })
    } else {
      if (x.visual && get(x.visual).type === 'image') put(x.visual, 'V1', x.offset, x.span, 0, x)
      if (x.voice && o.audio !== 'Silent')
        put(
          x.voice,
          'A1',
          x.offset,
          Math.min(x.span, Math.ceil((get(x.voice).metadata.duration ?? 0) * f)),
          0,
          x
        )
      const generated = x.to === x.from
      mapping.push({
        from: generated ? null : x.from,
        to: generated ? null : x.to,
        start: x.offset,
        end,
        kind: x.kind,
        sourceId: x.sourceId,
        media: x.visual,
        rate: generated ? 0 : (((x.to - x.from) / a.fps) * f) / x.span
      })
    }
    if (x.span < f && o.mode !== 'Quiz') warn.add('fast')
    if (x.caption.length / (x.span / f) > 12) warn.add('reading')
    s.markers.push({
      id: uid(),
      name: (x.title || c.title).slice(0, 90),
      frame: x.offset,
      durationFrames: x.span
    })
    shots.push({
      id,
      chapter: x.chapter || String(i + 1),
      heading: x.title,
      script: x.text,
      caption: x.caption,
      spoken: x.text,
      media: x.visual,
      voice: o.audio === 'Silent' ? '' : x.voice,
      start: x.offset,
      frames: x.span,
      choices: x.visual ? [x.visual] : [],
      prompt: '',
      locked: x.locked
    })
  }
  if (o.music)
    put(o.music, 'A2', 0, Math.min(n, Math.floor((get(o.music).metadata.duration ?? 0) * f)), 0, rows[0])
  if (o.music) duckMusic(p, n)
  if (
    (p.mediaAssets.length && !o.rights) ||
    restrictions(a.p, new Set(p.mediaAssets.map((m) => m.id))).length
  )
    throw Error('rights')
  captions(p, a, o, c, rows)
  const q = graphics(p, a, o, c, rows)
  const target = active(q)
  const source = [...new Set([...a.sourceReferences, ...rows.map((x) => x.reference)].filter(Boolean))]
    .join('\n')
    .slice(0, 4000)
  if (
    !source &&
    !o.sample &&
    rows.some((x) => x.rank || x.kind === 'Chart' || /\d+\s*(?:%|만 원|억 원)/.test(x.text))
  )
    throw Error('source')
  const r = buildRequest({
    topic: c.title,
    title: q.name,
    projectId: q.id,
    sourceId: a.p.id,
    source,
    productionMode: 'Semi',
    inputType: 'Existing',
    contentType: 11,
    targetDuration: o.duration,
    width: o.width,
    height: o.height,
    frameRate: o.fps,
    language: o.language,
    approved: c.status === 'Approved',
    rights: o.rights,
    sample: o.sample,
    copyMedia: o.copy,
    quality: o.quality,
    subtitles: target.captions ? 'Auto' : 'Off',
    narration: target.tracks.find((t) => t.id === 'A1')?.clips.length ? 'Recorded' : 'None',
    script: rows
      .map((x) => x.text)
      .join('\n')
      .slice(0, 160000),
    assets: q.mediaAssets.map((v) => v.id)
  })
  target.shorts = {
    id: r.id,
    request: { ...a.r, options: o },
    candidate: { ...c, segments: rows, duration: n, options: undefined },
    sequence: target.id,
    mapping,
    tracking: path.slice(0, 5000),
    revision: outputKey(q),
    stage: 'validated',
    criteria: criteria(a),
    diagnostics: [...warn],
    elapsed: Date.now() - started
  }
  const out = finish(projectSchema.parse(q), r, outputKey(a.p), started, offline, shots, [...warn])
  const check = gate(out, offline)
  if (check.blocked) throw Error(check.findings.find((x) => x.level === 'Blocked')?.code ?? 'review')
  return out
}
export function addSequences(p: Project, projects: Project[]) {
  const q = structuredClone(p)
  for (const v of projects) {
    const s = active(v)
    if (
      !s.shorts ||
      s.shorts.request.sourceRevision !== revision(p) ||
      s.shorts.request.sourceProjectId !== p.id ||
      q.sequences.some((x) => x.id === s.id)
    )
      throw Error('stale')
    for (const m of v.mediaAssets) if (!q.mediaAssets.some((n) => n.id === m.id)) q.mediaAssets.push(m)
    q.sequences.push({ ...s, settings: v.settings, name: v.name })
    q.activeSequenceId = s.id
  }
  return projectSchema.parse(q)
}
