import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { useLabel } from '../components/engine/state'
import { beginGesture } from '../stores/editor'
import { withKey } from '../../../shared/color/curves'
import { paths } from '../../../shared/color/model'
import { clamp } from '../../../shared/color/space'
import { edit, now, get } from './state'
import css from './desk.module.css'
export type Label = ReturnType<typeof useLabel>
export function Pick<T extends string>({
  name,
  value,
  values,
  on,
  labels
}: {
  name: string
  value: string
  values: readonly T[]
  on: (k: T) => void
  labels?: string[]
}) {
  return (
    <select aria-label={name} title={name} value={value} onChange={(e) => on(e.target.value as T)}>
      {values.map((k, i) => (
        <option key={k} value={k}>
          {labels?.[i] ?? k}
        </option>
      ))}
    </select>
  )
}
export const dict: Record<string, string> = {
  basic: '기본',
  wb: '화이트 밸런스',
  wheels: '컬러 휠',
  curves: '커브',
  hsl: 'HSL',
  selective: '선택 색상',
  creative: '효과',
  detail: '디테일',
  lut: 'LUT',
  mask: '마스크',
  expansion: '확장',
  size: '크기',
  tolerance: '허용 범위',
  tx: '가로 접선',
  ty: '세로 접선',
  x: '가로 위치',
  y: '세로 위치',
  w: '폭',
  h: '높이',
  stack: '보정 순서',
  auto: '자동 보정 · 일치',
  exposure: '노출',
  brightness: '밝기',
  contrast: '대비',
  highlights: '하이라이트',
  shadows: '그림자',
  whites: '흰색',
  blacks: '검정',
  saturation: '채도',
  vibrance: '생동감',
  gamma: '감마',
  pivot: '대비 중심',
  softClip: '클리핑 완화',
  temperature: '색온도',
  tint: '색조',
  red: '빨강',
  green: '초록',
  blue: '파랑',
  lift: '리프트',
  gain: '게인',
  offset: '오프셋',
  midtones: '중간톤',
  global: '전체',
  luma: '휘도',
  strength: '강도',
  hue: '색상',
  master: '전체',
  hueHue: '색상→색상',
  hueSat: '색상→채도',
  hueLum: '색상→명도',
  satLum: '채도→명도',
  satSat: '채도→채도',
  lumSat: '명도→채도',
  orange: '주황',
  yellow: '노랑',
  cyan: '청록',
  purple: '보라',
  magenta: '자홍',
  custom: '사용자',
  center: '중심',
  width: '폭',
  satMin: '최소 채도',
  satMax: '최대 채도',
  lumMin: '최소 명도',
  lumMax: '최대 명도',
  softness: '부드러움',
  feather: '경계 흐림',
  denoise: '노이즈 감소',
  blur: '흐림',
  luminance: '명도',
  black: '검정',
  reds: '빨강',
  greens: '초록',
  blues: '파랑',
  cyans: '청록',
  yellows: '노랑',
  magentas: '자홍',
  neutrals: '중립',
  intensity: '강도',
  amount: '양',
  radius: '반경',
  threshold: '임계값',
  blend: '혼합',
  seed: '시드',
  protection: '경계 보호',
  motion: '동작 임계값',
  frames: '프레임',
  vignette: '비네트',
  grain: '필름 그레인',
  fade: '페이드',
  bloom: '블룸',
  glow: '광채',
  halation: '빛 번짐',
  aberration: '색수차',
  vintage: '빈티지',
  sepia: '세피아',
  mono: '흑백',
  duotone: '듀오톤',
  split: '분할 색조',
  softContrast: '부드러운 대비',
  bleach: '표백 우회',
  posterize: '포스터화',
  sharpen: '선명하게',
  unsharp: '언샤프 마스크',
  clarity: '명료도',
  texture: '질감',
  soften: '부드럽게',
  edges: '경계 강조',
  lumaNoise: '휘도 노이즈',
  chromaNoise: '색 노이즈',
  spatial: '공간 노이즈',
  bilateral: '경계 보존',
  temporal: '시간 노이즈',
  opacity: '불투명도',
  limit: '보정 한도',
  protectHigh: '밝은 부분 보호',
  protectLow: '어두운 부분 보호'
}
export const title = (k: string, l: Label) =>
  l(k[0].toUpperCase() + k.slice(1).replace(/[A-Z]/g, (v) => ' ' + v), dict[k] ?? k)
