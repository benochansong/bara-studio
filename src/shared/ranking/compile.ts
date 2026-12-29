import {
  newProject,
  active,
  initialTransform,
  projectSchema,
  sequenceSettings,
  type Project,
  type TimelineClip
} from '../project'
import { analyze } from '../graphics/director'
import { compileGraphics } from '../graphics/compiler'
import { type MotionGraphicPlan } from '../graphics/model'
import { emptyBook, freshTrack, makeCue } from '../subtitles/model'
import { generate } from '../cinematic/planner'
import { base as cameraDefaults } from '../cinematic/schema'
import { analyzeSequence } from '../cinematic/analyze'
import { boardFor } from '../mixer/board'
import { digest } from '../duck/model'
import { initialRoles, productionDuck } from '../duck/presets'
import {
  createAudioAutomationPlan,
  regenerateAudioAutomationPlan,
  applyAudioAutomationPlan
} from '../duck/plan'
import { interval } from '../duck/detect'
import { frameToSample } from '../audio/clock'
import { type RankingProject as R, on, uid, fps } from './model'
import { graphic } from './graphics'
import { checkPlan } from './planning'
export function compile(p: Project, input: R, offline: string[] = []) {
  checkPlan(p, input)
  const r = structuredClone(input),
    rate = fps(r)
  const format = { ...sequenceSettings(p), width: r.width, height: r.height, frameRate: r.frameRate }
  const base = structuredClone(p),
    seq = active(newProject('Ranking', format)),
    old = active(p)
  seq.name = r.title.slice(0, 100)
  seq.settings = format
  base.sequences.push(seq)
  base.activeSequenceId = seq.id
  const assets = new Map(p.mediaAssets.map((a) => [a.id, a])),
    safe = (id: string) => !offline.includes(id) && assets.has(id)
  const book = emptyBook(seq)
  book.tracks[0] = freshTrack(seq.id, 1, r.language, 'S1')
  const second = freshTrack(seq.id, 2, r.language === 'ko' ? 'en' : 'ko', 'S2')
  const put = (
    id: string,
    trackId: string,
    startFrame: number,
    length: number,
    group: string,
    gainDb = 0,
    camera = -1
  ) => {
    const a = assets.get(id)
    if (!a || !safe(id) || (!r.allowed.includes(id) && trackId !== 'A1')) throw Error('asset')
    const frames = a.type === 'image' ? length : Math.ceil((a.metadata.duration ?? 0) * rate)
    if (frames < 1 || (trackId === 'A1' && frames > length)) throw Error('audio')
    const durationFrames = Math.min(frames, length)
    const b = {
      id: uid(),
      trackId,
      name: a.name,
      assetId: id,
      startFrame,
      durationFrames,
      sourceInFrame: 0,
      sourceOutFrame: durationFrames,
      enabled: true,
      effects: [],
      keyframes: [],
      linkedGroupId: group,
      transform: { ...initialTransform }
    }
    let clip: TimelineClip
    if (trackId.startsWith('A') && a.type === 'audio')
      clip = {
        ...b,
        type: 'audio',
        audio: {
          gainDb,
          pan: 0,
          muted: false,
          fadeIn: trackId === 'A1' ? 0 : 0.015,
          fadeOut: trackId === 'A1' ? 0 : Math.min(0.35, durationFrames / rate / 3)
        }
      }
    else if (trackId.startsWith('V') && (a.type === 'image' || a.type === 'video')) {
      clip = { ...b, type: a.type }
      if (camera >= 0 && durationFrames > 4) cameras.set(b.id, camera)
    } else throw Error('asset')
    seq.tracks.find((t) => t.id === trackId)!.clips.push(clip)
  }
  const cameras = new Map<string, number>()
  const groups = new Map<number, string>()
  for (const c of r.chapters) {
    const group = uid()
    seq.markers.push({
      id: uid(),
      name: (
        (c.rank ? '#' + c.rank + '  ' : '') +
          (c.item ? r.snapshot.find((i) => i.id === c.item)?.title : c.scenes[0].heading) || c.id
      ).slice(0, 100),
      frame: c.start,
      durationFrames: c.frames
    })
    for (const s of c.scenes) {
      groups.set(s.start, group)
      if (s.media) put(s.media, 'V1', s.start, s.frames, group, 0, on(r, 'Camera') ? s.camera : -1)
      const start = s.start + s.delay
      if (s.voice && r.voice !== 'None') put(s.voice, 'A1', start, s.frames - s.delay, group, -2)
      if (s.sound && on(r, 'Mix'))
        put(s.sound, 'A3', start, Math.min(s.frames - s.delay, Math.ceil(2 * rate)), group, -16)
      if (on(r, 'Subtitles')) {
        for (const [track, text] of [
          [book.tracks[0], s.caption],
          [second, s.translation]
        ] as const) {
          if (!text.trim()) continue
          const end =
            start +
            Math.min(
              s.frames - s.delay,
              s.voiceFrames ||
                Math.max(
                  Math.ceil(rate * 1.6),
                  Math.ceil((rate * text.length) / (r.language === 'ko' ? 5 : 14))
                )
            )
          const cue = makeCue(track.id, text, start, end, s.voiceKey && s.voice ? 'TTS' : 'Estimated')
          cue.position = { x: 0.5, y: r.vertical ? 0.855 : 0.891 }
          track.cues.push(cue)
        }
      }
    }
  }
  if (second.cues.length) book.tracks.push(second)
  if (book.tracks.some((t) => t.cues.length)) seq.captions = book
  if (on(r, 'Mix')) {
    if (r.music) put(r.music, 'A2', 0, r.actual, uid(), -18)
    if (r.ambience) put(r.ambience, 'A4', 0, r.actual, uid(), -24)
    const speech = seq.tracks.find((t) => t.id === 'A1')!.clips
    if (speech.length && (r.music || r.ambience || r.sound)) {
      const hz = format.sampleRate,
        config = productionDuck(initialRoles(boardFor(seq)))
      const frame = (n: number) => frameToSample(n, format.frameRate, hz)
      const mix = createAudioAutomationPlan(seq, config, hz, frame(r.actual))
      mix.voiceRegions = speech.map((c) =>
        interval('A1', frame(c.startFrame), frame(c.startFrame + c.durationFrames), 'ranking')
      )
      Object.assign(seq, applyAudioAutomationPlan(regenerateAudioAutomationPlan(mix), seq))
    }
  }
  if (cameras.size) {
    const analysis = analyzeSequence(base, offline)
    for (const row of analysis.rows) {
      const route = cameras.get(row.c.id)
      if (route == null) continue
      const spec = generate(
        analysis,
        row,
        { ...cameraDefaults, intensity: Math.round(30 * r.intensity) },
        [],
        route
      )
      const clip = seq.tracks.find((t) => t.id === 'V1')!.clips.find((c) => c.id === row.c.id)!
      clip.camera = spec.camera
    }
  }
  const a = analyze(base, offline),
    plans: MotionGraphicPlan[] = [],
    previous = new Map(
      old.tracks
        .flatMap((t) => t.clips)
        .flatMap((c) =>
          c.type === 'text' && c.text.motionGraphic
            ? [[c.text.motionGraphic.sceneId, c.text.motionGraphic] as const]
            : []
        )
    )
  r.manifest = {}
  const titles = new Set<number>()
  for (const c of r.chapters)
    for (const s of c.scenes) {
      const chart = ['Metric', 'Compare', 'Trend', 'Race'].includes(s.kind)
      if (!on(r, 'Graphics') && !(on(r, 'Charts') && chart)) continue
      const prior = previous.get(s.id)
      const key = digest([
        r.summary,
        r.closing,
        s.kind,
        s.heading,
        s.text,
        s.caption,
        s.frames,
        s.reveal,
        s.transition,
        s.media,
        s.key,
        r.style,
        r.format,
        r.intensity,
        r.accent,
        r.suspense,
        r.language,
        r.width,
        r.height,
        rate,
        r.criteria,
        r.protect,
        r.auto,
        r.snapshot.length,
        chart || !c.item ? r.snapshot : r.snapshot.find((x) => x.id === c.item)
      ])
      const doc =
        prior && old.ranking?.manifest[s.id] === key
          ? {
              ...structuredClone(prior),
              id: uid(),
              startFrame: s.start,
              endFrame: s.start + s.frames,
              sourceRevision: a.revision,
              sequenceId: seq.id,
              clipId: seq.id
            }
          : graphic(a, r, c, s)
      doc.sceneId = s.id
      r.manifest[s.id] = key
      if (['Intro', 'Reveal', 'Podium', 'Closing', 'Countdown'].includes(s.kind)) titles.add(s.start)
      plans.push({
        document: doc,
        source: 'Script',
        reason: 'Ranking',
        status: 'Approved',
        confidence: 1,
        warnings: []
      })
    }
  const result = plans.length ? compileGraphics(base, plans, offline) : base,
    sequence = active(result)
  const t = sequence.tracks.find((t) => t.id === 'V3')!,
    v4 = sequence.tracks.find((t) => t.id === 'V4')!
  for (const clip of t.clips) {
    clip.linkedGroupId = groups.get(clip.startFrame)
    if (titles.has(clip.startFrame)) {
      clip.trackId = 'V4'
      v4.clips.push(clip)
    }
  }
  t.clips = t.clips.filter((c) => c.trackId === 'V3')
  const linked = sequence.tracks.flatMap((t) => t.clips)
  const counts = new Map<string, number>()
  for (const c of linked)
    if (c.linkedGroupId) counts.set(c.linkedGroupId, (counts.get(c.linkedGroupId) ?? 0) + 1)
  for (const c of linked) if (c.linkedGroupId && counts.get(c.linkedGroupId) === 1) delete c.linkedGroupId
  r.sequenceId = sequence.id
  r.status = 'Applied'
  r.updatedAt = new Date().toISOString()
  sequence.ranking = r
  return projectSchema.parse(result)
}
