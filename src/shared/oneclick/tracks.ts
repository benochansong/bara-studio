import { active, initialTransform, type Project, type TimelineClip } from '../project'
import { emptyBook, freshTrack, makeCue } from '../subtitles/model'
import { analyzeSequence } from '../cinematic/analyze'
import { generate } from '../cinematic/planner'
import { base } from '../cinematic/schema'
import { boardFor } from '../mixer/board'
import { initialRoles, productionDuck } from '../duck/presets'
import {
  createAudioAutomationPlan,
  regenerateAudioAutomationPlan,
  applyAudioAutomationPlan
} from '../duck/plan'
import { interval } from '../duck/detect'
import { frameToSample } from '../audio/clock'
import { type Request, type Shot } from './model'
export function tracks(p: Project, r: Request, shots: Shot[], n: number) {
  const s = active(p),
    fmt = p.settings,
    fps = fmt.frameRate.num / fmt.frameRate.den,
    book = emptyBook(s)
  const translations = r.translation.split(/\r?\n/).filter((x) => x.trim())
  book.tracks = [freshTrack(s.id, 1, r.language, 'S1')]
  if (r.subtitles === 'Bilingual') {
    if (translations.length !== shots.length) throw Error('translation')
    book.tracks.push(freshTrack(s.id, 2, r.language === 'ko' ? 'en' : 'ko', 'S2'))
  }
  const put = (
    id: string,
    trackId: string,
    startFrame: number,
    frames: number,
    linkedGroupId?: string,
    gainDb = 0
  ) => {
    const a = p.mediaAssets.find((a) => a.id === id)
    if (!a || a.type === 'subtitle') throw Error('missing')
    const durationFrames =
      a.type === 'image' ? frames : Math.min(frames, Math.ceil((a.metadata.duration ?? 0) * fps))
    if (
      !durationFrames ||
      (trackId === 'V1' && durationFrames < frames) ||
      (trackId === 'A1' && Math.ceil((a.metadata.duration ?? 0) * fps) > frames)
    )
      throw Error('duration')
    const b = {
      id: crypto.randomUUID(),
      trackId,
      startFrame,
      durationFrames,
      linkedGroupId,
      name: a.name,
      assetId: a.id,
      sourceInFrame: 0,
      sourceOutFrame: durationFrames,
      enabled: true,
      effects: [],
      keyframes: [],
      transform: { ...initialTransform }
    }
    const c: TimelineClip =
      a.type === 'audio'
        ? {
            ...b,
            type: a.type,
            audio: {
              pan: 0,
              muted: false,
              gainDb,
              fadeIn: trackId === 'A1' ? 0 : 0.02,
              fadeOut: trackId === 'A1' ? 0 : Math.min(0.4, durationFrames / fps / 3)
            }
          }
        : { ...b, type: a.type }
    s.tracks.find((t) => t.id === trackId)!.clips.push(c)
    return durationFrames
  }
  for (const [i, x] of shots.entries()) {
    if (!i || shots[i - 1].chapter !== x.chapter)
      s.markers.push({
        id: crypto.randomUUID(),
        name: x.heading.slice(0, 95) || x.chapter,
        frame: x.start,
        durationFrames: x.frames
      })
    if (x.media) put(x.media, 'V1', x.start, x.frames, x.id)
    const spoken = x.voice ? put(x.voice, 'A1', x.start, x.frames, x.id, -2) : x.frames
    if (r.subtitles !== 'Off' && r.auto.includes('Subtitles')) {
      for (const [j, t] of book.tracks.entries()) {
        const cue = makeCue(
          t.id,
          j ? translations[i] : x.caption,
          x.start,
          x.start + spoken,
          x.voice ? 'TTS' : 'Estimated'
        )
        cue.position = { x: 0.5, y: r.height > r.width ? 0.86 : j ? 0.94 : 0.892 }
        t.cues.push(cue)
      }
    }
  }
  if (book.tracks[0].cues.length) s.captions = book
  if (r.narration === 'Recorded') put(r.recording, 'A1', 0, n, undefined, -2)
  if (r.auto.includes('Mix')) {
    if (r.music) put(r.music, 'A2', 0, n, undefined, -18)
    if (r.sound) put(r.sound, 'A3', 0, n, undefined, -17)
    if (r.ambience) put(r.ambience, 'A4', 0, n, undefined, -24)
    if (r.music || r.ambience || r.sound) duckMusic(p, n)
  }
  if (r.auto.includes('Camera')) {
    const analysis = analyzeSequence(p)
    for (const [i, row] of analysis.rows.entries()) {
      const c = s.tracks.find((t) => t.id === 'V1')!.clips.find((c) => c.id === row.c.id)
      if (row.locked || row.missing || !c || c.type !== 'image' || c.durationFrames < 5) continue
      const route = [1, 2, 3, 4, 5, 6][(r.cameraStyle + i) % 6]
      c.camera = generate(
        analysis,
        row,
        { ...base, intensity: [5, 6].includes(r.visualStyle) ? 18 : 30 },
        [],
        route
      ).camera
    }
  }
}

export function duckMusic(p: Project, n: number) {
  const s = active(p),
    fmt = p.settings
  const speech = s.tracks.find((t) => t.id === 'A1')!.clips
  if (speech.length) {
    const hz = fmt.sampleRate,
      f = (n: number) => frameToSample(n, fmt.frameRate, hz)
    const mix = createAudioAutomationPlan(s, productionDuck(initialRoles(boardFor(s))), hz, f(n))
    mix.voiceRegions = speech.map((c) =>
      interval('A1', f(c.startFrame), f(c.startFrame + c.durationFrames), 'creator')
    )
    Object.assign(s, applyAudioAutomationPlan(regenerateAudioAutomationPlan(mix), s))
  }
}
