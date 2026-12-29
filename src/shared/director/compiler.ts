import { linkCopy } from './duplicate'
import {
  active,
  initialTransform,
  projectSchema,
  contentLength,
  type Project,
  type Sequence
} from '../project'
import { preset } from '../camera/presets'
import { standard } from '../transitions/registry'
import { place, measure, checkLinks } from '../transitions/timing'
import { template } from '../titles/templates'
import { titleClip } from '../titles/plan'
import { highlight } from '../subtitles/model'
import { frameToSample } from '../audio/clock'
import { channelFor } from '../mixer/board'
import { strip } from '../mixer/schema'
import { dot, putLane } from '../mixer/automation'
import { empty } from '../ai/project'
import { revision, mediaRevision } from '../duck/model'
import { validateAudioAutomationPlan } from '../duck/plan'
import { outputKey } from '../production/pipeline'
import { context } from './context'
import { plan, uid, validAsset } from './plan'
import { decision, version, type Version } from './model'

export { compileGraphics } from '../graphics/compiler'
export { applyPlans as compileCameraDirection } from '../cinematic/compiler'
export function archive(p: Project, input: Version) {
  const v = version.parse(input),
    ai = p.ai ?? empty()
  if (v.project !== p.id) throw Error('stale')
  const versions = [
    v,
    ...(ai.director?.versions ?? []).filter(
      (y) => !(v.id === y.id && y.name === v.name && v.output === y.output)
    )
  ]
  if (versions.length > 30) throw Error('historyFull')
  return { ...p, ai: { ...ai, director: { v: 1 as const, versions } } }
}
export function compile(
  p: Project,
  v: Version,
  ids: string[],
  options: { preview?: boolean; offline?: string[]; duplicate?: (s: Sequence) => Sequence } = {}
): Project {
  const x = context(p, options.offline),
    draft = plan(x, v),
    selected = new Set(ids),
    actions = decision.array().parse(draft.actions.filter((a) => selected.has(a.id)))
  if (
    !actions.length ||
    actions.length !== ids.length ||
    v.applied ||
    (!options.preview && v.config.mode === 'Advisor')
  )
    throw Error('approval')
  const working = structuredClone(p),
    s = active(working),
    hz = x.format.sampleRate,
    tracks = new Map(s.tracks.map((t) => [t.id, t])),
    clips = new Map(s.tracks.flatMap((t) => t.clips.map((c) => [c.id, c] as const))),
    rows = new Map(draft.scenes.map((r) => [r.id, r])),
    dots: ReturnType<typeof dot>[] = [],
    music = x.music && tracks.get(x.music.id),
    fader = music && channelFor(music)
  for (const a of actions) {
    const row = rows.get(a.scene)!,
      clip = clips.get(a.target),
      track = tracks.get(a.target),
      id = uid([v.id, a.id])
    if (!options.preview && a.status !== 'Approved') throw Error('approval')
    if (
      a.method === 'review' ||
      a.status === 'Rejected' ||
      row.locked ||
      row.warnings.some((w) => w === 'range' || w === 'missing')
    )
      throw Error('conflict')
    if (clip && (tracks.get(clip.trackId)?.locked || !validAsset(x, clip.assetId ?? '')))
      throw Error('conflict')
    const [param, scale] = a.after.split(' ')
    switch (a.method) {
      case 'camera':
        if (
          !clip ||
          clip.camera ||
          clip.keyframes.length ||
          (scale !== 'normal' && scale !== 'minimal' && scale !== 'subtle' && scale !== 'dynamic')
        )
          throw Error('cameraInvalid')
        clip.camera = preset(Number(param), clip.durationFrames, x.format, x.fps, id, scale)
        break
      case 'transition': {
        const cut = x.edges.get(a.target),
          list = (s.transitions ??= []),
          n = parseInt(a.after.split(' · ')[1]),
          r = { ...standard(Number(param), x.fps), durationFrames: n }
        if (
          !cut ||
          cut.track.locked ||
          !cut.out ||
          !validAsset(x, cut.out.assetId ?? '') ||
          measure(working, cut, r, list).duration !== n
        )
          throw Error('transitionRange')
        s.transitions = [...list, place(working, cut, r, list, id, 'director')]
        break
      }
      case 'graphic': {
        if (
          !track ||
          track.locked ||
          track.clips.some((c) => c.startFrame < row.end && c.startFrame + c.durationFrames > row.start)
        )
          throw Error('conflict')
        const duration = Math.min(row.end - row.start, Math.round(x.fps * (row.portrait ? 2 : 3.3))),
          f = template(1, a.after, x.fps)
        f.size = row.portrait ? 54 : 48
        f.design.align = 'center'
        Object.assign(f.design.box, { x: 0.5, y: row.portrait ? 0.64 : 0.68, w: 0.74, h: 0.1 })
        Object.assign(f.design.back, {
          kind: a.kind === 'AddGraphic' ? 'panel' : 'round',
          color: '#0f1d32',
          alpha: 0.96,
          width: 2,
          border: '#76d9cf',
          pad: 16
        })
        f.color = a.kind === 'HighlightKeyword' ? '#ffe98b' : '#ffffff'
        track.clips.push(titleClip(f, track.id, row.start, duration, id))
        track.clips.sort((a, b) => a.startFrame - b.startFrame)
        break
      }
      case 'caption': {
        const ct = s.captions?.tracks.find((t) => t.id === a.dependencies[0]),
          q = ct?.cues.find((c) => c.id === a.target)
        if (!q || ct?.locked || q.locked || q.highlight) throw Error('conflict')
        q.highlight = highlight.parse({
          mode: 'current',
          effect: 'color',
          active: a.after,
          completed: '#ffffff',
          upcoming: '#e0e4f2',
          scale: 1.18,
          duration: 0.2,
          speed: 1,
          ease: 'smooth',
          fill: 'word',
          reverse: false,
          soft: 0,
          glow: 0,
          offset: 0,
          words: 0,
          start: 0,
          end: 0
        })
        break
      }
      case 'music': {
        if (!fader || !music || music.locked || music.clips.some((q) => !validAsset(x, q.assetId ?? '')))
          throw Error('conflict')
        const at = (f: number) => frameToSample(f, x.format.frameRate, hz),
          a0 = at(row.start),
          a1 = at(row.end) - 1,
          base = fader.faderDb,
          gain = base + Number(a.after)
        for (const [j, [sample, value]] of [
          [a0, base],
          [a0 + 0.24 * hz, gain],
          [a1 - 0.24 * hz, gain],
          [a1, base]
        ].entries())
          dots.push({ ...dot(sample, value), id: id + '-' + j })
        break
      }
      case 'sfx': {
        const m = x.assets.get(a.dependencies[0])
        if (
          !track ||
          track.locked ||
          !m ||
          !validAsset(x, m.id) ||
          s.autoMix?.config.enabled ||
          track.clips.some((q) => q.startFrame < row.end && q.startFrame + q.durationFrames > row.start)
        )
          throw Error('conflict')
        const n = Math.floor((m.metadata.duration ?? 0) * x.fps)
        if (n < 1 || row.start + n > row.end) throw Error('range')
        track.clips.push({
          id,
          type: 'audio',
          trackId: track.id,
          startFrame: row.start,
          durationFrames: n,
          name: m.name,
          assetId: m.id,
          enabled: true,
          transform: { ...initialTransform },
          sourceInFrame: 0,
          sourceOutFrame: n,
          sourceSeconds: { start: 0, end: n / x.fps },
          effects: [],
          keyframes: [],
          audio: { gainDb: -20, fadeIn: 0.01, fadeOut: 0.05, pan: 0, muted: false }
        })
        track.clips.sort((a, b) => a.startFrame - b.startFrame)
        break
      }
      case 'media':
        if (
          !clip ||
          clip.type !== 'image' ||
          !validAsset(x, a.dependencies[1]) ||
          actions.some((d) => d.method === 'camera' && d.target === a.target)
        )
          throw Error('conflict')
        clip.assetId = a.dependencies[1]
        clip.name = x.assets.get(clip.assetId)!.name
        break
      default:
        throw Error('unsupported')
    }
  }
  if (music && fader && dots.length) music.strip = strip.strip().parse(putLane(fader, 'fader', hz, dots))
  // Only additive music attenuation and styling may change the mix digest.
  // Never bless a stale analysis. Regions, source clips, levels and envelopes are immutable.
  if (s.autoMix?.config.enabled) {
    const mix = validateAudioAutomationPlan(s.autoMix, x.s)
    if (mix.mediaRevision && mix.mediaRevision !== mediaRevision(p)) throw Error('staleAutoMix')
    s.autoMix = validateAudioAutomationPlan({ ...mix, sourceRevision: revision(s) }, s)
  }
  if (options.duplicate) {
    const copy = options.duplicate(s)
    working.sequences = [...p.sequences, copy]
    working.activeSequenceId = copy.id
    linkCopy(working, s, copy)
  }
  if (contentLength(active(working)) !== x.frames || !checkLinks(working)) throw Error('conflict')
  const result = options.preview
    ? working
    : archive(working, {
        ...v,
        applied: Date.now(),
        input: x.timeline,
        hadStrip: !!x.music?.strip,
        output: outputKey(working),
        changes: [...new Set(actions.map((a) => a.scene))],
        receipt: actions.map((a) => ({ ...a, status: 'Applied' }))
      })
  return projectSchema.parse(result)
}
