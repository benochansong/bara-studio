import { create } from 'zustand'
import { useLibrary } from '../features/media'
import { program, source, type MonitorId } from './transport'
import type { PreviewEngine } from './engine'
import { clamp } from '../features/time'

export const activeTransport = () => (useLibrary.getState().source ? source : program)
export const engines = new Map<MonitorId, PreviewEngine>()
export const useStats = create(() => ({ shown: false }))
export const defaults = { zoom: 0, x: 0, y: 0 }
export const views = { source: create(() => defaults), program: create(() => defaults) }
export function scaleFor(view: number, w: number, h: number, width: number, height: number, dpr: number) {
  return view > 0 ? view / 100 / dpr : (view < 0 ? Math.max : Math.min)(w / width, h / height)
}
export function anchored(
  scale: number,
  dpr: number,
  delta: number,
  x: number,
  y: number,
  cx: number,
  cy: number
) {
  const zoom = clamp(Math.round(scale * dpr * 100 * (delta < 0 ? 1.2 : 1 / 1.2)), 10, 800)
  const ratio = zoom / 100 / dpr / scale
  return { zoom, x: cx + (x - cx) * ratio, y: cy + (y - cy) * ratio }
}
export const presets = {
  youtube: [90, 80, 0, 0],
  verticalVideo: [90, 80, 12, 17],
  squareVideo: [88, 76, 0, 0]
}
export const guides = [
  'actionSafe',
  'titleSafe',
  'cross',
  'thirds',
  'gridLines',
  'frameBorder',
  'tcOverlay',
  'checker'
] as const
export const useGuides = create(() => ({
  actionSafe: false,
  titleSafe: false,
  cross: false,
  thirds: false,
  gridLines: false,
  frameBorder: false,
  tcOverlay: false,
  checker: true,
  guideColor: '#ffffff',
  monitorBg: '#16171a',
  preset: 'youtube',
  action: 90,
  title: 80,
  right: 0,
  bottom: 0
}))
export function safeArea(percent: number, right: number, bottom: number) {
  const margin = (100 - percent) / 2 + '%'
  return {
    left: margin,
    top: margin,
    right: (100 - percent) / 2 + right + '%',
    bottom: (100 - percent) / 2 + bottom + '%'
  }
}
export const canSave = (s: ReturnType<typeof source.get>) =>
  s.picture && !s.error && !['loading', 'seeking', 'buffering'].includes(s.phase)
