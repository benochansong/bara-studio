import type { Mapping, Match } from './model'
import { defaults } from './model'
import { key, curve } from './curves'
import { calculateOutputDuration, cycle, type Range } from './mapping'
export const names = [
  'Normal Speed',
  'Half Speed',
  'Quarter Speed',
  'Double Speed',
  'Triple Speed',
  'Quad Speed',
  'Ultra Slow',
  'Ultra Fast',
  'Reverse',
  'Freeze Frame',
  'Cinematic Slowdown',
  'Cinematic Acceleration',
  'Smooth Speed Ramp',
  'Dramatic Slow Motion',
  'Slow Motion Entrance',
  'Slow Motion Exit',
  'Fast to Slow',
  'Slow to Fast',
  'Smooth Time Shift',
  'Cinematic Freeze',
  'Action Ramp',
  'Impact Slowdown',
  'Speed Burst',
  'Extreme Acceleration',
  'Quick Reverse',
  'Boomerang',
  'Ping Pong',
  'Rapid Replay',
  'Freeze and Resume',
  'Fast Slow Fast',
  'Documentary Slow Motion',
  'Industrial Time Lapse',
  'Construction Time Lapse',
  'Educational Freeze',
  'Detail Analysis',
  'Product Showcase',
  'Before and After Replay',
  'Sports Replay',
  'Highlight Moment',
  'Smooth Duration Match'
]
export const ko =
  '정상 속도|절반 속도|4분의 1 속도|두 배속|세 배속|네 배속|초저속|초고속|역재생|정지 화면|시네마 감속|시네마 가속|부드러운 속도 변화|극적인 저속|저속 진입|저속 퇴장|고속에서 저속|저속에서 고속|부드러운 시간 이동|시네마 정지|액션 가속|충격 감속|순간 가속|극한 가속|빠른 역재생|부메랑|왕복 반복|빠른 재생 반복|정지 후 재개|고속 저속 고속|다큐멘터리 저속|산업 타임랩스|건설 타임랩스|교육용 정지|세부 분석|제품 소개|전후 비교 반복|스포츠 다시 보기|주요 순간|부드러운 길이 맞춤'.split(
    '|'
  )
