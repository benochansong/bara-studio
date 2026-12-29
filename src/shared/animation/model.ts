import { z } from 'zod'
export const fields = [
  'x',
  'y',
  'scaleX',
  'scaleY',
  'rotation',
  'anchorX',
  'anchorY',
  'opacity',
  'left',
  'right',
  'top',
  'bottom',
  'flipX',
  'flipY'
] as const
export type Field = (typeof fields)[number]
export const modes = ['linear', 'hold', 'ease-in', 'ease-out', 'ease-in-out', 'cubic-bezier'] as const
export type Mode = (typeof modes)[number]
const unit = z.number().min(0).max(1),
  amplitude = z.number().min(-5).max(6)
export const curve = z.strictObject({ x1: unit, y1: amplitude, x2: unit, y2: amplitude })
export type Curve = z.infer<typeof curve>
const id = z.string().min(1).max(128)
const coordinate = z.number().min(-1e6).max(1e6)
export const mark = z.strictObject({
  id,
  frame: z.int().min(-1e9).max(1e9),
  value: coordinate,
  mode: z.enum(modes),
  easing: curve.optional(),
  incoming: coordinate.optional(),
  outgoing: coordinate.optional(),
  metadata: z.record(id, z.union([z.string().max(512), z.number(), z.boolean()])).optional()
})
export type Mark = z.infer<typeof mark>
export const flip = (f: Field) => f === 'flipX' || f === 'flipY'
export const position = (f: Field) => f === 'x' || f === 'y'
export const scaled = (f: Field) => f === 'scaleX' || f === 'scaleY'
export const crop = (f: Field) => ['left', 'right', 'top', 'bottom'].includes(f)
export function limit(f: Field, v: number) {
  if (!Number.isFinite(v)) throw Error('invalidTransform')
  if (flip(f)) return v >= 0.5 ? 1 : 0
  const [a, b] = scaled(f) ? [0.1, 2000] : crop(f) ? [0, 100] : f === 'opacity' ? [0, 1] : [-1e6, 1e6]
  return Math.min(b, Math.max(a, v))
}
export const channel = z
  .strictObject({
    id,
    field: z.enum(fields),
    enabled: z.boolean(),
    keys: z.array(mark).max(100000),
    // Neighbouring knots outside a non-destructive trim, in the new local time base.
    context: z.array(mark).max(100000).optional()
  })
  .refine((c) =>
    [c.keys, c.context ?? []].every((list) =>
      list.every(
        (k, i) =>
          (!i || list[i - 1].frame < k.frame) &&
          k.value === limit(c.field, k.value) &&
          (!flip(c.field) || k.mode === 'hold') &&
          (k.mode !== 'cubic-bezier' || !!k.easing) &&
          (position(c.field) || (k.incoming === undefined && k.outgoing === undefined))
      )
    )
  )
export type Channel = z.infer<typeof channel>
export const animation = z
  .strictObject({
    version: z.literal(1),
    channels: z.array(channel).max(fields.length),
    spatial: z.boolean().optional()
  })
  .refine((a) => {
    const seen = new Set<string>()
    const unique = (s: string) => !seen.has(s) && seen.add(s)
    return (
      new Set(a.channels.map((c) => c.field)).size === a.channels.length &&
      a.channels.every((c) => unique(c.id) && [...c.keys, ...(c.context ?? [])].every((k) => unique(k.id)))
    )
  })
export type Animation = z.infer<typeof animation>
export const empty = (): Animation => ({ version: 1, channels: [] })
export const uid = () => crypto.randomUUID()
export const order = (a: Mark, b: Mark) => a.frame - b.frame
export const get = (a: Animation | undefined, f: Field) => a?.channels.find((c) => c.field === f)
export const hasMotion = (a?: Animation) =>
  a?.channels.some((c) => c.enabled && (c.keys.length || c.context?.length)) ?? false
export function validRange(a: Animation, n: number) {
  return a.channels.every(
    (c) =>
      c.keys.every((k) => k.frame >= 0 && k.frame < n) &&
      (!c.context || c.context.every((k) => k.frame < 0 || k.frame >= n))
  )
}
export const groups = {
  position: ['x', 'y'],
  scale: ['scaleX', 'scaleY'],
  rotation: ['rotation'],
  anchor: ['anchorX', 'anchorY'],
  opacity: ['opacity'],
  crop: ['left', 'top', 'right', 'bottom'],
  flip: ['flipX', 'flipY']
} satisfies Record<string, Field[]>
