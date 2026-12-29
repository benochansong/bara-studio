import { gates, knobs, settings, styles, tempos, type Settings } from './model'
// tempo index then levels in knob order. Values govern placement thresholds and motion.
const values = [
  [3, 56, 55, 60, 45, 38, 54, 65, 48, 50, 54, 34, 44, 42, 55],
  [2, 50, 34, 64, 37, 52, 35, 35, 72, 64, 38, 21, 58, 86, 59],
  [3, 55, 49, 42, 18, 24, 89, 74, 18, 18, 76, 8, 24, 20, 28],
  [2, 54, 42, 78, 48, 36, 70, 48, 52, 35, 68, 31, 42, 52, 56],
  [3, 58, 56, 59, 32, 46, 84, 69, 31, 35, 63, 38, 38, 35, 44],
  [1, 52, 30, 52, 31, 42, 26, 43, 55, 86, 30, 13, 56, 75, 64],
  [1, 52, 33, 48, 28, 34, 42, 66, 33, 76, 35, 11, 45, 63, 46],
  [3, 62, 52, 67, 36, 31, 86, 58, 34, 27, 72, 28, 36, 42, 70],
  [4, 53, 67, 61, 25, 30, 68, 55, 30, 26, 68, 12, 25, 22, 40],
  [5, 79, 90, 85, 70, 63, 82, 97, 74, 72, 56, 65, 65, 58, 75],
  [2, 34, 39, 34, 10, 10, 38, 39, 12, 28, 44, 0, 17, 27, 20],
  [6, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50]
]
export function defaults(style: Settings['style'] = styles[0]): Settings {
  const [tempo, ...v] = values[styles.indexOf(style)]
  return settings.parse({
    style,
    mode: 'Semi Automatic',
    purpose: 'Auto',
    audience: '',
    tempo: tempos[tempo],
    hold: 6,
    opening: 10,
    levels: Object.fromEntries(knobs.map((k, i) => [k, v[i]])),
    enabled: Object.fromEntries(gates.map((k) => [k, k !== 'replace'])),
    tune: {},
    profile: '',
    notes: '',
    look: '',
    closing: ''
  })
}
export function setStyle(c: Settings, style: Settings['style']) {
  const { tempo, levels } = defaults(style)
  return { ...c, tempo, levels, style }
}
export const strength = (n: number, overall: number) => Math.min(100, Math.round((n * overall) / 50))
