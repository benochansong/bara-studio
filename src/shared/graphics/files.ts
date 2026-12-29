import { z } from 'zod'
import { documentSchema, profile, type GraphicDocument, type BrandGraphicProfile, type Knot } from './model'
export const request = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('open'), format: z.enum(['brand', 'graphic', 'svg']) }),
  z.strictObject({ op: z.literal('brand'), brand: profile }),
  z.strictObject({ op: z.literal('graphic'), doc: documentSchema }),
  z.strictObject({
    op: z.literal('render'),
    format: z.enum(['png', 'svg', 'sequence', 'mov']),
    doc: documentSchema,
    n: z.int().min(0).max(100000000)
  })
])
export type Request = z.infer<typeof request>
export type SvgPart = { points: Knot[]; closed: boolean; color: string; outline: boolean }
export type Reply =
  | 'saved'
  | 'failed'
  | 'cancelled'
  | 'unsupported'
  | 'exists'
  | { doc: GraphicDocument }
  | { brand: BrandGraphicProfile }
  | { paths: SvgPart[] }