export const rates = [
  0.01,
  0.05,
  0.1,
  0.125,
  0.2,
  0.25,
  1 / 3,
  0.4,
  0.5,
  0.6,
  0.75,
  0.8,
  0.9,
  1,
  1.25,
  1.5,
  2,
  3,
  4,
  5,
  10,
  20,
  50,
  100
]
const ramps: Record<number, number[]> = {
  11: [1, 0.35],
  12: [1, 2.2],
  13: [1, 2, 4, 0.25, 1],
  14: [1, 0.1, 0.1],
  15: [0.2, 1, 1],
  16: [1, 1, 0.2],
  17: [4, 0.5],
  18: [0.5, 4],
  19: [0.5, 1.5, 0.5],
  21: [1, 4, 0.3, 2],
  22: [2, 0.12, 0.12, 1],
  23: [1, 1, 6, 1, 1],
  24: [1, 4, 12],
  30: [3, 0.25, 3],
  35: [1, 0.15, 0.15, 0.6],
  36: [0.8, 1.4, 0.8],
  39: [1.6, 0.25, 1.6],
  40: [0.9, 1.1, 0.9]
}
export const styles = [
  'Documentary',
  'Economic News',
  'Educational',
  'Ranking Video',
  'Industrial Process',
  'Sports Analysis',
  'Cinematic',
  'Travel',
  'Shorts',
  'Custom'
]
export function style(i = 9): Match {
  const [min, max] = [
    [0.85, 1.15],
    [0.9, 1.2],
    [0.8, 1.2],
    [0.8, 1.4],
    [0.5, 20],
    [0.25, 2],
    [0.75, 1.5],
    [0.5, 5],
    [0.75, 3],
    [0.8, 1.25]
  ][i]
  return {
    min,
    max,
    minimum: 1,
    maximum: 1e9,
    strategy: 'balanced',
    priority: ['image', 'speed'],
    style: i,
    allocation: i === 2 || i === 3 || i === 5 ? 'weighted' : 'minimum'
  }
}
export function preset(id: number, b: Range, duration: number) {
  const m = defaults(duration),
    len = b.end - b.start
  m.preset = id
  m.rate =
    (
      {
        2: 0.5,
        3: 0.25,
        4: 2,
        5: 3,
        6: 4,
        7: 0.05,
        8: 10,
        25: 2,
        27: 0.65,
        28: 2.5,
        31: 0.8,
        32: 12,
        33: 60,
        38: 0.5
      } as Record<number, number>
    )[id] ?? 1
  m.reverse = id === 9 || id === 25
  let frames = calculateOutputDuration(b, m.rate)
  if (id === 10) {
    m.mode = 'freeze'
    m.anchor = len * 0.5
    frames = Math.max(1, Math.round(2 * b.fps))
  }
  if ([32, 33].includes(id)) m.mode = 'lapse'
  if (ramps[id]) {
    m.mode = 'speed'
    const values = ramps[id]
    const points = (n: number) =>
      values.map((v, i) =>
        key(Math.round((n * i) / (values.length - 1)), v, id === 21 || id === 23 ? 'linear' : 'ease-in-out')
      )
    const ave = curve(points(1200)).sums.at(-1)! / 1200
    frames = Math.max(values.length - 1, Math.round((len * b.fps) / ave))
    const keys = points(frames),
      scale = (len * b.fps) / curve(keys).sums.at(-1)!
    m.keys = keys.map((k) => ({ ...k, value: k.value * scale }))
  }
  if ([20, 29, 34].includes(id)) {
    const h = Math.round((id === 20 ? 1 : id === 29 ? 0.5 : 3) * b.fps),
      at = Math.floor(frames * (id === 20 ? 0.8 : id === 29 ? 0.5 : 0.3))
    m.inserts = [{ at, length: h, source: at / b.fps, replace: false }]
    frames += h
  }
  let repeats = 1
  if ([26, 27, 28, 37, 38].includes(id)) {
    m.mode = id <= 27 ? 'ping' : 'loop'
    if (id === 27) {
      m.hold = Math.round(0.15 * b.fps)
      m.turn = 0.6
      m.back = 1.5
    }
    repeats = id === 26 ? 1 : id === 28 ? 3 : 2
    frames = cycle(m, b).period * repeats + (m.mode === 'ping' ? 1 : 0)
  }
  if (id === 40) {
    m.rate = (len * b.fps) / duration
    m.keys = m.keys.map((k) => ({
      ...k,
      frame: Math.round((k.frame * duration) / frames),
      value: (k.value * frames) / duration
    }))
    frames = duration
  }
  if ([7, 14, 22, 35].includes(id)) m.interpolation.method = 'flow'
  else if (m.rate < 1 || ramps[id]) m.interpolation.method = 'blend'
  if (m.rate >= 5 || m.reverse || m.mode === 'freeze' || m.mode === 'ping') m.audio = 'mute'
  return { mapping: m, frames, repeats, required: len, types: ['video', 'audio'] }
}
export function imageSequence(names: string[], numeric = true) {
  const result = numeric
    ? [...names].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
    : names.slice()
  const missing: string[] = [],
    duplicates: string[] = [],
    seen = new Set<string>()
  let previous: number | undefined
  for (const name of result) {
    const n = name.match(/(\d+)(?=\D*$)/)?.[1]
    if (seen.has(name) || (n && previous === +n)) duplicates.push(name)
    if (n && previous !== undefined && +n > previous + 1) missing.push(previous + 1 + '–' + (+n - 1))
    previous = n ? +n : undefined
    seen.add(name)
  }
  return { result, missing, duplicates }
}
export function holds(m: Mapping, n: number, length: number, source: number, replace = false) {
  return {
    ...m,
    inserts: [...(m.inserts ?? []), { at: n + m.offset, length, source, replace }].sort((a, b) => a.at - b.at)
  }
}
