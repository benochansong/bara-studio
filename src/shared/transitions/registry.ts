import type { Recipe, Params } from './model'
import { smooth } from '../animation/curves'
export const labels = [
  ['Cross Dissolve', '교차 디졸브'],
  ['Fade to Black', '검정으로 페이드'],
  ['Fade to White', '흰색으로 페이드'],
  ['Dip to Color', '색상 경유'],
  ['Film Dissolve', '필름 디졸브'],
  ['Additive Dissolve', '가산 디졸브'],
  ['Luma Fade', '휘도 페이드'],
  ['Soft Dissolve', '부드러운 디졸브'],
  ['Fade In', '페이드 인'],
  ['Fade Out', '페이드 아웃'],
  ['Slide Left', '왼쪽 슬라이드'],
  ['Slide Right', '오른쪽 슬라이드'],
  ['Slide Up', '위로 슬라이드'],
  ['Slide Down', '아래로 슬라이드'],
  ['Push Left', '왼쪽 밀기'],
  ['Push Right', '오른쪽 밀기'],
  ['Push Up', '위로 밀기'],
  ['Push Down', '아래로 밀기'],
  ['Diagonal Slide', '대각선 슬라이드'],
  ['Smooth Push', '부드럽게 밀기'],
  ['Linear Wipe', '선형 와이프'],
  ['Vertical Wipe', '수직 와이프'],
  ['Horizontal Wipe', '수평 와이프'],
  ['Diagonal Wipe', '대각선 와이프'],
  ['Radial Wipe', '방사형 와이프'],
  ['Clock Wipe', '시계 와이프'],
  ['Circle Reveal', '원형 공개'],
  ['Rectangle Reveal', '직사각 공개'],
  ['Diamond Reveal', '마름모 공개'],
  ['Split Reveal', '분할 공개'],
  ['Zoom In', '확대'],
  ['Zoom Out', '축소'],
  ['Cross Zoom', '교차 줌'],
  ['Camera Push', '카메라 전진'],
  ['Camera Pull', '카메라 후진'],
  ['Zoom Through', '통과 줌'],
  ['Impact Zoom', '임팩트 줌'],
  ['Zoom Blur', '줌 블러'],
  ['Gaussian Blur', '가우시안 블러'],
  ['Directional Blur', '방향 블러'],
  ['Radial Blur', '방사형 블러'],
  ['Motion Blur', '모션 블러'],
  ['Focus Blur', '초점 블러'],
  ['Light Leak', '빛샘'],
  ['Light Sweep', '빛 훑기'],
  ['Flash', '플래시'],
  ['Film Burn', '필름 연소'],
  ['Soft Glow', '은은한 빛'],
  ['Whip Pan', '휩 팬'],
  ['Camera Swing', '카메라 스윙'],
  ['Cinematic Reveal', '시네마틱 공개'],
  ['Lens Distortion', '렌즈 왜곡'],
  ['Smooth Camera Roll', '부드러운 카메라 롤'],
  ['Digital Glitch', '디지털 글리치'],
  ['RGB Split', 'RGB 분리'],
  ['Pixel Dissolve', '픽셀 디졸브'],
  ['Data Distortion', '데이터 왜곡'],
  ['Cube Rotate', '큐브 회전'],
  ['3D Flip', '입체 뒤집기'],
  ['Perspective Turn', '원근 회전']
]
export const categories = [
  'basic',
  'dissolve',
  'slide',
  'wipe',
  'zoom',
  'blur',
  'light',
  'cinematic',
  'digital',
  '3d',
  'shape'
] as const
export function category(i: number): (typeof categories)[number] {
  return i <= 10
    ? [1, 5, 6, 7, 8].includes(i)
      ? 'dissolve'
      : 'basic'
    : i <= 20
      ? 'slide'
      : i <= 26
        ? 'wipe'
        : i <= 30
          ? 'shape'
          : i <= 38
            ? 'zoom'
            : i <= 43
              ? 'blur'
              : i <= 48
                ? 'light'
                : i <= 53
                  ? 'cinematic'
                  : i <= 57
                    ? 'digital'
                    : '3d'
}
export function controls(i: number): (keyof Params)[] {
  if (i <= 10) return i === 4 ? ['color'] : i === 7 ? ['feather', 'invert'] : []
  if (i <= 20) return ['angle', 'distance', 'feather', 'blur', 'overscan', 'samples']
  if (i <= 30) {
    const common: (keyof Params)[] = ['feather', 'border', 'color', 'invert', 'size']
    return i <= 24
      ? ['angle', 'rotation', ...common]
      : i === 25 || i === 27
        ? ['x', 'y', ...common]
        : ['angle', 'rotation', 'x', 'y', ...common]
  }
  if (i <= 38) return ['zoom', 'startScale', 'endScale', 'x', 'y', 'focus', 'rotation', 'blur', 'samples']
  if (i === 41) return ['radius', 'blur', 'samples', 'quality', 'x', 'y']
  if (i <= 43) return ['radius', 'angle', 'blur', 'samples', 'quality', 'x', 'y']
  if (i === 46 || i === 48)
    return i === 46 ? ['exposure', 'glow', 'noise'] : ['color', 'exposure', 'glow', 'noise']
  if (i <= 48) return ['color', 'exposure', 'glow', 'angle', 'spread', 'noise']
  if (i === 52) return ['distortion']
  if (i <= 53) return ['angle', 'rotation', 'distortion', 'blur', 'samples']
  if (i === 55) return ['rgb']
  if (i === 56) return ['pixel']
  if (i <= 57) return ['noise', 'rgb', 'pixel', 'block', 'distortion', 'frequency']
  return ['axis', 'perspective', 'fov', 'depth', 'shadow', 'background']
}
export function defaults(i: number): Params {
  return {
    intensity: 1,
    reverse: false,
    speed: 1,
    angle: [180, 0, -90, 90, 180, 0, -90, 90, -135, 0, 24, 90, 0, 45][i - 11] ?? 0,
    distance: 1,
    feather: i === 7 ? 0.18 : 0.018,
    blur: i >= 38 && i <= 43 ? 0.75 : i === 49 ? 0.36 : 0,
    overscan: 0,
    x: 0.5,
    y: 0.5,
    border: 0,
    color: i === 4 ? '#345588' : i >= 44 ? '#ffae56' : '#ffffff',
    background: '#10141e',
    invert: false,
    size: 1,
    rotation: i === 50 ? 19 : i === 53 ? 30 : 0,
    zoom: i === 37 ? 1.1 : 0.46,
    startScale: 1,
    endScale: 1,
    focus: true,
    radius: 36,
    samples: 8,
    quality: 'draft',
    exposure: 0.8,
    glow: 0.55,
    spread: 0.45,
    distortion: 0.44,
    noise: 0.26,
    rgb: 0.11,
    pixel: 22,
    block: 48,
    frequency: 8,
    axis: 'y',
    perspective: 0.72,
    fov: 54,
    depth: 0.45,
    shadow: 0.45
  }
}
export const registry = labels.map(([name, ko], k) => {
  const id = k + 1,
    group = category(id)
  return {
    id,
    name,
    ko,
    group,
    description:
      name +
      ' · ' +
      group +
      ' · ' +
      (id >= 58
        ? 'projected planes'
        : id >= 21 && id <= 30
          ? 'normalized mask'
          : id >= 39 && id <= 43
            ? 'sampled blur'
            : 'track composite'),
    seconds: 0.5,
    min: 1,
    max: 4294967295,
    media: ['video', 'image'],
    controls: controls(id),
    parameters: defaults(id),
    renderer:
      id <= 10
        ? 'mix'
        : id <= 20
          ? 'translate'
          : id <= 30
            ? 'mask'
            : id <= 43
              ? 'optical'
              : id <= 57
                ? 'procedural'
                : 'projective',
    preview: true,
    export: true,
    cost: id >= 38 ? 'high' : id >= 20 || id === 7 ? 'medium' : 'low'
  }
})
export const durationOptions = [0, 0.15, 0.3, 0.5, 0.75, 1, 1.5, 2]
export const frames = (seconds: number, fps: number) =>
  seconds <= 0 ? 0 : Math.max(1, Math.round(seconds * fps))
export function standard(presetId: number, fps: number): Recipe {
  return {
    presetId,
    durationFrames: frames(0.5, fps),
    alignment: 'center',
    easing: 'linear',
    parameters: defaults(presetId),
    seed: 1234,
    curve: { ...smooth },
    hold: false
  }
}
export function settings(t: Recipe): Recipe {
  const { presetId, durationFrames, alignment, easing, parameters, seed, curve, hold } = t
  return { presetId, durationFrames, alignment, easing, parameters, seed, curve, hold }
}
