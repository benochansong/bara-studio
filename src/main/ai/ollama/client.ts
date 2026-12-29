type Route = 'version' | 'show' | 'tags' | 'ps' | 'generate' | 'chat' | 'embed' | 'pull' | 'delete'
export async function* lines(res: Response, signal: AbortSignal, max = 16 * 1024 * 1024, blanks = false) {
  if (!res.body) throw Error('truncated')
  const reader = res.body.getReader(),
    decoder = new TextDecoder('utf-8', { fatal: true })
  let total = 0,
    tail = ''
  try {
    for (;;) {
      signal.throwIfAborted()
      const { done, value } = await reader.read()
      signal.throwIfAborted()
      total += value?.byteLength ?? 0
      if (total > max) throw Error('size')
      const all = (tail + decoder.decode(value, { stream: !done })).split('\n')
      tail = done ? '' : all.pop()!
      for (const line of all) if (blanks || line.trim()) yield line.trim()
      if (done) return
    }
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}
export function parse(line: string): unknown {
  let obj
  try {
    obj = JSON.parse(line)
  } catch {
    throw Error('invalid')
  }
  if (obj?.error) throw Error(/memory|vram|alloc/i.test(obj.error) ? 'memory' : 'failed')
  return obj
}
export class Client {
  constructor(readonly port: number) {
    if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('config')
  }
  async open(path: Route, signal: AbortSignal, body?: object) {
    try {
      const response = await fetch('http://127.0.0.1:' + this.port + '/api/' + path, {
        signal,
        method: path === 'delete' ? 'DELETE' : body ? 'POST' : 'GET',
        body: body ? JSON.stringify(body) : undefined,
        redirect: 'error',
        headers: { 'Content-Type': 'application/json' }
      })
      if (!response.ok) {
        const error = (
          await response.body
            ?.getReader()
            .read()
            .catch(() => undefined)
        )?.value
        const memory = error && /memory|alloc|VRAM/i.test(new TextDecoder().decode(error.slice(0, 1024)))
        throw Error(
          memory
            ? 'memory'
            : response.status === 404
              ? 'missing'
              : response.status === 400
                ? 'unsupported'
                : 'failed'
        )
      }
      return response
    } catch (e) {
      signal.throwIfAborted()
      if (e instanceof TypeError) throw Error('network')
      throw e
    }
  }
  async json(path: Route, signal: AbortSignal, body?: object) {
    const res = await this.open(path, signal, body)
    let text = ''
    for await (const line of lines(res, signal)) text += line
    if (!text && path === 'delete') return {}
    return parse(text)
  }
}
