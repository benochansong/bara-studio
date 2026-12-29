import { profile as autoProfile, timestamps } from '../../shared/duck/model'
import { AnalysisQueue } from '../duck/jobs'
import { MixerEngine } from '../../shared/mixer/engine'
import { analyze } from '../../shared/fx/voice'
import { profile } from '../../shared/fx/model'
import { fxPreset, snapshot } from '../../shared/mixer/schema'
import { compile } from '../../shared/mixer/routing'
import { heavy } from '../engine/workload'
import { analyzeMix } from '../mixer/loudness'
import { dialog, type BrowserWindow } from 'electron'
import { readFile, stat, writeFile } from 'node:fs/promises'
import { waveInfo } from './wav'
import { probe, selectStream } from '../engine/probe'
import { Fault } from '../engine/runner'
import type { Engine } from '../engine/service'
import type { Probe } from '../../shared/engine'
import { request, type Reply, type Request } from '../../shared/audio/ipc'
import { markers, stream, isSound } from '../../shared/audio/model'
import { zeroCrossing } from '../../shared/audio/dsp'
import { bins, measure } from '../../shared/audio/wave'
import { decode } from '../time/audio'
import { BufferPool, mixBlock, type Channel } from './mix'
import { analyzeSelection, fingerprint, WaveformCache } from './waveform'
type Resolve = (id: string) => Promise<{ path: string; revision: string }>
async function fileMarkers(
  win: BrowserWindow,
  q: Extract<
    Request,
    { op: 'autoProfile' | 'timestamps' | 'markers' | 'snapshot' | 'fxPreset' | 'noiseProfile' }
  >
): Promise<Reply> {
  const snap = q.op === 'snapshot'
  const items = q.op === 'markers' ? q.items : q.value
  const fx = q.op === 'autoProfile' || q.op === 'timestamps' || q.op === 'fxPreset' || q.op === 'noiseProfile'
  const filters = [
    { name: fx ? 'BARA Audio FX' : snap ? 'BARA Mixer Snapshot' : 'BARA Audio Markers', extensions: ['json'] }
  ]
  if (items) {
    const result = await dialog.showSaveDialog(win, {
      filters,
      defaultPath: fx ? q.op + '.json' : snap ? 'Mixer.json' : 'Markers.json'
    })
    if (result.canceled) return { cancelled: true }
    if (!result.filePath?.toLowerCase().endsWith('.json')) throw new Fault('invalid')
    await writeFile(result.filePath, JSON.stringify(items, null, 2), { flag: 'wx' })
    return {}
  }
  const r = await dialog.showOpenDialog(win, { filters, properties: ['openFile'] })
  if (r.canceled) return { cancelled: true }
  const file = r.filePaths[0]
  if (!file.toLowerCase().endsWith('.json') || (await stat(file)).size > 8e6) throw new Fault('invalid')
  const data = JSON.parse(await readFile(file, 'utf8'))
  if (q.op === 'autoProfile') return { autoProfile: autoProfile.parse(data) }
  if (q.op === 'timestamps') return { timestamps: timestamps.parse(data) }
  if (q.op === 'fxPreset') return { fxPreset: fxPreset.parse(data) }
  if (q.op === 'noiseProfile') return { noiseProfile: profile.parse(data) }
  if (snap) {
    const value = snapshot.parse(data)
    compile(value.data)
    return { snapshot: value }
  }
  return { markers: markers.parse(data) }
}
export class AudioService {
  private session = new AbortController()
  private mixers = new Map<string, MixerEngine>()
  private pool = new BufferPool()
  private autoJobs = new AnalysisQueue()
  private cache: WaveformCache
  private jobs = new Map<string, AbortController>()
  private records = new Map<string, Promise<{ key: string; data: Probe }>>()
  constructor(
    root: string,
    private resolve: Resolve
  ) {
    this.cache = new WaveformCache(root, this.pool)
  }
  reset() {
    this.session.abort()
    this.session = new AbortController()
    for (const c of this.jobs.values()) c.abort()
    this.jobs.clear()
    this.mixers.clear()
    this.pool.clear()
    this.autoJobs.clear()
    this.records.clear()
  }
  async handle(input: unknown, engine: Engine, win: BrowserWindow): Promise<Reply> {
    const parsed = request.safeParse(input)
    if (!parsed.success) return { error: 'invalid' }
    const q = parsed.data
    if (q.op === 'budget') {
      this.pool.resize(q.mb * 1048576)
      return {}
    }
    if (q.op === 'reset') {
      this.reset()
      return {}
    }
    if (q.op === 'cancel') {
      this.mixers.delete(q.token)
      this.jobs.get(q.token)?.abort()
      return {}
    }
    if (
      q.op === 'autoProfile' ||
      q.op === 'timestamps' ||
      q.op === 'markers' ||
      q.op === 'snapshot' ||
      q.op === 'fxPreset' ||
      q.op === 'noiseProfile'
    )
      return fileMarkers(win, q).catch(() => ({ error: 'invalid' }))

    const control = new AbortController(),
      signal = control.signal
    this.jobs.get(q.token)?.abort()
    this.jobs.set(q.token, control)
    try {
      // init installs the initial detection promise. A cold launch can reach
      // playback first. Keep cancel/reset responsive without cancelling discovery.
      if (!engine.caps.ffmpeg || !engine.caps.ffprobe) {
        let wake: () => void = () => undefined
        const stopped = new Promise<void>((done) => {
          wake = () => done()
          signal.addEventListener('abort', wake, { once: true })
        })
        try {
          await Promise.race([engine.ready.then(() => engine.initialDetection), stopped])
        } finally {
          signal.removeEventListener('abort', wake)
        }
        signal.throwIfAborted()
      }
      const ff = engine.caps.ffmpeg?.path,
        fp = engine.caps.ffprobe?.path
      if (!ff || !fp) return { error: 'engine' }
      const inspect = async (id: string, index: number) => {
        const { path, revision } = await this.resolve(id)
        const file = await stat(path)
        const k = JSON.stringify([id, path, revision, file.size, file.mtimeMs, file.ctimeMs])
        signal.throwIfAborted()
        let record = this.records.get(k)
        if (!record) {
          if (this.records.size >= 512) this.records.delete(this.records.keys().next().value!)
          record = Promise.all([
            fingerprint(path),
            waveInfo(path).then(
              (info) =>
                info ?? probe(fp, path, AbortSignal.any([this.session.signal, AbortSignal.timeout(30000)]))
            )
          ]).then(([hash, data]) => ({ key: id + '-' + hash, data }))
          this.records.set(k, record)
          record.catch(() => {
            if (this.records.get(k) === record) this.records.delete(k)
          })
        }
        const { key, data } = await record
        signal.throwIfAborted()
        const s = selectStream(data, 'audio', index)
        if (
          !s ||
          !s.channels ||
          !s.sample ||
          s.sample > 384000 ||
          s.channels > 8 ||
          (s.channels > 2 && !s.details.channel_layout)
        )
          throw new Fault('noAudio')
        return {
          data,
          a: { ff, path, stream: s.index, key, hz: s.sample, mono: s.channels === 1 },
          source: {
            path,
            revision: key,
            stream: s.index,
            mono: s.channels === 1,
            duration: s.duration ?? data.duration ?? undefined
          }
        }
      }
      if (q.op === 'impulse') {
        const { source } = await inspect(q.id, q.stream)
        return {
          pcm: await decode(
            { ff, hz: q.hz, signal, path: source.path, stream: source.stream },
            0,
            Math.min(q.hz * 2, Math.max(1, Math.round((source.duration ?? 2) * q.hz)))
          )
        }
      }
      if (
        q.op === 'duck' ||
        q.op === 'audition' ||
        q.op === 'mix' ||
        q.op === 'loudness' ||
        q.op === 'fxInput'
      ) {
        const sources = new Map<string, ReturnType<typeof inspect>>()
        const channels: Channel[] = []
        for (const { clip, track } of q.items) {
          if (
            !isSound(clip) ||
            clip.trackId !== track.id ||
            (clip.audio.muted && !(q.op === 'loudness' && q.options?.includeMuted)) ||
            !clip.enabled ||
            (!q.board && track.muted) ||
            track.enabled === false ||
            clip.holdSeconds !== undefined ||
            clip.remap?.audio === 'mute'
          )
            continue
          const key = JSON.stringify([clip.assetId, clip.streams?.a])
          if (!sources.has(key)) sources.set(key, inspect(clip.assetId, clip.streams?.a ?? -1))
          const { source } = await sources.get(key)!
          channels.push({ clip, track, source })
        }
        const hz = (q.op === 'loudness' ? q.hz : undefined) ?? q.settings.sampleRate
        const req = { ff, signal, hz, clock: q.settings, pool: this.pool }
        if (q.op === 'duck') {
          return {
            autoPlan: await heavy.run(signal, () =>
              this.autoJobs.run({ ff, channels, q }, signal, (progress) => {
                if (!win.isDestroyed())
                  win.webContents.send('studio:duck-progress', { token: q.token, progress })
              })
            )
          }
        }
        if (q.op === 'audition') {
          const mixer = new MixerEngine(q.board, hz, { mixerTap: q.tap })
          if (q.listen && mixer.duck) mixer.duck.listen = q.listen
          const r = { ...req, mixer }
          for (let n = mixer.warmStart(q.start); n < q.start; n += hz)
            await mixBlock(r, channels, n, Math.min(hz, q.start - n))
          const pcm = await mixBlock(r, channels, q.start, q.count)
          return { pcm, readings: mixer.duck?.meters }
        }
        if (q.op === 'fxInput') {
          const m = new MixerEngine(q.board, hz, {
            mixerTap: { ids: [q.channel], stage: q.clip ? 'preGain' : 'preFX' },
            clipEffects: true,
            ignoreSolo: true
          })
          const items = q.clip
            ? channels
                .filter((x) => x.clip.id === q.clip)
                .map((ch) => ({ ...ch, clip: { ...ch.clip, audio: { ...ch.clip.audio, rack: undefined } } }))
            : channels
          if (q.clip) {
            if (!items.length) throw new Fault('noAudio')
            const pcm = await mixBlock({ ...req, options: { preFader: true } }, items, q.start, q.count)
            return q.summarize ? { analysis: analyze(pcm, hz) } : { pcm }
          }
          const r = { ...req, mixer: m }
          for (let n = m.warmStart(q.start); n < q.start; n += hz)
            await mixBlock(r, items, n, Math.min(hz, q.start - n))
          const pcm = await mixBlock(r, items, q.start, q.count)
          return q.summarize ? { analysis: analyze(pcm, hz) } : { pcm }
        }
        if (q.op === 'loudness')
          return {
            loud: await heavy.run(signal, () =>
              analyzeMix(
                { ...req, options: q.options, mixer: new MixerEngine(q.board, hz, q.options) },
                channels,
                q.start,
                q.count,
                (progress) => {
                  if (!win.isDestroyed())
                    win.webContents.send('studio:meter-progress', { token: q.token, progress })
                }
              )
            )
          }
        let mixer = this.mixers.get(q.token)
        if (q.board) {
          if (!mixer || mixer.hz !== hz) {
            mixer = new MixerEngine(q.board, hz)
            if (this.mixers.size >= 4) this.mixers.delete(this.mixers.keys().next().value!)
            this.mixers.set(q.token, mixer)
          } else mixer.update(q.board)
          if (mixer.needsWarmup(q.start))
            for (let n = mixer.warmStart(q.start); n < q.start; n += hz)
              await mixBlock({ ...req, mixer }, channels, n, Math.min(hz, q.start - n))
        } else mixer = undefined
        const meterFrames = mixer
          ? Array.from({ length: Math.ceil((q.count * 10) / hz) }, () => Object.create(null))
          : undefined
        const stem = new Float32Array(q.count * 2),
          selected = new Float32Array(q.count * 2)
        const watch = q.watch
          ? { ...q.watch, metric: { input: 0, output: 0, gr: 0, events: 0, status: '' } }
          : undefined
        const pcm = await mixBlock(
          {
            watch,
            ...req,
            mixer,
            meterFrames,
            meterPoint: q.stage,
            selected: q.selected ? { id: q.selected, pre: selected } : undefined
          },
          channels,
          q.start,
          q.count,
          (_id, track, data, at) => {
            if (track === q.solo) for (let i = 0; i < data.length; i++) stem[at * 2 + i] += data[i]
          }
        )
        const stats = (data: Float32Array) => measure(bins(data, Math.max(1, q.count)))
        const step = q.settings.sampleRate / 10
        const windows = Array.from({ length: Math.ceil(q.count / step) }, (_, i) => {
          const window = (x: Float32Array) => stats(x.subarray(2 * i * step, 2 * (i + 1) * step))
          return {
            watch,
            duck: mixer?.duck?.meters.filter((d) => Math.floor((d.at - q.start) / step) === i),
            channels: meterFrames?.[i],
            mix: window(pcm),
            track: window(stem),
            clip: window(selected)
          }
        })
        return { pcm, windows, meters: windows[0] }
      }
      const { a, data } = await inspect(q.id, q.op === 'inspect' ? -1 : q.stream)
      if (q.op === 'inspect') {
        const streams = data.streams
          .filter((s) => s.type === 'audio' && s.channels && s.sample)
          .map((s) => {
            const duration = s.duration ?? data.duration ?? 0
            return stream.parse({
              index: s.index,
              sample: s.sample,
              channels: s.channels,
              language: s.language ?? '',
              codec: s.codec ?? '',
              layout:
                s.details.channel_layout ?? (s.channels === 1 ? 'mono' : s.channels === 2 ? 'stereo' : ''),
              bits: Number(s.details.bits_per_raw_sample || s.details.bits_per_sample) || null,
              duration,
              count: Math.round(duration * s.sample!)
            })
          })
        return { streams }
      }
      if (q.op === 'cache') return { cache: await this.cache.info(a, signal, q.action) }
      if (q.op === 'tile') return { tile: await this.cache.tile(a, signal, q.start, q.size, q.count) }
      if (q.op === 'analyse') return await analyzeSelection(a, signal, q)
      const first = Math.max(0, q.at - q.radius)
      const pcm = await decode({ ...a, signal, hz: q.hz }, first, 2 * q.radius + 1)
      return { zero: first + zeroCrossing(pcm, q.at - first, q.radius, q.direction) }
    } catch (e) {
      return signal.aborted ? { cancelled: true } : { error: e instanceof Fault ? e.message : 'processing' }
    } finally {
      if (this.jobs.get(q.token) === control) this.jobs.delete(q.token)
    }
  }
}
