import { active, sequenceSettings, contentLength, type Project, type FrameRate } from '../project'
import { bounds, frameToSample, sampleToFrame } from '../audio/clock'
import { isSound } from '../audio/model'
import { revision } from '../speech/transcript'
import { normalize } from '../speech/compare'
import { shown } from '../speech/model'
import { current } from '../tts/model'
import { seconds, frame, fps } from '../subtitles/timing'
import { stable, type Line, type Block, type Config, type Log, type Scene } from './model'

export function linesFor(p: Project, c: Config, log: Log) {
  const s = active(p),
    clock = sequenceSettings(p),
    hz = clock.sampleRate,
    r = clock.frameRate,
    d = s.narration,
    t = s.transcript
  const tracks = s.tracks.filter(
    (x) =>
      x.kind === 'audio' &&
      (x.id === c.narrationTrack || x.role === 'narration' || x.clips.some((v) => v.metadata?.narration))
  )
  const clips = tracks.flatMap((x) => x.clips.filter(isSound)).sort((a, b) => a.startFrame - b.startFrame)
  const map = new Map(clips.map((x) => [x.id, x]))
  let end = 0
  for (const clip of clips) {
    const a = bounds(clip, clock)
    if (!clip.enabled || clip.audio.muted || tracks.find((t) => t.id === clip.trackId)?.muted)
      log('muted', clip.startFrame, clip.name)
    end = Math.max(end, a.end)
  }
  const direct = t && ['media', 'recording', 'voice'].includes(t.source.kind)
  const matching =
    direct &&
    clips.length === 1 &&
    clips[0].assetId === t!.source.id &&
    !clips[0].remap &&
    clips[0].sourceInFrame === 0 &&
    clips[0].startFrame === 0 &&
    (!clips[0].playbackRate || clips[0].playbackRate === 1)
  const usable =
    t &&
    revision(p, t.source) === t.sourceRevision &&
    (!direct || matching || (!clips.length && (!c.narrative || t.source.id === c.narrative)))
  if (t && !usable) log('stale', 0, t.language)
  const rows = usable ? t.segments : [],
    words = rows.flatMap((a) =>
      a.words.map((w) => ({ ...w, row: a.id, start: Math.round(w.start * hz), end: Math.round(w.end * hz) }))
    )
  const lines: Line[] = []
  const stamps = new Map(d?.placed?.timing.map((a) => [a.id, a]))
  let pos = 0
  if (d?.placed)
    for (const a of d.segments) {
      const stamp = stamps.get(a.id),
        clip = map.get(stamp?.clip ?? ''),
        take = current(a)
      if (!clip || !stamp) {
        log('relink', 0, a.text.slice(0, 40), 'critical')
        continue
      }
      const b = bounds(clip, clock)
      const accurate = take?.id === stamp.take && clip.assetId === take.asset && !clip.remap
      if (!accurate) log('mismatch', clip.startFrame, clip.name)
      const scale = accurate ? b.length / take.quality.samples : 0
      let start = b.start + Math.round((take?.quality.leading ?? 0) * scale),
        finish = b.end - Math.round((take?.quality.trailing ?? 0) * scale)
      if (finish <= start) {
        start = b.start
        finish = b.end
      }
      const verified = rows.find(
        (x) =>
          x.status === 'approved' &&
          (x.script === a.id || (x.linked?.some((v) => v.id === a.id) && x.linked.length === 1))
      )
      if (verified) {
        const lo = Math.round(verified.start * hz),
          hi = Math.round(verified.end * hz)
        if (Math.abs(lo - start) > 0.4 * hz || Math.abs(hi - finish) > 0.4 * hz)
          log('timing', clip.startFrame, a.text.slice(0, 48))
        if (lo >= b.start && hi <= b.end) {
          start = lo
          finish = hi
        }
      }
      while (pos < words.length && (words[pos].start + words[pos].end) / 2 < b.start) pos++
      const range = []
      for (let i = pos; i < words.length && (words[i].start + words[i].end) / 2 < b.end; i++)
        range.push(words[i])
      lines.push({
        id: a.id,
        text: a.text,
        spoken: a.reading?.spoken ?? a.spoken ?? a.text,
        display: a.reading?.display ?? a.text,
        paragraph: a.chapter,
        clip: clip.id,
        track: clip.trackId,
        source: verified ? 'approved' : accurate ? 'tts' : 'clip',
        start,
        end: finish,
        words: range,
        transcript: [...new Set(range.map((x) => x.row))]
      })
    }
  if (!lines.length && rows.length) {
    for (const [i, a] of rows.entries()) {
      const start = Math.round(a.start * hz),
        finish = Math.round(a.end * hz)
      const clip = clips.find((x) => {
        const b = bounds(x, clock)
        return b.start < finish && b.end > start
      })
      lines.push({
        id: a.id,
        text: a.text,
        spoken: a.text,
        display: shown(a),
        start,
        end: finish,
        paragraph: i,
        speaker: a.speaker,
        clip: clip?.id,
        track: clip?.trackId,
        source: a.status === 'approved' ? 'approved' : a.words.length ? 'word' : 'transcript',
        words: a.words.map((w) => ({ ...w, start: Math.round(w.start * hz), end: Math.round(w.end * hz) })),
        transcript: [a.id]
      })
    }
    end = Math.max(end, Math.round((t!.source.offset + t!.duration) * hz))
  }
  const ownCues = new Set(s.sync?.owned.filter((x) => x.kind === 'cue').map((x) => x.id))
  if (!lines.length && s.captions?.tracks[0]?.cues.length) {
    for (const [i, a] of s.captions.tracks[0].cues.entries())
      if (!a.disabled && !ownCues.has(a.id))
        lines.push({
          id: a.id,
          text: a.text,
          display: a.text,
          spoken: a.text,
          start: frameToSample(a.startFrame, r, hz),
          end: frameToSample(a.endFrame, r, hz),
          paragraph: i,
          source: 'caption',
          words:
            a.wordTimings?.map((w) => ({
              text: w.text,
              start: Math.round(w.startTime * hz),
              end: Math.round(w.endTime * hz)
            })) ?? [],
          transcript: []
        })
  }
  const script = d?.segments.length
    ? d.segments.map((a) => ({ id: a.id, script: a.text, durationFrames: 0 }))
    : p.scriptScenes
  if (!lines.length && clips.length === script.length && script.length) {
    for (const [i, clip] of clips.entries()) {
      const b = bounds(clip, clock),
        row = script[i]
      lines.push({
        id: row.id,
        text: row.script,
        display: row.script,
        spoken: row.script,
        start: b.start,
        end: b.end,
        source: 'estimated',
        clip: clip.id,
        track: clip.trackId,
        words: [],
        transcript: [],
        paragraph: i
      })
    }
    log('estimate', 0)
  }
  if (!lines.length && (!script.length || clips.length !== 1))
    for (const [i, clip] of clips.entries()) {
      const b = bounds(clip, clock),
        text = clip.name
      lines.push({
        id: clip.id,
        text,
        spoken: text,
        display: '',
        start: b.start,
        end: b.end,
        source: 'clip',
        clip: clip.id,
        track: clip.trackId,
        words: [],
        transcript: [],
        paragraph: i
      })
    }
  if (!lines.length) {
    let at = 0,
      absoluteFrames = 0,
      estimated = 0
    for (const [i, a] of script.entries()) {
      if (a.durationFrames) absoluteFrames += a.durationFrames
      else estimated += Math.max(1, a.script.length / 6)
      const next = frameToSample(absoluteFrames, r, hz) + Math.round(estimated * hz)
      lines.push({
        id: a.id,
        text: a.script,
        display: a.script,
        spoken: a.script,
        source: 'estimated',
        words: [],
        transcript: [],
        start: at,
        end: next,
        paragraph: i
      })
      at = next
    }
    if (lines.length) log('estimate', 0)
    if (clips.length === 1 && at > 0) {
      const clip = clips[0],
        b = bounds(clip, clock)
      for (const a of lines) {
        a.start = b.start + Math.round((a.start * b.length) / at)
        a.end = b.start + Math.round((a.end * b.length) / at)
        a.track = clip.trackId
        a.clip = clip.id
      }
    }
  }
  const voice = p.mediaAssets.find((m) => m.id === c.narrative && m.type === 'audio')
  if (!clips.length && voice?.metadata.duration) {
    const length = Math.round(voice.metadata.duration * hz)
    if (!lines.length)
      lines.push({
        id: stable(s.id, 'voice'),
        text: voice.name,
        display: '',
        spoken: '',
        start: 0,
        end: length,
        paragraph: 0,
        source: 'clip',
        words: [],
        transcript: []
      })
    if (lines.every((x) => x.source === 'estimated') && lines.at(-1)!.end > 0) {
      const ratio = length / lines.at(-1)!.end
      for (const a of lines) {
        a.start = Math.round(a.start * ratio)
        a.end = Math.round(a.end * ratio)
      }
    }
    for (const a of lines) {
      a.clip = stable(s.id, 'voice')
      a.track = c.narrationTrack
    }
    end = Math.max(end, length)
  }
  if (!lines.length && c.master !== 'narration') {
    const video = s.tracks.find((t) => t.id === 'V1')
    for (const [i, v] of (video?.clips ?? []).entries())
      lines.push({
        id: v.id,
        text: v.name,
        display: '',
        spoken: '',
        source: 'clip',
        words: [],
        transcript: [],
        start: frameToSample(v.startFrame, r, hz),
        end: frameToSample(v.startFrame + v.durationFrames, r, hz),
        paragraph: i
      })
  }
  lines.sort((a, b) => a.start - b.start)
  if (!lines.length) log('audio', 0, '', 'critical')
  for (const a of lines) end = Math.max(end, a.end)
  return { lines, end, hz, r }
}
function rhythm(p: Project, c: Config) {
  const m = p.mediaAssets.find((v) => v.id === c.song)
  const grid =
    c.grid && c.grid.id === m?.id && c.grid.modifiedAt === String(m.modifiedAt) ? c.grid : undefined
  return grid ?? m?.audioLibrary?.note
}
export function beatGrid(p: Project, c: Config, end: number) {
  const r = sequenceSettings(p).frameRate,
    b = rhythm(p, c),
    bpm = c.bpm || b?.bpm,
    offset = frame(c.musicFrom, r)
  if (!c.bpm && b && 'confidence' in b && b.confidence < 0.6) return []
  if (b?.beats?.length && !c.bpm)
    return b.beats
      .filter((x) => x.confidence >= 0.6)
      .map((x) => ({ at: offset + frame(x.at, r), strong: x.strong }))
      .filter((x) => x.at < end)
      .sort((a, b) => a.at - b.at)
  if (!bpm) return []
  const step = (60 * fps(r)) / bpm
  return Array.from({ length: Math.min(30000, Math.max(0, Math.ceil((end - offset) / step))) }, (_, i) => ({
    at: offset + Math.round(i * step),
    strong: i % 4 === 0
  }))
}
export function nearest(beats: { at: number; strong: boolean }[], at: number, window: number) {
  let lo = 0,
    hi = beats.length
  while (lo < hi) {
    const m = (lo + hi) >> 1
    if (beats[m].at < at) lo = m + 1
    else hi = m
  }
  const close = beats
    .slice(Math.max(0, lo - 1), lo + 1)
    .sort((a, b) => Math.abs(a.at - at) - Math.abs(b.at - at))[0]
  return close && Math.abs(close.at - at) <= window ? close.at : at
}
export function split(p: Project, c: Config, log: Log) {
  const s = active(p),
    { lines, end, hz, r } = linesFor(p, c, log),
    natural = Math.ceil(sampleToFrame(end, r, hz)),
    goal = frame(c.target, r)
  const video = s.tracks
    .filter((x) => x.kind === 'video')
    .flatMap((x) => x.clips)
    .reduce((n, x) => Math.max(n, x.startFrame + x.durationFrames), 0)
  const pins = [
    ...new Set([
      ...c.pins,
      ...s.markers.filter((m) => !s.sync?.owned.some((a) => a.id === m.id)).map((m) => m.frame)
    ])
  ].sort((a, b) => a - b)
  const music = p.mediaAssets.find((m) => m.id === c.song)?.metadata.duration
  const length =
    c.master === 'video'
      ? video
      : c.master === 'music'
        ? frame((music ?? 0) + c.musicFrom, r)
        : c.master === 'fixed'
          ? goal
          : c.master === 'custom'
            ? Math.max(pins.at(-1) ?? 0, goal)
            : natural
  if (length < natural || length < 1) log('target', length, String(natural - length), 'critical')
  if (c.master === 'narration' && goal && natural !== goal) log('target', 0, String(natural - goal), 'info')
  const total = Math.max(1, length, natural),
    beats = beatGrid(p, c, total)
  if ((c.beat || c.master === 'music' || c.beatMarkers) && !beats.length) log('beat', 0)
  const links = new Map(c.links.map((a) => [a.id, a]))
  const terms = c.terms
    .split(/[\n|]/)
    .map((s) => s.trim())
    .filter(Boolean)
  const sections = c.sectionPace ? rhythm(p, c)?.sections : []
  const blocks: Block[] = []
  let prev: Line | undefined
  for (const line of lines) {
    const prevBlock = blocks.at(-1),
      id = stable(s.id, line.id),
      link = links.get(id)
    const at = Math.round(sampleToFrame(line.start, r, hz)),
      before = prev ? Math.round(sampleToFrame(prev.start, r, hz)) : 0
    const marker = pins.find((n) => n > before && n <= at)
    const local = seconds(at, r) - c.musicFrom
    const section = sections?.find((x) => x.start <= local && x.end > local)
    const pace = section?.name === 'High energy' ? 0.7 : section?.name === 'Low energy' ? 1.4 : 1
    const rank = /(첫|두|세|네|다섯|\d+)\s*(번째|위)/.test(line.text)
    const key = terms.some((x) => line.text.includes(x))
    const start =
      !prevBlock ||
      !prev ||
      link?.start !== undefined ||
      ((c.master === 'custom' || c.group === 'marker') && marker !== undefined) ||
      c.group === 'sentence' ||
      (c.group === 'paragraph' && prev.paragraph !== line.paragraph) ||
      (c.group === 'topic' &&
        (prev.paragraph !== line.paragraph || rank || key || /[?？]$/.test(prev.text))) ||
      (c.group === 'keyword' && (key || rank || /\d/.test(line.text))) ||
      (c.group === 'pause' && line.start - prev.end >= hz * c.pause) ||
      (c.group === 'duration' && at - prevBlock.scene.start >= frame(c.interval * pace, r))
    if (start) {
      let f =
        link?.start ??
        (!prevBlock
          ? 0
          : (c.master === 'custom' || c.group === 'marker') && marker !== undefined
            ? marker
            : at)
      if (c.beat && link?.start === undefined && prevBlock && marker == null)
        f = nearest(beats, f, frame(c.beat * (c.master === 'music' ? 0.6 : 0.12), r))
      if (prevBlock) {
        if (f <= prevBlock.scene.start || f >= total) {
          log('range', at, line.id, 'critical')
          f = Math.min(total - 1, Math.max(prevBlock.scene.start + 1, at))
        }
        prevBlock.scene.end = f
      }
      const scene: Scene = {
        id,
        start: f,
        end: total,
        type:
          link?.type ??
          (!prevBlock
            ? 'Intro'
            : rank
              ? 'Ranking'
              : key
                ? 'Highlight'
                : /\d/.test(line.text)
                  ? 'Statistics'
                  : 'Explanation'),
        locked: !!link?.locked,
        manual: link?.start != null,
        lines: [],
        audio: [],
        visual: [],
        effects: [],
        transcript: [],
        animations: [],
        subtitles: [],
        sources: [],
        revision: stable(line)
      }
      blocks.push({ scene, lines: [], link })
    }
    const b = blocks.at(-1)!
    b.lines.push(line)
    b.scene.lines.push(line.id)
    if (line.clip && !b.scene.audio.includes(line.clip)) b.scene.audio.push(line.clip)
    b.scene.transcript.push(...line.transcript)
    b.scene.sources.push(line.source)
    prev = line
  }
  if (blocks.length > 1 && !blocks.at(-1)!.link?.type) blocks.at(-1)!.scene.type = 'Outro'
  for (const b of blocks) {
    b.scene.revision = stable(b.lines)
    const probs = b.lines.flatMap((x) => x.words.map((w) => w.confidence)).filter((x) => x != null)
    if (probs.length) b.scene.confidence = probs.reduce((n, x) => n + x, 0) / probs.length
    if (seconds(b.scene.end - b.scene.start, r) < 1) log('short', b.scene.start, '', 'warning', b.scene.id)
  }
  return { blocks, total, beats, goal, natural, original: contentLength(s) }
}
export function hits(b: Block, terms: string[], r: FrameRate, hz: number) {
  const results: { key: string; start: number; end: number; line: Line; estimated: boolean }[] = []
  for (const a of b.lines) {
    const words = a.words.map((w) => normalize(w.text))
    for (const key of terms) {
      const want = normalize(key)
      if (!want) continue
      let found = false
      for (let i = 0; i < words.length; i++) {
        let v = ''
        for (let j = i; j < words.length && j < i + 10; j++) {
          v += words[j]
          if (v.includes(want)) {
            results.push({
              key,
              start: Math.round(sampleToFrame(a.words[i].start, r, hz)),
              end: Math.round(sampleToFrame(a.words[j].end, r, hz)),
              line: a,
              estimated: false
            })
            found = true
            i = j
            break
          }
          if (!want.startsWith(v) && !v.endsWith(want.slice(0, 1))) break
        }
      }
      if (!found) {
        const text = normalize(a.display + ' ' + a.spoken),
          pos = text.indexOf(want)
        if (pos >= 0)
          results.push({
            key,
            start: Math.round(sampleToFrame(a.start, r, hz)),
            end: Math.round(sampleToFrame(a.end, r, hz)),
            line: a,
            estimated: true
          })
      }
    }
  }
  return results.sort((a, b) => a.start - b.start)
}
