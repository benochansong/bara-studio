import { lookup } from 'node:dns/promises'
import { request } from 'node:https'
import { allowed, httpError } from '../ai/cloud/network'
import { hasSecret } from '../ai/security'
import { listed } from '../../shared/research/directory'
export function webUrl(raw: string) {
  let u: URL
  try {
    u = new URL(raw)
  } catch {
    throw Error('invalid')
  }
  u.hash = ''
  if (
    raw.length > 4096 ||
    u.protocol !== 'https:' ||
    u.port ||
    u.username ||
    u.password ||
    !/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(u.hostname) ||
    /\.(local|internal|lan|localhost|test|invalid|onion|home|arpa)$/i.test(u.hostname) ||
    hasSecret(raw) ||
    [...u.searchParams.keys()].some((k) =>
      /token|secret|password|signature|api[-_]?key|credential|auth/i.test(k)
    )
  )
    throw Error('privacy')
  return u
}
export function publicIP(ip: string) {
  return (
    /^\d+\.\d+\.\d+\.\d+$/.test(ip) && allowed(ip) && !/^(198\.51\.100|203\.0\.113|192\.88\.99)\./.test(ip)
  )
}
export type Payload = { url: string; type: string; data: Buffer }
export type Get = (url: string, signal: AbortSignal, token?: string, official?: boolean) => Promise<Payload>
export const collect: Get = async (raw, signal, token, official = false) => {
  let u = webUrl(raw)
  for (let n = 0; n <= 4; n++) {
    signal.throwIfAborted()
    if ((official && !listed(u.href)) || (token && (u.hostname !== 'api.search.brave.com' || n > 0)))
      throw Error('privacy')
    const { address } = await lookup(u.hostname, { family: 4 })
    if (!publicIP(address)) throw Error('privacy')
    signal.throwIfAborted()
    const res = await new Promise<import('node:http').IncomingMessage>((resolve, reject) => {
      const req = request(
        u,
        {
          signal,
          agent: false,
          family: 4,
          lookup: (_h, _o, cb) => cb(null, address, 4),
          headers: {
            'User-Agent': 'BARAStudioResearch/1.0 (https://github.com/benochansong/bara-studio)',
            'Accept-Encoding': 'identity',
            Accept: '*/*',
            ...(token ? { 'X-Subscription-Token': token } : {})
          }
        },
        resolve
      )
      req.on('error', () => reject(Error(signal.aborted ? 'cancelled' : 'network')))
      req.end()
    })
    const code = res.statusCode ?? 500
    if (code >= 300 && code < 400 && res.headers.location) {
      res.destroy()
      const next = webUrl(new URL(res.headers.location, u).href)
      if (next.hostname.replace(/^www\./, '') !== u.hostname.replace(/^www\./, '')) throw Error('privacy')
      u = next
      continue
    }
    if (code !== 200) {
      res.destroy()
      throw Error(httpError(code, ''))
    }
    if (res.headers['content-encoding'] && res.headers['content-encoding'] !== 'identity') {
      res.destroy()
      throw Error('unsupported')
    }
    const max = 16000000
    if (Number(res.headers['content-length']) > max) {
      res.destroy()
      throw Error('size')
    }
    const parts: Buffer[] = []
    let total = 0
    for await (const buf of res) {
      total += buf.length
      if (total > max) {
        res.destroy()
        throw Error('size')
      }
      parts.push(buf)
    }
    if (!total) throw Error('invalid')
    return { url: u.href, type: res.headers['content-type'] ?? '', data: Buffer.concat(parts) }
  }
  throw Error('privacy')
}
