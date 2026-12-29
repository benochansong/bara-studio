import { z } from 'zod'
import { type Settings } from '../../shared/ai/config'
import { charge } from '../../shared/ai/cloud'
import type { Cloud } from '../ai/cloud/provider'
import type { Job } from '../../shared/imageGen/model'
import { validate } from '../../shared/imageGen/workflow'
import { send } from '../ai/cloud/network'
import { bytes } from './comfy'
export const remoteId = (j: Job) => (j.settings.provider === 'OpenAI' ? 'openai' : 'gemini')
export function endpoint(j: Job, s: Settings) {
  validate(j, s.privacy === 'localOnly' || s.mode === 'localOnly')
  const id = remoteId(j),
    e = s.cloud.find((x) => x.id === id && x.enabled)
  if (
    !e ||
    !s.paid ||
    s.off.includes(id) ||
    s.disabled.some((m) => m.provider === id && m.model === j.settings.model)
  )
    throw Error('privacy')
  return e
}
export function amount(list: Job[]) {
  if (
    !list.length ||
    list.some(
      (j) =>
        j.project !== list[0].project ||
        j.settings.provider !== list[0].settings.provider ||
        j.settings.model !== list[0].settings.model ||
        j.settings.unit !== list[0].settings.unit
    )
  )
    throw Error('invalid')
  const first = list[0],
    n = list.reduce((n, j) => n + j.settings.unit, 0)
  if (n > first.settings.budget || !n) throw Error('budget')
  return charge.parse({
    id: crypto.randomUUID(),
    project: first.project,
    task: 'IMAGE_GENERATION',
    at: Date.now(),
    model: { provider: remoteId(first), model: first.settings.model },
    tokens: 0,
    amount: n,
    reserved: n,
    state: 'reserved'
  })
}
export function request(j: Job) {
  const p = j.settings,
    text = j.prompt + (j.negative ? ' Avoid ' + j.negative + '.' : '')
  return p.provider === 'OpenAI'
    ? {
        route: '/images/generations',
        body: {
          model: p.model,
          prompt: text,
          size: p.width + 'x' + p.height,
          quality: p.quality,
          output_format: p.format,
          n: 1
        }
      }
    : {
        route: '/models/' + p.model + ':generateContent',
        body: {
          contents: [{ parts: [{ text }] }],
          generationConfig: {
            responseModalities: ['IMAGE'],
            imageConfig: { aspectRatio: p.width === p.height ? '1:1' : p.width > p.height ? '16:9' : '9:16' }
          }
        }
      }
}
export function response(raw: unknown) {
  const result = z
    .object({
      data: z.array(z.object({ b64_json: z.string() })).optional(),
      candidates: z
        .array(
          z.object({
            content: z.object({
              parts: z.array(
                z.object({
                  inlineData: z
                    .object({ data: z.string(), mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']) })
                    .optional()
                })
              )
            })
          })
        )
        .optional()
    })
    .parse(raw)
  const b64 =
    result.data?.[0]?.b64_json ??
    result.candidates?.[0]?.content.parts.find((p) => p.inlineData)?.inlineData?.data
  if (!b64 || b64.length > 54000000) throw Error('response')
  return Buffer.from(b64, 'base64')
}
export async function generate(j: Job, s: Settings, c: Cloud, signal: AbortSignal) {
  const e = endpoint(j, s),
    key = c.vault.read(e).key,
    r = request(j)
  const out = await send(
    e,
    r.route,
    key,
    AbortSignal.any([signal, AbortSignal.timeout(300000)]),
    JSON.stringify(r.body)
  ).catch(() => {
    throw Error('unknown')
  })
  return response(JSON.parse((await bytes(out, 55000000)).toString()))
}
