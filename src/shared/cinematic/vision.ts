import { region, clamp, centerOf, type CameraSubject, type Tracking } from './schema'
import type { XY } from '../geometry'
export type ProxyFrame = { width: number; height: number; data: Uint8ClampedArray }
const gray = (p: ProxyFrame) => {
  const a = new Uint8Array(p.width * p.height)
  for (let i = 0; i < a.length; i++)
    a[i] = (p.data[i * 4] * 77 + p.data[i * 4 + 1] * 150 + p.data[i * 4 + 2] * 29) >> 8
  return a
}
// Connected components on a contrast grid. The detector never assigns a semantic class.
export function detect(p: ProxyFrame) {
  const { width: w, height: h } = p,
    pix = gray(p),
    cols = 24,
    rows = 16,
    weight = new Float32Array(rows * cols)
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x,
        g = Math.abs(pix[i - 1] - pix[i + 1]) + Math.abs(pix[i - w] - pix[i + w])
      weight[Math.floor((x * cols) / w) + cols * Math.floor((y * rows) / h)] += Math.max(0, g - 18)
    }
  const peak = Math.max(...weight),
    threshold = Math.max(82, peak * 0.105)
  const found: CameraSubject[] = []
  for (let i = 0; i < weight.length; i++) {
    if (weight[i] < threshold) continue
    const stack = [i]
    let left = cols,
      right = 0,
      top = rows,
      bottom = 0,
      mass = 0
    while (stack.length) {
      const j = stack.pop()!,
        x = j % cols,
        y = Math.floor(j / cols)
      if (weight[j] < threshold) continue
      mass += weight[j]
      weight[j] = 0
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
      if (x) stack.push(j - 1)
      if (x < cols - 1) stack.push(j + 1)
      if (y) stack.push(j - cols)
      if (y < rows - 1) stack.push(j + cols)
    }
    const box = { x: left / cols, y: top / rows, w: (right + 1 - left) / cols, h: (bottom + 1 - top) / rows }
    if (box.w * box.h > 0.78 || box.w * box.h < 0.004) continue
    const c = centerOf(box),
      score = clamp(
        0.22 + 0.14 * Math.log(1 + mass / peak) - 0.14 * Math.hypot(c.x - 0.5, c.y - 0.5),
        0.1,
        0.8
      )
    const s = region(box, 'Region', score, 'region-' + i)
    s.priority = Math.round(score * 100)
    found.push(s)
  }
  return found.sort((a, b) => b.priority - a.priority).slice(0, 5)
}
export function tracker(p: ProxyFrame, s: CameraSubject, k: Tracking) {
  const { width: w, height: h } = p,
    initial = gray(p),
    start = centerOf(s.box)
  const patch: number[] = [],
    mask: number[] = []
  const velocity = { x: 0, y: 0 }
  let last = { ...start },
    lost = 0
  for (let j = -5; j <= 5; j++)
    for (let i = -5; i <= 5; i++) {
      const dx = Math.round(i * s.box.w * w * 0.111),
        dy = Math.round(j * s.box.h * h * 0.111)
      const x = Math.round(start.x * w) + dx,
        y = Math.round(start.y * h) + dy
      if (x < 0 || x >= w || y < 0 || y >= h) continue
      mask.push(dx, dy)
      patch.push(initial[y * w + x])
    }
  // Include both sides of the selection boundary on low-detail rectangular targets.
  if (new Set(patch).size <= 4) {
    for (const sign of [-1, 1])
      for (let j = -3; j <= 3; j++)
        for (const inset of [-1, 0, 1]) {
          const edge = Math.round((sign * s.box.w * w) / 2) + inset,
            vertical = Math.round((sign * s.box.h * h) / 2) + inset
          for (const [dx, dy] of [
            [edge, Math.round((j * s.box.h * h) / 8)],
            [Math.round((j * s.box.w * w) / 8), vertical]
          ]) {
            const x = Math.round(start.x * w) + dx,
              y = Math.round(start.y * h) + dy
            if (x >= 0 && x < w && y >= 0 && y < h) {
              mask.push(dx, dy)
              patch.push(initial[y * w + x])
            }
          }
        }
  }
  const mean = patch.reduce((a, b) => a + b, 0) / patch.length
  const contrast = Math.sqrt(patch.reduce((sum, x) => sum + (x - mean) ** 2, 0) / patch.length)
  return (next: ProxyFrame, dt: number) => {
    if (next.width !== w || next.height !== h) throw Error('dimensions')
    const a = gray(next),
      predict = lost > k.recovery ? 0 : Math.min(0.2, dt + lost),
      cx = Math.round((last.x + velocity.x * predict) * w),
      cy = Math.round((last.y + velocity.y * predict) * h)
    const radius = Math.ceil(Math.min(0.38, 0.025 + k.speed * (dt + lost)) * Math.max(w, h))
    let best = Infinity,
      bx = cx,
      by = cy
    const search = (x: number, y: number, r: number, step: number) => {
      for (let j = Math.max(0, y - r); j <= Math.min(h - 1, y + r); j += step)
        for (let i = Math.max(0, x - r); i <= Math.min(w - 1, x + r); i += step) {
          let cost = 0.17 * Math.hypot(i - cx, j - cy) * patch.length
          for (let n = 0; n < patch.length && cost < best; n++) {
            const xx = i + mask[n * 2],
              yy = j + mask[n * 2 + 1]
            cost += xx < 0 || yy < 0 || xx >= w || yy >= h ? 150 : Math.abs(a[yy * w + xx] - patch[n])
          }
          if (cost < best) {
            best = cost
            bx = i
            by = j
          }
        }
    }
    search(cx, cy, radius, 2)
    search(bx, by, 2, 1)
    const confidence = contrast > 5 ? clamp(1 - best / patch.length / Math.max(25, contrast * 1.25)) : 0
    if (confidence < 0.49) {
      lost += dt
      return { ...last, confidence: Math.min(0.48, confidence) }
    }
    const pos = { x: bx / w, y: by / h },
      elapsed = Math.max(0.001, lost + dt)
    for (const axis of ['x', 'y'] as const)
      velocity[axis] =
        0.5 * velocity[axis] + 0.5 * clamp((pos[axis] - last[axis]) / elapsed, -k.speed, k.speed)
    last = pos
    lost = 0
    return { ...pos, confidence }
  }
}
export function sampleAt(s: CameraSubject, time: number) {
  const a = s.samples
  if (!a.length) return { ...centerOf(s.box), confidence: s.confidence }
  let l = 0,
    r = a.length - 1
  while (r - l > 1) {
    const m = (l + r) >> 1
    if (a[m].time <= time) l = m
    else r = m
  }
  const b = a[l],
    c = a[r],
    u = clamp((time - b.time) / Math.max(1e-9, c.time - b.time))
  return {
    x: b.x + (c.x - b.x) * u,
    y: b.y + (c.y - b.y) * u,
    confidence: b.confidence + (c.confidence - b.confidence) * u
  }
}
export function steady(last: XY, next: XY, dt: number, k: Tracking) {
  const x = next.x - last.x,
    y = next.y - last.y,
    d = Math.hypot(x, y)
  if (d <= k.dead) return last
  const gain = (1 - Math.exp((-dt * (1 + 24 * k.response)) / (1 + 5 * k.smooth))) * k.strength
  const a = Math.min(k.speed * dt, (d - k.dead) * gain) / d
  return { x: last.x + x * a, y: last.y + y * a }
}
export async function follow(
  times: number[],
  at: number,
  direction: 'Forward' | 'Backward' | 'Both',
  subjects: CameraSubject[],
  k: Tracking,
  read: (t: number) => Promise<ProxyFrame>,
  signal: AbortSignal,
  progress?: (n: number) => void
) {
  const first = await read(at),
    out = structuredClone(subjects),
    list = Array.from(new Set(times)).sort((a, b) => a - b)
  let count = 0
  for (const s of out) if (!s.locked) s.samples = [{ time: at, ...centerOf(s.box), confidence: 1 }]
  for (const sign of [1, -1]) {
    if ((sign === 1 && direction === 'Backward') || (sign === -1 && direction === 'Forward')) continue
    let prev = at
    const trackers = out.map((s) => (s.locked ? undefined : tracker(first, s, k)))
    for (const time of sign > 0 ? list : list.slice().reverse()) {
      if ((time - at) * sign <= 0) continue
      signal.throwIfAborted()
      const frame = await read(time)
      signal.throwIfAborted()
      out.forEach((s, i) => {
        const match = trackers[i]?.(frame, Math.abs(time - prev))
        if (match) s.samples.push({ time, ...match })
      })
      prev = time
      progress?.(++count)
    }
  }
  out.forEach((s) => s.samples.sort((a, b) => a.time - b.time))
  return out
}
