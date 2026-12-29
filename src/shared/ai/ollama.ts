import { z } from 'zod'
import { body, id, options, ref } from './tasks'
export const localOptions = { topK: 40, repeatPenalty: 1.1, repeatLast: 64, stop: [] as string[], keep: 300 }
export const conversation = z.strictObject({
  id: z.uuid(),
  title: id,
  projectId: id,
  model: ref.optional(),
  system: body,
  options,
  messages: z
    .array(z.strictObject({ role: z.enum(['user', 'assistant']), content: body, created: z.int() }))
    .max(100)
})
export type Conversation = z.infer<typeof conversation>
export const localQuery = z.strictObject({
  op: z.literal('ollama'),
  action: z.enum([
    'check',
    'browse',
    'start',
    'load',
    'unload',
    'delete',
    'pull',
    'stop',
    'image',
    'related'
  ]),
  model: z.string().min(1).max(256).optional(),
  ko: z.boolean(),
  references: z.array(id).max(300).optional(),
  inputs: z.array(z.string().min(1).max(8000)).min(2).max(30).optional()
})
export type LocalQuery = z.infer<typeof localQuery>
export type LocalStatus = {
  installed: boolean
  busy?: boolean
  status?: string
  completed?: number
  total?: number
  model?: string
  related?: number[]
  thumbnail?: string
  description?: string
}
export const cosine = (a: number[], b: number[]) => {
  if (a.length !== b.length || !a.length) throw Error('invalid')
  const norm = (v: number[]) => Math.sqrt(v.reduce((n, x) => n + x * x, 0))
  return a.reduce((n, x, i) => n + x * b[i], 0) / (norm(a) * norm(b) || 1)
}
export function keywordScores(lines: string[]) {
  const terms = lines.map((line) => new Set(line.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []))
  return terms
    .slice(1)
    .map((row) => [...row].filter((x) => terms[0].has(x)).length / (Math.sqrt(row.size * terms[0].size) || 1))
}
