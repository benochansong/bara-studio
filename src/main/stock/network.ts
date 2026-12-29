import { lookup } from 'node:dns/promises'
import { request } from 'node:https'
import { Readable } from 'node:stream'
import { allowed } from '../ai/cloud/network'
import { urlFor } from './adapters'
import type { Remote } from '../../shared/stock/model'
export type Transport = (url: URL, signal: AbortSignal, headers?: Record<string, string>) => Promise<Response>
export const get: Transport = async (url, signal, headers = {}) => {
  const ip = (await lookup(url.hostname, { family: 4 })).address
  if (url.protocol !== 'https:' || !allowed(ip)) throw Error('address')
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    const req = request(
      url,
      {
        agent: false,
        family: 4,
        signal,
        lookup: (_n, _o, cb) => cb(null, ip, 4),
        headers: { 'User-Agent': 'BARAStudio/0.10', 'Accept-Encoding': 'identity', ...headers }
      },
      (res) => {
        const out = new Headers()
        for (const k of [
          'content-type',
          'content-length',
          'content-range',
          'accept-ranges',
          'location',
          'etag',
          'retry-after',
          'x-ratelimit-remaining',
          'x-ratelimit-reset'
        ]) {
          const value = res.headers[k]
          if (typeof value === 'string') out.set(k, value)
        }
        const status = res.statusCode ?? 500
        if (status < 200 || status > 599) {
          res.destroy()
          reject(Error('network'))
          return
        }
        const empty = [204, 205, 304].includes(status)
        if (empty) res.resume()
        resolve(
          new Response(empty ? null : (Readable.toWeb(res) as ReadableStream<Uint8Array>), {
            headers: out,
            status
          })
        )
      }
    )
    req.on('error', () => reject(Error('network')))
    req.end()
  })
}
export async function content(
  p: Remote,
  address: string,
  signal: AbortSignal,
  range = '',
  etag = '',
  transport = get
) {
  let u = urlFor(p, address, 'media')
  if (range && !/^bytes=\d{1,14}-\d{0,14}$/.test(range)) throw Error('range')
  for (let i = 0; i < 4; i++) {
    const r = await transport(u, signal, {
      ...(range ? { Range: range } : {}),
      ...(etag ? { 'If-Range': etag } : {})
    })
    if (r.status >= 300 && r.status < 400) {
      await r.body?.cancel()
      const value = r.headers.get('location')
      if (!value) throw Error('address')
      u = urlFor(p, new URL(value, u).href, 'media')
      continue
    }
    if (
      !r.ok ||
      !r.body ||
      !/^(image\/(jpeg|jpg|png|webp)|video\/mp4|application\/octet-stream)(;|$)/i.test(
        r.headers.get('content-type') ?? ''
      )
    ) {
      await r.body?.cancel()
      throw Error([403, 404, 410].includes(r.status) ? 'expired' : 'response')
    }
    return r
  }
  throw Error('address')
}
export function retryAt(h: Headers, p: Remote, now = Date.now()) {
  const seconds = h.get('retry-after'),
    reset = Number(h.get('x-ratelimit-reset'))
  const wait = seconds
    ? Number(seconds) * 1000 || Date.parse(seconds) - now
    : reset
      ? p === 'Pexels'
        ? reset * 1000 - now
        : reset * 1000
      : 0
  return now + Math.max(1000, wait || 60000)
}
