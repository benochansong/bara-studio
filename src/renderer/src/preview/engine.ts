import { frameCache } from './render'
import { holdEditing, choose, damaged, useProxy } from '../proxy/state'
import { telemetry } from '../performance/telemetry'
import { Scheduler, stopScrub } from '../audio/playback'
import { sampleToFrame } from '../../../shared/audio/clock'
import { active, sequenceSettings } from '../../../shared/project'
import { segment, Proxies } from '../time/proxy'
import { animationFrame } from '../../../shared/time/mapping'
import type { PictureLayer } from './render'
import { local, atCut } from '../../../shared/transitions/timing'
import { hasMotion } from '../../../shared/animation/model'
import { evaluateTransform } from '../../../shared/geometry'
import type { Values } from '../../../shared/transformTools'
import { assetUrl } from '../../../shared/media'
import type { Project, MediaAsset } from '../../../shared/project'
import { clampFrame, containingFrame, fps, framesToSeconds } from '../features/time'
import { usePreferencesStore } from '../stores/preferences'
import { assetCount, assetRate, mediaTime, timelineTime, type FrameProvider, type Layer } from './provider'
import { range, type Transport } from './transport'
import {
  CanvasRenderer,
  dimensions,
  QualityController,
  resolution,
  scales,
  type Picture,
  type FrameRenderer
} from './render'
import { AudioBus } from './meter'

