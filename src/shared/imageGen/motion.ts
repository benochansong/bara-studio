import { preset } from '../camera/presets'
import type { Shot } from '../storyboard/model'
import type { Size } from '../geometry'
export const motions = [
  'Static',
  'Slow Zoom In',
  'Slow Zoom Out',
  'Pan Left',
  'Pan Right',
  'Tilt Up',
  'Tilt Down',
  'Ken Burns',
  'Focus Change'
] as const
export function imageCamera(
  motion: Shot['motion'],
  frames: number,
  frame: Size,
  fps: number,
  id: string,
  fit: 'fit' | 'fill' = 'fill',
  focus: number[] = [0.5, 0.5]
) {
  const index = [-1, 0, 1, 2, 3, 4, 5, 10, 18][motions.findIndex((v) => v === motion)] ?? -1
  const c = preset(frames < 3 ? -1 : index, frames, frame, fps, id, 'subtle')
  c.fit = fit
  if (focus.some((x) => x !== 0.5))
    c.focus = [{ x: Math.min(1, Math.max(0, focus[0])), y: Math.min(1, Math.max(0, focus[1])), frame: 0 }]
  return c
}
