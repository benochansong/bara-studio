import { createCamera, intensities, origin, type Camera, type Pose } from './model'
import type { Mode } from '../animation/model'
import type { Size } from '../geometry'
import { names as sharedNames } from '../animation/presets'
export const names = [
  ...sharedNames.slice(22, 28),
  ['Diagonal Up Left', '대각선 왼쪽 위'],
  ['Diagonal Up Right', '대각선 오른쪽 위'],
  ['Diagonal Down Left', '대각선 왼쪽 아래'],
  ['Diagonal Down Right', '대각선 오른쪽 아래'],
  ['Cinematic Push In', '시네마틱 전진'],
  ['Cinematic Pull Out', '시네마틱 후진'],
  ['Slow Camera Drift', '느린 부유'],
  ['Dramatic Zoom', '극적 확대'],
  ['Smooth Reveal', '부드러운 공개'],
  ['Gentle Camera Roll', '완만한 회전'],
  ['Documentary Pan', '다큐멘터리 이동'],
  ['Emotional Push', '감성적 전진'],
  ['Focus Entrance', '초점 등장'],
  ['Wide Establishing Move', '넓은 전경'],
  ['Fast Push In', '빠른 전진'],
  ['Fast Pull Out', '빠른 후진'],
  ['Dynamic Pan Left', '역동적 좌측 이동'],
  ['Dynamic Pan Right', '역동적 우측 이동'],
  ['Impact Zoom', '충격 확대'],
  ['Controlled Camera Shake', '제어된 흔들림'],
  ['Handheld Camera', '핸드헬드'],
  ['Quick Focus Shift', '빠른 초점 전환'],
  ['Zoom and Rotate', '확대와 회전'],
  ['Rise and Reveal', '상승하며 공개'],
  ['Depth Push', '깊이 전진'],
  ['Depth Pull', '깊이 후진'],
  ['Parallax Left', '시차 이동 왼쪽'],
  ['Parallax Right', '시차 이동 오른쪽'],
  ['Floating Camera', '부유 카메라'],
  ['Layer Reveal', '레이어 공개'],
  ['Foreground Pass', '전경 통과'],
  ['Perspective Drift', '원근 부유'],
  ['Cinematic Depth', '시네마틱 깊이'],
  ['Slow Arc Camera', '느린 원호']
] as const
// Normalized start and end paths, relative zoom, roll, dolly. Depth movements require separate planes.
const routes = [
  [0, 0, 0, 0, 0, 1],
  [0, 0, 0, 0, 1, 0],
  [1, 0, -1, 0, 1.3, 1.3],
  [-1, 0, 1, 0, 1.3, 1.3],
  [0, 1, 0, -1, 1.3, 1.3],
  [0, -1, 0, 1, 1.3, 1.3],
  [1, 1, -1, -1, 1.4, 1.6],
  [-1, 1, 1, -1, 1.4, 1.6],
  [1, -1, -1, 1, 1.6, 1.4],
  [-1, -1, 1, 1, 1.6, 1.4],
  [0, 0.2, 0, -0.5, 0.4, 1.85],
  [0, -0.5, 0, 0.2, 1.85, 0.4],
  [-0.6, 0.4, 0.6, -0.25, 1.2, 1.55, 1],
  [0, 0, 0, 0, 0, 3.3],
  [-0.7, 0.3, 0, 0, 2.3, 0, -1],
  [0, 0, 0, 0, 1.6, 1.6, 3],
  [-1, 0, 1, -0.25, 1.3, 1.65],
  [0.2, 0, -0.3, -0.4, 0.5, 1.4],
  [0, 0, 0, 0, 2.3, 1.3],
  [0.4, -0.3, 0, 0, 1.25, 0],
  [0, 0, 0, 0, 0.2, 2.8],
  [0, 0, 0, 0, 2.8, 0.2],
  [1.7, 0, -1.7, 0, 2.2, 2.5, 1.4],
  [-1.7, 0, 1.7, 0, 2.2, 2.5, -1.4],
  [0, 0, 0, 0, 0, 1.6],
  [0, 0, 0, 0, 1.1, 1.1],
  [0, 0.2, 0.2, 0, 0.85, 1],
  [0, 0, 0, 0, 2.7, 2.7],
  [0, 0, 0, 0, 1, 3, 7],
  [0, 1.3, 0, -0.5, 1.8, 1.1],
  [0, 0, 0.3, 0, 0.5, 0.65, 0, 0, 0.16],
  [0.3, 0, 0, 0, 0.65, 0.5, 0, 0.16, 0],
  [1, 0, -1, 0, 1.1, 1.1],
  [-1, 0, 1, 0, 1.1, 1.1],
  [-0.45, 0.5, 0.45, -0.4, 1, 1.3, -1, 0, 0.045],
  [0.8, 0.4, 0, 0, 1.1, 0.5, 0, 0.13, 0],
  [-1.6, 0, 1.6, 0, 1.4, 1.4, 0, 0, 0.08],
  [0.65, -0.5, -0.65, 0.5, 1.1, 1.2, 1, 0.02, 0.09],
  [-0.75, 0, 0.75, -0.3, 1, 1.6, -1.25, 0, 0.15],
  [-1, 0, 1, 0, 1.5, 1.5, 2, 0.02, 0.02]
]
export const recommended = (index: number) => (index < 10 ? 5 : index < 20 ? 7 : index < 30 ? 3 : 6)
export const cameraTypes = [
  'static',
  'kenBurns',
  'panLeft',
  'panRight',
  'panUp',
  'panDown',
  'push',
  'pull',
  'dollyLeft',
  'dollyRight',
  'tiltUp',
  'tiltDown',
  'diagonal',
  'drift',
  'roll',
  'arc',
  'focus'
] as const
export const typeRoutes = [-1, 0, 2, 3, 4, 5, 10, 11, 32, 33, 4, 5, 7, 12, 15, 39, 18]
export function preset(
  index: number,
  duration: number,
  frame: Size,
  fps: number,
  id: string,
  intensity: Camera['intensity'] = 'normal',
  variation = 1
): Camera {
  const c = createCamera(id, duration)
  c.preset = index
  c.intensity = intensity
  if (index < 0) return c
  if (!routes[index]) throw Error('cameraInvalid')
  const [x0, y0, x1, y1, s0, s1, angle = 0, z0 = 0, z1 = 0] = routes[index]
  const strength = [0.03, 0.055, 0.095, 0.16, 0.27][intensities.indexOf(intensity)]
  const amount = strength * Math.min(1, Math.max(0, (duration - 1) / (fps * 2))) * variation
  const mode: Mode =
    index < 6 ? 'linear' : index === 20 ? 'ease-in' : index === 21 ? 'ease-out' : 'ease-in-out'
  const point = (at: number, x: number, y: number, s: number, r: number, z: number): Pose => ({
    ...origin(Math.round(at * (duration - 1))),
    mode,
    x: x * amount * frame.width * 0.4 || 0,
    y: y * amount * frame.height * 0.4 || 0,
    zoom: 1 + amount * s,
    rotation: r * amount * 10 || 0,
    z: z * amount * 10
  })
  const points = [point(0, x0, y0, s0, -angle / 2, z0), point(1, x1, y1, s1, angle / 2, z1)]
  if (index === 24) points.push(point(0.26, 0, 0, 3.4, 0, 0), point(0.54, 0, 0, 1.15, 0, 0))
  if (index === 34 || index === 12)
    points.push(point(0.38, -0.1, -0.55, 1.25, 0.1, 0.02), point(0.72, 0.35, 0.22, 1.4, -0.3, 0.01))
  if (index === 39) points.push(point(0.5, 0, -0.9, 1.7, 0, 0.1))
  if (index === 14 || index === 20 || index === 21) points.push(point(0.7, x1, y1, s1, angle / 2, z1))
  if (index === 18 || index === 27)
    c.focus = [
      { frame: 0, x: index === 27 ? 0.43 : 0.52, y: 0.49 },
      { frame: Math.round((duration - 1) * (index === 27 ? 0.35 : 1)), x: 0.56, y: 0.52 }
    ].filter((p, i) => !i || p.frame > 0)
  if (index === 25 || index === 26)
    Object.assign(c.shake, {
      enabled: true,
      amplitude: (index === 25 ? 230 : 110) * amount,
      rotation: (index === 25 ? 10 : 5) * amount,
      frequency: index === 25 ? 6 : 2
    })
  const unique = new Map(points.map((p) => [p.frame, p]))
  c.poses = [...unique.values()].sort((a, b) => a.frame - b.frame)
  return c
}
export function resizeMotion(c: Camera, duration: number) {
  const ratio = (duration - 1) / Math.max(1, c.duration - 1)
  const scale = <T extends { frame: number }>(items: T[]) =>
    items.map((p) => ({ ...p, frame: Math.round(p.frame * ratio) }))
  const poses = scale(c.poses),
    focus = scale(c.focus)
  if ([poses, focus].some((s) => s.some((p, i) => i > 0 && s[i - 1].frame === p.frame)))
    throw Error('cameraInvalid')
  return { ...c, duration, poses, focus, offset: 0, step: 1 }
}
