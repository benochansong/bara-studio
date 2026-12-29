export const tones = [50, 60, 100, 250, 440, 1000, 3000, 6000, 10000]
export const sampleRates = [16000, 44100, 48000, 96000]
export const patterns = [
  'silence',
  'impulse',
  'sine',
  'white',
  'pink',
  'sweep',
  'step',
  'stereo',
  '50 Hz',
  '60 Hz',
  'burst',
  'click',
  'clipped',
  'speech'
] as const
export function signal(k: (typeof patterns)[number], hz: number, n = hz, f = 1000) {
  const data = new Float32Array(n * 2)
  let seed = 73281
  const rnd = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 31 - 1
  const sin = (x: number) => Math.sin(2 * Math.PI * x)
  let a = 0,
    b = 0,
    c = 0
  for (let i = 0; i < n; i++) {
    const t = i / hz,
      w = rnd(),
      tone = sin(t * f) * 0.5
    let v = 0
    switch (k) {
      case 'impulse':
        v = i === 17 ? 0.5 : 0
        break
      case 'sine':
        v = tone
        break
      case 'white':
        v = w * 0.15
        break
      case 'pink':
        a = 0.997 * a + 0.03 * w
        b = 0.963 * b + 0.12 * w
        c = 0.57 * c + 0.42 * w
        v = 0.28 * (a + b + c + 0.18 * w)
        break
      case 'sweep':
        v = 0.35 * sin(t * (20 + (0.2 * hz * i) / n))
        break
      case 'step':
        v = i < n / 3 ? 0.01 : i < (n * 2) / 3 ? 0.7 : 0.04
        break
      case 'stereo':
        v = tone
        break
      case '50 Hz':
        v = 0.4 * sin(t * 50)
        break
      case '60 Hz':
        v = 0.4 * sin(t * 60)
        break
      case 'burst':
        v = t % 0.2 < 0.04 ? 0.6 * sin(6500 * t) : 0
        break
      case 'click':
        v = i % 200 === 25 ? 0.9 : 0
        break
      case 'clipped':
        v = Math.max(-1, Math.min(1, tone * 4))
        break
      case 'speech':
        v =
          (0.34 * sin(t * 171) + 0.11 * sin(t * 342) + 0.05 * sin(t * 2500)) * Math.max(0, sin(t * 3)) +
          0.01 * w
        break
    }
    data[2 * i] = v
    data[2 * i + 1] = k === 'stereo' ? v * 0.1 : v
  }
  return data
}
