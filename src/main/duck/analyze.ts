import { mixBlock, type Request, type Channel } from '../audio/mix'
import { bounds } from '../../shared/audio/clock'
import { MixerEngine } from '../../shared/mixer/engine'
import type { Board } from '../../shared/mixer/schema'
import { analyzeMix } from '../mixer/loudness'
import {
  runtime,
  source,
  target,
  type AudioAutomationPlan as Plan,
  type Issue,
  type Loud,
  type SpeechRegion
} from '../../shared/duck/model'
import { PCMDetector, isSpeech, type Detection } from '../../shared/duck/detect'
import { match, voiceGain, regenerateAudioAutomationPlan, selectRegions } from '../../shared/duck/plan'
import { dot, simplify } from '../../shared/duck/envelope'
import { db } from '../../shared/fx/dynamics'
import { live } from '../../shared/duck/runtime'
type Progress = (v: number) => void
export async function measure(
  req: Request,
  channels: Channel[],
  board: Board,
  p: Plan,
  progress: Progress,
  convert = false
): Promise<Loud> {
  const mixer = new MixerEngine({ ...board, autoMix: runtime(p) }, req.hz)
  if (mixer.duck) mixer.duck.metering = false
  let samples = 0
  mixer.observe = (c) => {
    if (c.type === 'master') progress((++samples * req.hz) / p.length)
  }
  if (convert && mixer.duck) {
    for (const e of p.generatedEnvelopes) e.points = []
    mixer.duck.trace = (id, n, curve) => {
      const e = p.generatedEnvelopes.find((x) => x.targetTrackId === id)
      if (!e) return
      const step = Math.max(1, Math.round(req.hz * 0.005))
      for (let i = (step - (n % step)) % step; i < curve.length && n + i < p.length; i += step)
        if (n + i >= 0) {
          const v = curve[i],
            last = e.points.at(-1)
          if (
            last &&
            Math.abs(last.gainReductionDb - v) < 0.001 &&
            e.points.at(-2)?.gainReductionDb === last.gainReductionDb
          )
            last.timeSample = n + i
          else e.points.push(dot(n + i, v))
        }
    }
  }
  const l = await analyzeMix({ ...req, mixer }, channels, 0, p.length)
  if (convert) {
    for (const e of p.generatedEnvelopes) e.points = simplify(e.points, 0.005)
    p.config = { ...p.config, mode: 'converted', automationPolicy: 'freeze' }
  }
  return {
    i: l.integrated ?? -180,
    tp: l.truePeak ?? -180,
    s: l.short ?? -180,
    m: l.momentary ?? -180,
    lra: l.range ?? 0,
    peak: db(l.peak ?? 0),
    gain: 0,
    limited: false
  }
}
function inspect(p: Plan, all: Map<string, Detection>, channels: Channel[], clock: Request['clock']) {
  const c = p.config,
    h = p.hz,
    hop = Math.round((h * c.hopMs) / 1000),
    speech = p.voiceRegions.filter(isSpeech)
  function warn(
    kind: string,
    a: string,
    value: number,
    startSample = 0,
    endSample = p.length,
    severity: Issue['severity'] = 'warning'
  ) {
    if (p.warnings.length < 10000)
      p.warnings.push({
        kind,
        a,
        value: Math.max(-180, Math.min(80, value)),
        startSample,
        endSample,
        severity
      })
  }
  for (const r of c.roles) {
    const d = all.get(r.id)
    if (!d) continue
    const s = d.stats
    if (s.peak >= 0) warn('clip', r.id, s.peak, 0, p.length, 'error')
    if (s.peak > -80 && d.balance > 8) warn('stereo', r.id, d.balance)
    if (source(r) && r.kind !== 'important' && !speech.some((x) => x.sourceTrackId === r.id))
      warn('missing', r.id, s.peak)
    if (target(r) && c[r.kind as 'music' | 'effects' | 'ambient'] > 18)
      warn('deep', r.id, c.maximumReductionDb)
    for (let j = 3; j < d.frames.length; j++) {
      const x = d.frames[j],
        prev = d.frames[j - 3]
      if (x.rms > -10 && prev.rms > -60 && x.rms - prev.rms > 20) {
        warn('jump', r.id, x.rms - prev.rms, prev.at, x.at)
        j += Math.round(1e3 / c.hopMs)
      }
    }
  }
  for (const r of p.voiceRegions) {
    const id = r.sourceTrackId,
      role = c.roles.find((a) => a.id === id),
      d = all.get(id)
    if (!isSpeech(r)) {
      if (r.status === 'silence' && r.endSample - r.startSample > 5 * h)
        warn('silence', id, -180, r.startSample, r.endSample, 'info')
      continue
    }
    if (!d || !role || role.kind === 'important') continue
    const from = Math.max(0, Math.floor((r.startSample - d.frames[0].at) / hop)),
      end = Math.min(d.frames.length, Math.ceil((r.endSample - d.frames[0].at) / hop))
    if (r.averageLevel < -30 && r.detectionSource.startsWith('pcm'))
      warn('weak', id, r.averageLevel, r.startSample, r.endSample)
    if (role.level && c.strength)
      for (let i = from; i < end;) {
        const last = Math.min(end, i + Math.ceil(c.segmentMs / c.hopMs)),
          range = d.frames.slice(i, last)
        const avg = 10 * Math.log10(range.reduce((v, f) => v + 10 ** (f.rms / 10), 0) / range.length),
          peak = range.reduce((v, f) => Math.max(v, f.peak), -180)
        const gain = voiceGain(c, avg, peak, d.stats.floor)
        if (gain)
          p.levelingAdjustments.push({
            id,
            startSample: Math.max(r.startSample, d.frames[i].at),
            endSample: Math.min(r.endSample, d.frames[last - 1].at + hop),
            gain,
            fade: Math.round((h * c.levelSmooth) / 1000)
          })
        if (gain >= 9) warn('boost', id, gain, r.startSample, r.endSample)
        i = last
      }
  }
  const sorted = speech.slice().sort((a, b) => a.startSample - b.startSample)
  for (let i = 1; i < sorted.length; i++) {
    const gap = sorted[i].startSample - sorted[i - 1].endSample
    if (gap > (h * c.shortPauseMs) / 1000 && gap < (h * (c.releaseMs + c.holdMs)) / 1000 && c.releaseMs < 500)
      warn(
        'pumping',
        sorted[i].sourceTrackId,
        (1000 * gap) / h,
        sorted[i - 1].endSample,
        sorted[i].startSample
      )
  }
  const roles = c.roles.filter((r) => all.has(r.id) && (source(r) || target(r)))
  for (const a of roles)
    for (const b of roles) {
      if (
        a.id === b.id ||
        (!source(a) && (a.kind !== 'music' || b.kind !== 'music')) ||
        (((source(a) && source(b)) || a.kind === b.kind) && a.id > b.id)
      )
        continue
      const x = all.get(a.id)!,
        y = all.get(b.id)!
      let first = -1,
        delta = -180,
        band = -180,
        collision = false,
        maximum = -180,
        peakAt = 0
      for (let i = 0; i <= x.frames.length; i++) {
        const l = x.frames[i],
          r = y.frames[i]
        if (
          l &&
          r &&
          l.rms > (source(a) ? x.stats.threshold : -65) &&
          r.rms > (source(b) ? y.stats.threshold : -65)
        ) {
          if (first < 0) first = i
          if (r.peak > maximum) {
            maximum = r.peak
            peakAt = r.at
          }
          delta = Math.max(delta, r.rms - l.rms)
          band = Math.max(band, r.band - l.band)
          collision ||= 10 ** (l.peak / 20) + 10 ** (r.peak / 20) > 1
        } else if (first >= 0) {
          if (p.conflicts.length < 20000)
            p.conflicts.push({
              peakAt,
              kind: collision ? 'collision' : source(b) ? 'voices' : a.kind === 'music' ? 'beds' : b.kind,
              a: a.id,
              b: b.id,
              startSample: x.frames[first].at,
              endSample: l?.at ?? p.length,
              value: Math.min(80, delta),
              band: Math.min(80, band),
              severity: collision || delta > 3 ? 'error' : delta > -9 || band > -6 ? 'warning' : 'info'
            })
          first = -1
          maximum = -180
          delta = -180
          band = -180
          collision = false
        }
      }
    }
  for (const { clip, track } of channels) {
    const { start, end } = bounds(clip, clock, h)
    const o = c.overrides.find((a) => a.id === clip.id)
    if (o)
      p.protections.push({
        id: track.id,
        startSample: start,
        endSample: end,
        priority: o.protect ? 0 : o.priority
      })
    if (
      c.wholeEffect &&
      c.mode === 'offline' &&
      c.roles.some((a) => a.kind === 'effects' && a.id === track.id && !a.protect)
    ) {
      const links = p.duckingRelationships.filter(
        (l) =>
          l.target === track.id &&
          speech.some((s) => s.sourceTrackId === l.source && s.startSample < end && s.endSample > start)
      )
      if (links.length && !o?.protect)
        p.mixerAdjustments.push({
          id: track.id,
          clipId: clip.id,
          startSample: start,
          endSample: end,
          gain: -Math.min(c.maximumReductionDb, Math.max(...links.map((l) => l.depth))),
          fade: 0
        })
    }
  }
}
export async function analyze(
  req: Request,
  channels: Channel[],
  board: Board,
  seed: Plan,
  extra: SpeechRegion[] = [],
  progress: Progress = () => {},
  convert = false,
  range?: [number, number]
) {
  const h = req.hz,
    c = seed.config,
    [start, end] = range ?? [0, seed.length]
  if (seed.hz !== h || end <= start || end > seed.length || seed.length > h * 14400) throw Error('range')
  const mixer = new MixerEngine({ ...board, autoMix: undefined }, h),
    readers = new Map<string, PCMDetector>()
  for (const r of c.roles)
    if ((source(r) || target(r)) && mixer.graph.nodes.has(r.id))
      readers.set(r.id, new PCMDetector(h, c, start))
  if (readers.size * Math.ceil((end - start) / Math.round((h * c.hopMs) / 1000)) > 9000000)
    throw Error('range')
  let block = new Map<string, Float32Array>()
  mixer.observe = (ch, x) => {
    if (readers.has(ch.id)) block.set(ch.id, x)
  }
  for (let n = mixer.warmStart(start); n < end; n += h) {
    req.signal.throwIfAborted()
    const size = Math.min(h, end - n)
    block = new Map()
    await mixBlock({ ...req, mixer }, channels, n, size)
    if (n + size > start)
      for (const [id, d] of readers)
        d.push((block.get(id) ?? new Float32Array(2 * size)).subarray(2 * Math.max(0, start - n)))
    progress((0.55 * (n + size - start)) / (end - start))
  }
  for (const role of c.roles)
    if (source(role) && !readers.has(role.id) && role.id !== '@estimate') throw Error('missing')
  const data = new Map([...readers].map(([id, d]) => [id, d.finish(id)])),
    rows = [...data.values()]
  const pcm = rows.flatMap((d) => (seed.sourceTrackIds.includes(d.stats.id) ? d.regions : []))
  const old = seed.voiceRegions
  const voiceRegions = selectRegions(seed, pcm, extra, old)
  const p: Plan = {
    ...seed,
    analysisResults: rows.map((d) => d.stats),
    voiceRegions,
    levelingAdjustments: [],
    protections: [],
    mixerAdjustments: [],
    warnings: [],
    conflicts: [],
    loudnessResults: []
  }
  if (range) {
    const outside = old.flatMap((r) => {
      if (r.endSample <= start || r.startSample >= end) return [r]
      if (r.manuallyEdited || r.locked) return []
      return [
        ...(r.startSample < start ? [{ ...r, endSample: start }] : []),
        ...(r.endSample > end ? [{ ...r, id: crypto.randomUUID(), startSample: end }] : [])
      ]
    })
    const inside = voiceRegions
      .filter((r) => r.startSample < end && r.endSample > start)
      .map((r) =>
        r.manuallyEdited || r.locked
          ? r
          : { ...r, startSample: Math.max(start, r.startSample), endSample: Math.min(end, r.endSample) }
      )
    p.voiceRegions = [...outside, ...inside].sort((a, b) => a.startSample - b.startSample)
  }
  inspect(p, data, channels, req.clock)
  for (const role of c.roles.filter(source)) {
    const d = data.get(role.id)
    if (!d || role.kind === 'important') continue
    if (
      !channels.some((x) => x.track.id === role.id) &&
      board.channels.find((x) => x.id === role.id)?.type === 'track'
    )
      p.warnings.push({
        kind: 'absent',
        a: role.id,
        value: -180,
        startSample: start,
        endSample: end,
        severity: 'warning'
      })
  }
  for (const r of extra) {
    const frames = data.get(r.sourceTrackId)?.frames
    if (!frames?.length) continue
    const a = Math.max(0, Math.floor(((r.startSample - start) * 1000) / (h * c.hopMs))),
      b = Math.min(frames.length, Math.ceil(((r.endSample - start) * 1000) / (h * c.hopMs)))
    if (b <= a) continue
    if (!frames.slice(a, b).some((f) => f.rms > c.thresholdDb))
      p.warnings.push({
        kind: 'mismatch',
        a: r.sourceTrackId,
        startSample: r.startSample,
        endSample: r.endSample,
        value: c.thresholdDb,
        severity: 'warning'
      })
  }
  if (range) {
    p.levelingAdjustments.push(
      ...seed.levelingAdjustments.flatMap((a) =>
        a.endSample <= start || a.startSample >= end
          ? [a]
          : [
              ...(a.startSample < start ? [{ ...a, endSample: start }] : []),
              ...(a.endSample > end ? [{ ...a, startSample: end }] : [])
            ]
      )
    )
    p.conflicts.push(...seed.conflicts.filter((a) => a.endSample <= start || a.startSample >= end))
    p.analysisResults = seed.analysisResults
  }
  const result = regenerateAudioAutomationPlan(p)
  if (c.wholeEffect && c.mode === 'offline')
    for (const e of result.generatedEnvelopes)
      if (c.roles.some((r) => r.kind === 'effects' && r.id === e.targetTrackId)) e.enabled = false
  if (c.match || !range) {
    const l = await measure(
      req,
      channels,
      board,
      result,
      (v) => progress(0.55 + 0.24 * Math.min(1, v)),
      convert && live(result)
    )
    Object.assign(l, c.match ? match(c, l) : {})
    result.loudnessResults.push(l)
    if (l.gain)
      result.mixerAdjustments.push({
        id: 'MASTER',
        startSample: 0,
        endSample: result.length,
        gain: l.gain,
        fade: 0
      })
    if (l.gain || convert)
      result.loudnessResults.push(
        await measure(req, channels, board, result, (v) => progress(0.79 + 0.21 * Math.min(1, v)))
      )
    const final = result.loudnessResults.at(-1)!
    if (final.tp > c.ceiling + 0.05)
      result.warnings.unshift({
        kind: 'peak',
        a: 'MASTER',
        value: final.tp,
        startSample: 0,
        endSample: p.length,
        severity: final.tp >= 0 ? 'error' : 'warning'
      })
  }
  progress(1)
  return result
}
