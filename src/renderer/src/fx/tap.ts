import url from './meter.worklet.js?url&no-inline'
const modules = new WeakMap<AudioContext, Promise<void>>()
export function tap(ctx: AudioContext, source: GainNode, update: (data: Float32Array) => void) {
  let done = false,
    node: AudioWorkletNode | undefined
  if (!ctx.audioWorklet) return () => {}
  let task = modules.get(ctx)
  if (!task) {
    task = ctx.audioWorklet.addModule(url)
    modules.set(ctx, task)
  }
  void task
    .then(() => {
      if (done) return
      const ring = new Float32Array(65536)
      node = new AudioWorkletNode(ctx, 'bara-meter', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [1]
      })
      node.port.onmessage = ({ data }: { data: Float32Array }) => {
        if (done || !node) return
        ring.copyWithin(0, data.length)
        ring.set(data, ring.length - data.length)
        node.port.postMessage(data, [data.buffer])
        update(ring.slice())
      }
      source.connect(node)
      node.connect(ctx.destination)
    })
    .catch(() => {
      modules.delete(ctx)
    })
  return () => {
    done = true
    if (!node) return
    node.port.postMessage(null)
    node.port.close()
    node.disconnect()
    source.disconnect(node)
  }
}