type Slot = {
  editing?: import('../../../shared/proxy/model').Link
  layer: Layer
  el: HTMLMediaElement | HTMLImageElement
  abort: AbortController
}
export type Stats = {
  presented: number | null
  dropped: number | null
  total: number | null
  sync: number | null
}
export class PreviewEngine {
  private proxies = new Proxies()
  private slots: Slot[] = []
  // Reuse only the next cut's two nearest stills. Active media has decoding priority.
  private warm = new Map<string, HTMLImageElement>()
  private preloadAdjacent() {
    if (this.transport.id !== 'program' || !this.state.playing || typeof Image === 'undefined') return
    const next = Math.min(...this.slots.filter((s) => !s.layer.audioOnly).map((s) => s.layer.end))
    if (!Number.isFinite(next) || next >= this.state.count) return
    const wanted = new Map<string, Layer>()
    for (const l of this.layers(next)) {
      if (l.proxy) void this.proxies.load(l, this.state.rate)
      if (
        l.asset.type !== 'image' ||
        this.slots.some((s) => s.layer.asset.id === l.asset.id) ||
        (l.asset.metadata.width ?? 0) * (l.asset.metadata.height ?? 0) > 8500000
      )
        continue
      const choice = choose(l, this.offline.has(l.asset.id), true)
      if (!choice.missing) wanted.set(choice.url, l)
      if (wanted.size >= 2) break
    }
    for (const [url, img] of this.warm)
      if (!wanted.has(url)) {
        img.removeAttribute('src')
        this.warm.delete(url)
      }
    for (const url of wanted.keys())
      if (!this.warm.has(url)) {
        const img = new Image()
        img.crossOrigin = 'anonymous'
        img.decoding = 'async'
        img.src = url
        this.warm.set(url, img)
        void img.decode().catch(() => {})
      }
  }
  private bus = new AudioBus()
  private audio?: Scheduler
  private quality = new QualityController()
  private raf = 0
  private requestedAt: number | null = null
  private seekTask = 0
  private timeout = 0
  private vfc = 0
  private epoch = 0
  private anchor = 0
  private origin = 0
  private lastReverse = 0
  private lastSample = 0
  private updates = 0
  private lastDrawn = -1
  presentation = { fps: 0, drawMs: 0, gaps: 0, frame: -1 }
  private frames = 0
  private hasVideoCallback = false
  private waiting = false
  private pending = false
  private aligned = false
  private background = ''
  private unsubscribe: () => void
  stats: Stats = { presented: null, dropped: null, total: null, sync: null }
  constructor(
    readonly transport: Transport,
    private provider: FrameProvider,
    private renderer: FrameRenderer,
    private host: HTMLElement,
    private offline: Set<string>,
    settings: Project['settings']
  ) {
    this.background = transport.id === 'program' ? settings.background : ''
    const off = transport.use.subscribe((s, prev) => {
      if (s.retry !== prev.retry) {
        this.clear()
        this.refresh()
        return
      }
      if (s.request !== prev.request) {
        this.requestedAt = s.frame !== prev.frame && !s.reverse ? performance.now() : null
        this.schedule()
        return
      }
      if (
        prev.playing !== s.playing &&
        useProxy.getState().settings.originalPaused &&
        this.slots.some(
          ({ layer, editing }) =>
            choose(layer, this.offline.has(layer.asset.id), s.playing).proxy?.key !== editing?.key
        )
      ) {
        this.clear()
        this.schedule()
        return
      }
      if (prev.playing && !s.playing) {
        this.halt()
        if (this.pending) this.ready()
        else if (usePreferencesStore.getState().quality === 'auto' && s.divisor !== 1) this.draw()
      }
      if (prev.speed !== s.speed) {
        this.resetClock()
        this.sound()
      }
      if (prev.volume !== s.volume || prev.muted !== s.muted) this.sound()
    })
    const prefs = usePreferencesStore.subscribe((s, old) => {
      if (s.quality !== old.quality) this.draw()
      if (s.pitch !== old.pitch) this.sound()
    })
    this.unsubscribe = () => {
      off()
      prefs()
    }
    this.refresh()
  }
  private get state() {
    return this.transport.get()
  }
  private get video() {
    return this.slots.find((s) => s.layer.hold === undefined && s.el instanceof HTMLVideoElement)?.el as
      HTMLVideoElement | undefined
  }
  private get visual() {
    return this.slots.find((s) => !(s.el instanceof HTMLAudioElement))?.el as Picture | undefined
  }
  private get clock() {
    return this.slots.find((s) => s.layer.hold === undefined && s.el instanceof HTMLMediaElement)
  }
  private get media() {
    return this.slots.filter((s): s is Slot & { el: HTMLMediaElement } => s.el instanceof HTMLMediaElement)
  }
  levels() {
    return this.state.playing && !this.state.reverse && !this.pending
      ? (this.audio?.levels() ?? this.bus.levels())
      : []
  }
  get canvas() {
    return this.renderer.canvas
  }
  private halt() {
    ++this.epoch
    cancelAnimationFrame(this.raf)
    this.raf = 0
    if (this.vfc) this.video?.cancelVideoFrameCallback(this.vfc)
    this.vfc = 0
    for (const { el } of this.media) el.pause()
    this.bus.suspend()
    this.audio?.stop()
    if (this.waiting && !this.pending) clearTimeout(this.timeout)
    this.waiting = false
    this.stats.presented = null
    this.stats.sync = null
  }
  private clear() {
    this.halt()
    clearTimeout(this.timeout)
    cancelAnimationFrame(this.seekTask)
    this.seekTask = 0
    for (const { abort, el } of this.slots) {
      abort.abort()
      if (el instanceof HTMLMediaElement) this.bus.remove(el)
      el.removeAttribute('src')
      if (el instanceof HTMLMediaElement) el.load()
      el.remove()
    }
    this.slots = []
    holdEditing(this, [])
    if (this.transport.id === 'program' && useProxy.getState().show) useProxy.setState({ show: undefined })
    this.stats.total = this.stats.dropped = null
    this.pending = false
  }
  dispose() {
    this.proxies.clear()
    this.renderer.dispose?.()
    this.titleImages.clear()
    this.unsubscribe()
    for (const img of this.warm.values()) img.removeAttribute('src')
    this.warm.clear()
    this.clear()
    this.bus.close()
    this.audio?.dispose()
    this.transport.pause()
  }
  private fail(key: 'codecError' | 'offline' | 'playFailed' | 'seekTimeout' | 'previewLimited') {
    this.clear()
    this.transport.fail(key)
    this.renderer.canvas.width = 1
  }
  private schedule() {
    this.halt()
    this.aligned = false
    this.pending = true
    if (!this.seekTask)
      this.seekTask = requestAnimationFrame(() => {
        this.seekTask = 0
        this.refresh()
      })
  }
  private allowed(l: Layer) {
    const choice = choose(l, this.offline.has(l.asset.id), this.state.playing)
    return !choice.missing && (!!choice.proxy || l.asset.preview !== 'unsupported')
  }
  private layers(frame: number) {
    const scene = this.provider.at(frame)
    if (!scene.layers) return [scene.visual, scene.audio].filter((x): x is Layer => !!x)
    return scene.layers
      .filter((l) => (!this.provider.mixProject || !l.audioOnly) && this.allowed(l))
      .slice(0, 64)
      .map((l) => segment(l, frame, this.state.rate))
  }
  private edits?: Values
  previewEdits(values?: Values) {
    this.edits = values
    this.draw()
  }
  pictureFor(id: string) {
    const pic = this.slots.find((s) => s.layer.id === id)?.el
    if (
      (pic instanceof HTMLImageElement && pic.naturalWidth) ||
      (pic instanceof HTMLVideoElement && pic.readyState >= 2)
    )
      return pic
  }
  private titleImages = new Map<string, HTMLImageElement>()
  private pictures(captions = true) {
    const frame = this.state.frame
    const time = (l: Layer, camera = false) =>
      l.remapped
        ? animationFrame(
            l.remapped,
            fps(this.state.rate),
            local(frame, l.remapped.startFrame, l.remapped.durationFrames),
            camera
          )
        : l.duration
          ? local(frame, l.start, l.duration)
          : frame - l.start
    const pictures: PictureLayer[] = this.slots
      .flatMap(({ el, layer }) =>
        el instanceof HTMLAudioElement
          ? []
          : [
              {
                pic: el as Picture,
                order: layer.layer,
                color: layer.color,
                camera: layer.camera,
                plane: layer.plane,
                n: time(layer),
                cameraFrame: time(layer, true),
                frame,
                side: atCut(layer.sides, frame),
                fps: this.state.rate.num / this.state.rate.den,
                transform: layer.transform
                  ? (this.edits?.get(layer.id) ??
                    evaluateTransform(layer.transform, time(layer), layer.animation, {
                      width: layer.asset.metadata.width || 1920,
                      height: layer.asset.metadata.height || 1080
                    }))
                  : undefined
              }
            ]
      )
      .reverse()
    const titles = this.provider.titles?.(frame)
    if (!titles?.length) return pictures
    for (const title of titles) {
      if (!captions && title.layer === -1) continue
      const assets = new Map<string, CanvasImageSource>()
      for (const asset of title.images) {
        const url = assetUrl(asset.id, asset.thumbnailKey)
        let el = this.titleImages.get(url)
        if (!el) {
          el = new Image()
          el.onload = () => {
            if (this.titleImages.has(url)) this.draw()
          }
          el.src = url
          if (this.titleImages.size >= 12) this.titleImages.delete(this.titleImages.keys().next().value!)
          this.titleImages.set(url, el)
        }
        if (el.naturalWidth) assets.set(asset.id, el)
      }
      pictures.push({
        title,
        order: title.layer,
        frame,
        fps: fps(this.state.rate),
        assets,
        side: atCut(title.sides, frame),
        transform: this.edits?.get(title.clip.id)
      })
    }
    return pictures.sort((a, b) => (b.order ?? 0) - (a.order ?? 0))
  }
  update(provider: FrameProvider, count: number) {
    const before = this.provider.mixProject,
      after = provider.mixProject
    const retain =
      before &&
      after &&
      this.audio &&
      active(before).id === active(after).id &&
      before.settings === after.settings &&
      before.mediaAssets === after.mediaAssets &&
      active(before).tracks.length === active(after).tracks.length &&
      active(before).tracks.every((t, i) => t.clips === active(after).tracks[i].clips)
    if (retain && after) this.audio?.update(after)
    const remix = !retain && after !== before
    this.provider = provider
    if (remix && this.audio) {
      this.audio.dispose()
      this.audio = undefined
    }
    const s = this.state
    const frame = clampFrame(s.frame, count)
    const layers = this.layers(frame)
    this.transport.set({
      frame,
      count,
      inFrame: s.inFrame === null ? null : clampFrame(s.inFrame, count),
      outFrame: s.outFrame === null ? null : Math.min(s.outFrame, count)
    })
    if (
      !(remix && s.playing) &&
      !this.pending &&
      frame === s.frame &&
      layers.length === this.slots.length &&
      layers.every((l, i) => {
        const old = this.slots[i].layer
        return (
          old.id === l.id &&
          old.remapped?.remap === l.remapped?.remap &&
          old.remapped?.sourceSeconds === l.remapped?.sourceSeconds &&
          old.end === l.end &&
          old.asset.absolutePath === l.asset.absolutePath &&
          old.asset.modifiedAt === l.asset.modifiedAt &&
          old.asset.thumbnailKey === l.asset.thumbnailKey &&
          old.offset === l.offset &&
          old.start === l.start &&
          old.speed === l.speed &&
          old.hold === l.hold
        )
      })
    ) {
      this.slots.forEach((slot, i) => {
        slot.layer = layers[i]
      })
      this.sound()
      this.draw()
      return
    }
    this.schedule()
  }
  private same(layers: Layer[]) {
    return layers.length === this.slots.length && layers.every((item, i) => item === this.slots[i].layer)
  }
  private create(layer: Layer): Slot {
    const asset = layer.asset,
      abort = new AbortController(),
      opts = { signal: abort.signal }
    const { url, proxy: editing } = choose(layer, this.offline.has(asset.id), this.state.playing)
    const prefetched = this.warm.get(url)
    this.warm.delete(url)
    const el =
      asset.type === 'image'
        ? prefetched?.naturalWidth
          ? prefetched
          : new Image()
        : document.createElement(asset.type === 'video' && !layer.audioOnly ? 'video' : 'audio')
    el.crossOrigin = 'anonymous'
    el.addEventListener('error', () => (editing ? damaged(editing) : this.fail('codecError')), opts)
    if (el instanceof HTMLMediaElement) {
      el.preload = 'auto'
      el.muted = true
      for (const event of ['seeked', 'loadeddata', 'canplay'])
        el.addEventListener(event, () => (this.aligned ? this.ready() : this.align()), opts)
      el.addEventListener(
        'waiting',
        () => {
          if (this.pending || !this.state.playing) return
          this.waiting = true
          this.transport.set({ phase: 'buffering' })
          this.watchdog()
        },
        opts
      )
      el.addEventListener(
        'playing',
        () => {
          if (this.waiting && !this.pending && this.state.playing) {
            clearTimeout(this.timeout)
            this.waiting = false
            this.transport.set({ phase: 'playing' })
          }
        },
        opts
      )
    } else el.addEventListener('load', () => this.align(), opts)
    this.host.append(el)
    if (layer.proxy)
      void this.proxies.load(layer, this.state.rate, abort.signal).then((blob) => {
        if (abort.signal.aborted) return
        if (!blob) return this.fail('codecError')
        const url = URL.createObjectURL(blob)
        abort.signal.addEventListener('abort', () => URL.revokeObjectURL(url), { once: true })
        el.src = url
      })
    else if (el !== prefetched) el.src = url
    return { layer, abort, el, editing }
  }
  private watchdog(retry = true) {
    clearTimeout(this.timeout)
    this.timeout = window.setTimeout(
      () => {
        // A local decoder can stop emitting seeked/canplay after a rapid sequence of seeks.
        // Check current readiness first, then retry only the stalled native media once.
        if (retry && this.pending && !this.seekTask && !this.slots.some((s) => s.layer.proxy)) {
          if (this.aligned) this.ready()
          else this.align()
          if (!this.pending) return
          const stalled = this.media.filter(({ el }) => !el.error && (el.seeking || el.readyState < 2))
          if (stalled.length) {
            this.aligned = false
            for (const { el } of stalled) el.load()
            this.watchdog(false)
            return
          }
        }
        this.fail('seekTimeout')
      },
      this.slots.some((s) => s.layer.proxy) ? 125000 : 15000
    )
  }
  private refresh() {
    const { frame, count } = this.state
    const layers = this.layers(frame)
    const all = this.provider.at(frame).layers
    if (all) {
      const missing = all.find((l) => !this.allowed(l))
      this.transport.set({
        notice: missing
          ? this.offline.has(missing.asset.id)
            ? 'mediaOffline'
            : 'codecError'
          : all.length > 32
            ? 'unsupportedLayers'
            : null
      })
    }
    const asset = layers[0]?.asset ?? null
    const change = !this.same(layers)
    if (change) {
      this.clear()
      this.transport.set({
        asset,
        picture: false,
        error: null,
        phase: 'loading',
        hasAudio:
          !!this.provider.mixProject ||
          layers.some(
            (l) => !l.muted && (l.audioOnly || l.asset.type === 'audio' || l.asset.metadata.hasAudio)
          )
            ? true
            : asset?.type === 'video' && !layers[0].muted
              ? asset.metadata.hasAudio
              : false
      })
      if ((!this.state.playing || !layers.some((l) => !l.audioOnly)) && !this.draw(true)) return
      if (layers.some((l) => !this.allowed(l)))
        return this.fail(layers.some((l) => this.offline.has(l.asset.id)) ? 'offline' : 'codecError')
      this.slots = layers.map((l) => this.create(l))
      holdEditing(
        this,
        this.slots.flatMap((s) => (s.editing ? [s.editing.key] : []))
      )
    }
    if (!count && !asset) {
      this.draw(true)
      return
    }
    this.aligned = false
    this.pending = true
    this.watchdog()
    this.align()
  }
  // PNG dimensions may be known before pixels are drawable. Wait for every plane to finish.
  private align() {
    if (
      !this.pending ||
      this.seekTask ||
      this.slots.some(({ el }) =>
        el instanceof HTMLImageElement ? !el.complete || !el.naturalWidth : el.readyState < 2
      )
    )
      return
    this.aligned = true
    const { frame, rate } = this.state
    const pic = this.visual
    if (this.transport.id === 'source') {
      const editing = this.slots[0]?.editing
      const [width, height] = editing
        ? [
            this.slots[0].layer.asset.metadata.width ?? editing.width,
            this.slots[0].layer.asset.metadata.height ?? editing.height
          ]
        : pic
          ? dimensions(pic)
          : [0, 0]
      const seconds = editing ? this.slots[0].layer.asset.metadata.duration : this.media[0]?.el.duration
      const count = seconds && Number.isFinite(seconds) ? assetCount(seconds, rate) : 1
      this.transport.set({ width, height, count, frame: clampFrame(frame, count) })
    }
    for (const { el, layer } of this.media) {
      const time = mediaTime(layer, this.state.frame, rate)
      // Aim just inside the sample interval, avoiding timestamp rounding on exact boundaries.
      const target = Math.max(
        0,
        Math.min(el.duration - 0.0001, time + (el instanceof HTMLVideoElement ? 0.0001 : 0))
      )
      if (!Number.isFinite(target)) return this.fail('codecError')
      if (Math.abs(el.currentTime - target) > 0.0002 || el.seeking) {
        el.muted = true
        el.currentTime = target
      }
    }
    this.ready()
  }
  private ready() {
    if (
      !this.aligned ||
      !this.pending ||
      this.seekTask ||
      this.slots.some(({ el }) =>
        el instanceof HTMLImageElement ? !el.complete || !el.naturalWidth : el.seeking || el.readyState < 2
      )
    )
      return
    this.pending = false
    if (this.transport.id === 'program')
      useProxy.setState({ show: this.slots.find((s) => s.editing && !s.layer.audioOnly)?.editing })
    clearTimeout(this.timeout)
    const s = this.state
    if (!this.draw()) return
    if (this.requestedAt !== null) {
      const elapsed = performance.now() - this.requestedAt
      this.requestedAt = null
      for (const { layer, el } of this.slots)
        if (!layer.proxy && el instanceof HTMLVideoElement && !this.slots.some((x) => x.editing))
          telemetry.seek(layer.asset, elapsed)
    }
    this.transport.set({
      phase: s.playing ? 'playing' : s.started ? 'paused' : 'ready',
      picture: !!this.visual || !!this.provider.titles?.(s.frame).length
    })
    this.sound()
    if (!s.playing) return
    const epoch = this.epoch
    if (!s.reverse && this.provider.mixProject) {
      stopScrub()
      this.audio ??= new Scheduler()
      this.transport.set({ phase: 'buffering', hasAudio: true })
      void this.audio
        .play(this.provider.mixProject, s)
        .then((ok) => {
          if (!ok || epoch !== this.epoch || !this.state.playing) return
          this.transport.set({ phase: 'playing' })
          this.startMedia(epoch)
        })
        .catch((e) => {
          console.warn('Mix playback', String(e))
          if (epoch === this.epoch) {
            this.audio?.stop()
            this.transport.set({ notice: 'audioError' })
            this.transport.pause()
          }
        })
      return
    }
    this.startMedia(epoch)
  }
  private startMedia(epoch: number) {
    const s = this.state
    this.resetClock()
    if (!s.reverse) {
      for (const { el, layer } of this.media) {
        if (layer.hold !== undefined) continue
        if (layer.asset.metadata.hasAudio !== false && !layer.muted)
          this.bus.connect(el, layer.volume, layer.pan)
        void el.play().catch((e) => {
          if (epoch !== this.epoch || e.name === 'AbortError') return
          if (el instanceof HTMLAudioElement && this.video) {
            this.transport.set({ notice: 'audioError' })
            el.muted = true
          } else this.fail('playFailed')
        })
      }
      this.subscribeFrames(epoch)
    }
    this.raf = requestAnimationFrame(this.tick)
    this.preloadAdjacent()
  }
  private sound() {
    const s = this.state
    this.audio?.volume(s)
    for (const { el, layer } of this.media) {
      this.bus.adjust(el, layer.volume, layer.pan)
      el.volume = (s.volume / 100) * (layer.fade?.(s.frame) ?? 1)
      el.muted = !!this.provider.mixProject || this.pending || s.muted || s.reverse || layer.muted
      el.preservesPitch = layer.pitch ?? usePreferencesStore.getState().pitch
      try {
        el.playbackRate = s.speed * layer.speed
      } catch {
        this.fail('playFailed')
        return
      }
    }
  }
  private resetClock() {
    this.anchor = performance.now()
    this.origin = this.state.frame
    this.updates = 0
    this.lastDrawn = -1
    this.presentation = { fps: 0, drawMs: 0, gaps: 0, frame: -1 }
    this.lastSample = this.anchor
    this.frames = 0
  }
  private subscribeFrames(epoch: number) {
    const v = this.video
    this.hasVideoCallback = !!v?.requestVideoFrameCallback
    if (!v || !this.hasVideoCallback) return
    const present = () => {
      if (epoch !== this.epoch) return
      this.frames++
      this.vfc = v.requestVideoFrameCallback(present)
      // Skip the old frame when a callback races a timeline cut.
      if (this.same(this.layers(this.position(performance.now())))) this.draw()
    }
    this.vfc = v.requestVideoFrameCallback(present)
  }
  private position(now: number) {
    const s = this.state,
      clock = this.clock
    const n = this.audio?.sample()
    if (!s.reverse && n !== undefined && this.provider.mixProject) {
      const exact = sampleToFrame(n, s.rate, sequenceSettings(this.provider.mixProject).sampleRate)
      if (clock && clock.el instanceof HTMLVideoElement && !clock.el.seeking && !clock.layer.proxy) {
        const wanted = mediaTime(clock.layer, exact, s.rate)
        if (Number.isFinite(wanted) && Math.abs(clock.el.currentTime - wanted) > 0.085)
          clock.el.currentTime = wanted
      }
      return Math.floor(exact)
    }
    if (!s.reverse && clock && clock.el instanceof HTMLMediaElement) {
      const { el, layer } = clock
      if (el.ended) return Math.min(s.count, layer.end)
      return containingFrame(timelineTime(layer, el.currentTime, s.rate), s.rate)
    }
    return (
      this.origin + (s.reverse ? -1 : 1) * Math.floor(((now - this.anchor) / 1000) * fps(s.rate) * s.speed)
    )
  }
  private tick = (now: number) => {
    const s = this.state
    if (!s.playing || this.pending) return
    const n = this.position(now),
      [start, end] = range(s)
    if ((!s.reverse && n >= end) || (s.reverse && n < start)) {
      if (s.loop !== 'off' || s.work?.repeat) this.transport.seek(s.reverse ? end - 1 : start, true)
      else {
        this.halt()
        this.transport.set({
          playing: false,
          reverse: false,
          frame: s.reverse ? start : end - 1,
          phase: 'ended',
          work: null
        })
        if (!this.same(this.layers(this.state.frame))) this.refresh()
        else this.draw()
      }
      return
    }
    if (s.reverse && n !== s.frame && now - this.lastReverse >= 65) {
      this.lastReverse = now
      this.transport.seek(n, true)
      return
    }
    if (!s.reverse && n !== s.frame) {
      const frame = clampFrame(n, s.count)
      this.transport.set({ frame })
      for (const { el, layer } of this.media) if (layer.fade) el.volume = (s.volume / 100) * layer.fade(frame)
      if (!this.same(this.layers(frame))) {
        this.refresh()
        return
      }
      const animated =
        !!this.provider.titles?.(frame).length ||
        !!this.provider.titles?.(s.frame).length ||
        this.slots.some(
          ({ layer }) =>
            layer.sides?.length || layer.color || layer.camera?.enabled || hasMotion(layer.animation)
        )
      if ((animated || (!this.hasVideoCallback && this.video)) && !this.draw()) return
    }
    const primary = this.clock
    if (primary && primary.el instanceof HTMLMediaElement) {
      const time = timelineTime(primary.layer, primary.el.currentTime, s.rate)
      let worst: number | null = null
      for (const audio of this.media) {
        if (audio.el === primary.el || audio.el.paused || audio.el.seeking) continue
        const desired =
          audio.layer.offset + (time - framesToSeconds(audio.layer.start, s.rate)) * audio.layer.speed
        const diff = audio.el.currentTime - desired
        if (worst === null || Math.abs(diff * 1000) > Math.abs(worst)) worst = diff * 1000
        const base = s.speed * audio.layer.speed
        // Use a small, pitch-preserving rate correction for persistent offsets. Hard seeks are audible.
        if (Math.abs(diff) > 0.05) audio.el.currentTime = Math.max(0, desired)
        else if (
          audio.el instanceof HTMLAudioElement &&
          audio.el.preservesPitch &&
          base >= 0.25 &&
          base <= 4
        ) {
          const rate = base * (Math.abs(diff) > 0.008 ? 1 - Math.sign(diff) * 0.015 : 1)
          if (Math.abs(rate - audio.el.playbackRate) > 0.0001) audio.el.playbackRate = rate
        }
      }
      this.stats.sync = worst
    }
    if (now - this.lastSample >= 1000) {
      this.presentation.fps = (this.updates * 1000) / (now - this.lastSample)
      if (this.video) {
        const v = this.video,
          q = v.getVideoPlaybackQuality?.()
        this.stats.dropped = q?.droppedVideoFrames ?? null
        this.stats.total = q?.totalVideoFrames ?? null
        if (this.hasVideoCallback && !s.reverse) {
          this.stats.presented = (this.frames * 1000) / (now - this.lastSample)
        }
      }
      if (!s.reverse && s.speed === 1)
        for (const { layer, el } of this.slots)
          if (!layer.proxy && el instanceof HTMLVideoElement && !this.slots.some((x) => x.editing))
            telemetry.playback(
              layer.asset,
              this.presentation.fps,
              el === this.video ? this.stats.presented : null,
              this.presentation.drawMs,
              this.slots.length
            )
      if (usePreferencesStore.getState().quality === 'auto' && this.updates > 2) {
        const before = this.quality.divisor
        const target = Math.min(60, fps(s.rate) * s.speed)
        const relative = this.presentation.fps / target
        if (
          this.quality.sample(
            Math.min(relative, 1000 / Math.max(1, this.presentation.drawMs) / target),
            now
          ) !== before
        )
          this.draw()
      }
      this.updates = 0
      this.frames = 0
      this.lastSample = now
    }
    this.raf = requestAnimationFrame(this.tick)
  }
  private compositionKey(w: number, h: number, divisor: number) {
    if (
      this.transport.id !== 'program' ||
      this.edits ||
      !this.slots.length ||
      this.slots.some((s) => s.layer.proxy || s.layer.color) ||
      this.provider.titles?.(this.state.frame).length
    )
      return
    return frameCache.composition(
      this.provider,
      this.slots.map(({ layer, editing }) => [
        layer.asset.id,
        layer.id,
        layer.asset.modifiedAt,
        layer.asset.thumbnailKey,
        editing?.key
      ]),
      [this.state.frame, w, h, divisor, this.background]
    )
  }
  private draw(blank = false) {
    const s = this.state
    if (!blank && this.pending) return false
    const quality = usePreferencesStore.getState().quality
    const divisor = quality === 'auto' ? (s.playing ? this.quality.divisor : 1) : scales[quality]
    if (divisor !== s.divisor) this.transport.set({ divisor })
    const [w, h] = resolution(s.width, s.height, divisor)
    const pic = blank ? undefined : this.visual
    const l = this.slots[0]?.layer,
      a = l?.asset
    const key =
      pic && a && !s.playing && pic instanceof HTMLVideoElement && this.transport.id === 'source'
        ? JSON.stringify([
            'canvas-v1',
            a.id,
            a.modifiedAt,
            a.thumbnailKey,
            this.slots[0]?.editing?.key,
            mediaTime(l, s.frame, s.rate),
            w,
            h,
            this.background
          ])
        : !s.playing && !blank
          ? this.compositionKey(w, h, divisor)
          : undefined
    try {
      const started = performance.now()
      this.renderer.paint(w, h, this.background, pic, key, blank ? undefined : this.pictures(), divisor)
      if (!blank) {
        this.presentation.drawMs = performance.now() - started
        this.presentation.frame = s.frame
        if (s.playing && s.frame !== this.lastDrawn) {
          if (
            this.lastDrawn >= 0 &&
            s.speed === 1 &&
            !s.reverse &&
            s.frame > this.lastDrawn &&
            s.frame - this.lastDrawn < fps(s.rate)
          )
            this.presentation.gaps += s.frame - this.lastDrawn - 1
          this.lastDrawn = s.frame
          this.updates++
        }
      }
      if (this.canvas?.dataset) this.canvas.dataset.presentedFrame = blank ? '' : String(s.frame)
      return true
    } catch {
      this.fail('previewLimited')
      return false
    }
  }
  // During still playback we intentionally reuse the last paint. Repaint once
  // for a frame-specific handoff, without accepting a stale video decoder.
  prepareCapture(frame: number) {
    if (this.pending || this.state.frame !== frame || this.state.error) return false
    if (this.canvas?.dataset.presentedFrame === String(frame)) return true
    return (
      !this.video &&
      this.same(this.layers(frame)) &&
      this.slots.some(({ layer }) => layer.asset.type === 'image') &&
      this.draw()
    )
  }
  capture(
    size: 'original' | 'projectSize' | 'currentPreview',
    settings: Project['settings'],
    captions = true
  ) {
    const pic = this.visual,
      s = this.state
    if (
      (!s.picture && !this.provider.titles?.(s.frame).length) ||
      this.pending ||
      (!pic && !this.provider.titles?.(s.frame).length) ||
      s.error ||
      this.video?.seeking
    )
      throw Error('No frame')
    if (size === 'currentPreview') return this.canvas
    const [w, h] = size === 'original' && pic ? dimensions(pic) : [settings.width, settings.height]
    const target = new CanvasRenderer(document.createElement('canvas'))
    target.paint(
      w,
      h,
      size === 'original' ? '' : settings.background,
      pic,
      undefined,
      this.pictures(captions)
    )
    return target.canvas
  }
}
export function sourceInfo(asset: MediaAsset | null, p: Project) {
  const rate = asset ? assetRate(asset, p.settings.frameRate) : p.settings.frameRate
  const count = !asset || asset.type === 'subtitle' ? 0 : assetCount(asset.metadata.duration ?? 0, rate)
  return { rate, count }
}
