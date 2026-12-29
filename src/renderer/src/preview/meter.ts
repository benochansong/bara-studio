export function db(samples: Float32Array) {
  let peak = 0
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample))
  return 20 * Math.log10(peak)
}
export const linearGain = (db: number) => 10 ** (Math.min(12, Math.max(-120, db)) / 20)
export class AudioBus {
  private ctx?: AudioContext
  private nodes = new Map<
    HTMLMediaElement,
    { node: MediaElementAudioSourceNode; gain: GainNode; pan: StereoPannerNode }
  >()
  private channels: AnalyserNode[] = []
  private samples = new Float32Array(1024)
  private splitter?: ChannelSplitterNode
  connect(el: HTMLMediaElement, volume = 0, balance = 0) {
    try {
      if (!this.ctx) {
        const ctx = (this.ctx = new AudioContext())
        const split = (this.splitter = ctx.createChannelSplitter(2))
        this.channels = [0, 1].map((i) => {
          const analyser = ctx.createAnalyser()
          analyser.fftSize = this.samples.length
          split.connect(analyser, i)
          return analyser
        })
      }
      if (!this.nodes.has(el)) {
        const node = this.ctx.createMediaElementSource(el)
        const gain = this.ctx.createGain(),
          pan = this.ctx.createStereoPanner()
        gain.gain.value = linearGain(volume)
        pan.pan.value = Math.max(-1, Math.min(1, balance / 100))
        node.connect(gain).connect(pan)
        pan.connect(this.ctx.destination)
        this.nodes.set(el, { node, gain, pan })
        pan.connect(this.splitter!)
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {})
    } catch {
      this.channels = []
    }
  }
  adjust(el: HTMLMediaElement, volume = 0, balance = 0) {
    const item = this.nodes.get(el)
    if (!item || !this.ctx) return
    item.gain.gain.setTargetAtTime(linearGain(volume), this.ctx.currentTime, 0.008)
    item.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, balance / 100)), this.ctx.currentTime, 0.008)
  }
  levels() {
    if (this.ctx?.state !== 'running' || !this.nodes.size) return []
    return this.channels.map((a) => {
      a.getFloatTimeDomainData(this.samples)
      return db(this.samples)
    })
  }
  remove(el: HTMLMediaElement) {
    const entry = this.nodes.get(el)
    if (entry) {
      entry.node.disconnect()
      entry.gain.disconnect()
      entry.pan.disconnect()
    }
    this.nodes.delete(el)
  }
  suspend() {
    if (this.ctx?.state === 'running') void this.ctx.suspend().catch(() => {})
  }
  close() {
    for (const el of this.nodes.keys()) this.remove(el)
    this.splitter?.disconnect()
    this.channels.forEach((a) => a.disconnect())
    void this.ctx?.close().catch(() => {})
    this.ctx = undefined
  }
}
