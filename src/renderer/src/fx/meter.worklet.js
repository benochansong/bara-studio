// Read-only tap in a silent parallel branch. Two transferable buffers impose
// back pressure when analysis or the renderer falls behind.
class BaraMeterTap extends AudioWorkletProcessor {
  constructor() {
    super()
    this.size = Math.min(32768, Math.ceil(sampleRate / 10))
    this.pool = [new Float32Array(this.size * 2), new Float32Array(this.size * 2)]
    this.position = 0
    this.running = true
    this.port.onmessage = ({ data }) => {
      if (data === null) {
        this.running = false
        return
      }
      this.pool.push(data)
    }
  }
  process(inputs) {
    const channels = inputs[0],
      left = channels[0],
      right = channels[1] || left
    if (!left || !this.pool.length) return this.running
    let x = this.pool[0]
    for (let i = 0; i < left.length; i++) {
      x[this.position++] = left[i]
      x[this.position++] = right[i]
      if (this.position === x.length) {
        this.pool.shift()
        this.port.postMessage(x, [x.buffer])
        this.position = 0
        if (!this.pool.length) break
        x = this.pool[0]
      }
    }
    return this.running
  }
}
registerProcessor('bara-meter', BaraMeterTap)
