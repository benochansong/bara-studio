import { lookup } from 'node:dns/promises'
import { request as https } from 'node:https'
import { request as http } from 'node:http'
import { Readable } from 'node:stream'
import { official, type Endpoint } from '../../../shared/ai/cloud'
export function target(e: Endpoint) {
  const base = official[e.id] ?? e.base
  if (
    !/^(https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d{2,5})?|http:\/\/127\.0\.0\.1:\d{4,5})(?:\/[a-zA-Z0-9_-]+)*$/i.test(
      base
    )
  )
    throw Error('config')
  const u = new URL(base)
  if (u.protocol === 'http:' && Number(u.port) < 1024) throw Error('config')
  return base
}
export function allowed(address: string) {
  const [a, b] = address.split('.').map(Number)
  return (
    a > 0 &&
    a < 224 &&
    ![10, 127].includes(a) &&
    !(
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b < 32) ||
      (a === 192 && (b === 168 || b === 0)) ||
      (a === 100 && b >= 64 && b < 128) ||
      (a === 198 && [18, 19].includes(b))
    )
  )
}
export function headers(e: Endpoint, key: string) {
  const result: Record<string, string> = { 'Content-Type': 'application/json', 'Accept-Encoding': 'identity' }
  if (e.id === 'anthropic') {
    result['anthropic-version'] = '2023-06-01'
    result['x-api-key'] = key
  } else if (e.id === 'gemini') result['x-goog-api-key'] = key
  else if (official[e.id] || e.auth === 'bearer') result.Authorization = 'Bearer ' + key
  return result
}
export type Transport = (
  e: Endpoint,
  route: string,
  key: string,
  signal: AbortSignal,
  body?: string
) => Promise<Response>
export const send: Transport = async (e, route, key, signal, body) => {
  const u = new URL(target(e) + route),
    secure = u.protocol === 'https:'
  const ip = secure ? (await lookup(u.hostname, { family: 4 })).address : '127.0.0.1'
  if (secure && !allowed(ip)) throw Error('privacy')
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    const req = (secure ? https : http)(
      u,
      {
        headers: headers(e, key),
        method: body ? 'POST' : 'GET',
        signal,
        agent: false,
        family: 4,
        lookup: (_name, _opts, cb) => cb(null, ip, 4)
      },
      (res) => {
        const status = res.statusCode ?? 500
        if (status >= 300 && status < 400) {
          res.destroy()
          reject(Error('privacy'))
          return
        }
        const stream = Readable.toWeb(res) as ReadableStream<Uint8Array>
        resolve(
          new Response(status === 204 ? null : stream, {
            status,
            headers: { 'retry-after': String(res.headers['retry-after'] ?? '') }
          })
        )
      }
    )
    req.on('error', () => reject(Error('network')))
    req.end(body)
  })
}
export function httpError(status: number, detail: string) {
  if (status === 429 && /quota|billing|credit/i.test(detail)) return 'quota'
  return (
    (
      {
        400: 'invalid',
        401: 'auth',
        402: 'quota',
        403: 'denied',
        404: 'missing',
        408: 'timeout',
        413: 'size',
        429: 'rate',
        500: 'service',
        502: 'service',
        503: 'service',
        504: 'timeout'
      } as Record<number, string>
    )[status] ?? 'failed'
  )
}