export function Val({
  value,
  min,
  max,
  on,
  step = 0.01,
  name
}: {
  value: number
  min: number
  max: number
  step?: number
  on: (v: number) => void
  name: string
}) {
  const [s, write] = useState<string>()
  return (
    <input
      aria-label={name}
      type="number"
      min={min}
      max={max}
      step={step}
      value={s ?? +value.toFixed(3)}
      onChange={(e) => write(e.target.value)}
      onBlur={() => {
        if (s && isFinite(+s)) on(clamp(step === 1 ? Math.round(+s) : +s, min, max))
        write(undefined)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') write(undefined)
      }}
    />
  )
}
export function Slider({
  path,
  value,
  min = -100,
  max = 100,
  reset = 0,
  on,
  step = max <= 5 ? 0.01 : 0.1,
  animated = true,
  name,
  live = true
}: {
  path: string
  value: number
  min?: number
  max?: number
  reset?: number
  step?: number
  animated?: boolean
  name?: string
  live?: boolean
  on: (v: number) => void
}) {
  const l = useLabel(),
    keyable = animated && paths.includes(path),
    label = name ?? title(path.split('.').at(-1)!, l)
  const { n, raw } = now(),
    channel = raw.animationChannels.find((a) => a.path === path),
    key = channel?.keys.find((k) => k.frame === n)
  const keyAt = (v: number, remove = false) =>
    edit(
      withKey(
        now().raw,
        path,
        n,
        v,
        get().mode,
        get().mode === 'cubic-bezier' ? { x1: 0.32, y1: 0.03, x2: 0.68, y2: 0.97 } : undefined,
        remove
      ),
      path
    )
  const change = (v: number) => (keyable && channel ? keyAt(v) : on(v))
  return (
    <div className={css.slider}>
      {animated && /^(basic|wb)\./.test(path) ? (
        <button
          className={css.field}
          aria-pressed={!raw.muted.includes(path)}
          onClick={() =>
            edit({
              muted: raw.muted.includes(path) ? raw.muted.filter((x) => x !== path) : [...raw.muted, path]
            })
          }
        >
          {label}
        </button>
      ) : (
        <span>{label}</span>
      )}
      <input
        aria-label={label}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onPointerDown={(e) => {
          if (live) beginGesture(e.currentTarget, e.pointerId)
        }}
        onDoubleClick={() => change(reset)}
        onChange={(e) => change(+e.target.value)}
      />
      <Val name={label} min={min} max={max} step={step} value={value} on={change} />
      {keyable && (
        <button
          title={l(...ui55.color.uiKeyframe) + ' · ' + label}
          aria-pressed={!!key}
          onClick={() => keyAt(value, !!key)}
        >
          {key ? '◆' : channel ? '◈' : '◇'}
        </button>
      )}
    </div>
  )
}
export function numeric<T extends object>(
  group: string,
  a: T,
  b: T,
  on: (v: T, k: string) => void,
  limits: Record<string, number[]> = {},
  only?: string[]
) {
  return Object.keys(a).map((k) => {
    const value = Reflect.get(a, k)
    if (typeof value !== 'number' || (only && !only.includes(k))) return null
    const path = group + '.' + k,
      [min, max, step] = limits[k] ?? [0, 1]
    return (
      <Slider
        key={path}
        {...{ path, min, max, step, value }}
        reset={Number(Reflect.get(b, k))}
        on={(v) => on({ ...a, [k]: v }, path)}
      />
    )
  })
}
