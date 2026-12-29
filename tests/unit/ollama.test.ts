import { test, expect, vi, afterEach } from 'vitest'
import { Client, lines } from '../../src/main/ai/ollama/client'
import { Ollama } from '../../src/main/ai/ollama/provider'
import { remoteTag, discover } from '../../src/main/ai/ollama/discovery'
import { groups, changes } from '../../src/shared/ai/long'
import { cosine, keywordScores } from '../../src/shared/ai/ollama'
import { engine, req } from '../fixtures/ai'
import { validate } from '../../src/shared/ai/output'
afterEach(() => vi.unstubAllGlobals())
test.each([0, 1, 65536, 1.5, NaN])('reject port %i', (p) => expect(() => new Client(p)).toThrow())
test.each(['m:cloud', 'm:4b-cloud', 'https://a', '../bad'])('reject remote %s', (m) =>
  expect(remoteTag(m)).toBe(true)
)
test.each([1, 2, 7, 256])('utf8 chunks %d', async (n) => {
  const text = '{"message":"가나다🚀"}\n{"done":true}'
  const data = new TextEncoder().encode(text)
  const res = new Response(
    new ReadableStream({
      start(ctrl) {
        for (let i = 0; i < data.length; i += n) ctrl.enqueue(data.slice(i, i + n))
        ctrl.close()
      }
    })
  )
  const rows = []
  for await (const row of lines(res, new AbortController().signal)) rows.push(row)
  expect(rows).toEqual(text.split('\n'))
})
const name = 'korean:4b',
  digest = 'a'.repeat(64)
function fixture(done = true, remote = false) {
  const fetch = vi.fn(async (url: string, init: RequestInit) => {
    expect(init.redirect).toBe('error')
    const path = new URL(url).pathname.split('/').pop()!
    const routes: Record<string, unknown> = {
      tags: { models: [{ name, digest, size: 200, ...(remote ? { remote_host: 'elsewhere' } : {}) }] },
      show: { modelfile: 'FROM /models/sha256-' + digest, capabilities: ['completion', 'tools'] },
      ps: { models: [{ name, size: 150, size_vram: 150 }] },
      version: { version: '0.9' }
    }
    if (path === 'chat' || path === 'generate') {
      const data = JSON.parse(String(init.body))
      expect(data.model).toBe(name)
      return new Response(
        JSON.stringify({ message: { content: '한국어' }, response: '한국어', done: false }) +
          (done
            ? '\n' + JSON.stringify({ done: true, done_reason: 'stop', eval_count: 8, eval_duration: 1e9 })
            : '')
      )
    }
    return Response.json(routes[path])
  })
  vi.stubGlobal('fetch', fetch)
  return fetch
}
test('remote model cannot be chosen', async () => {
  const f = fixture(true, true)
  const [m] = await discover(new Client(11434), new AbortController().signal)
  expect(m.online).toBe(false)
  expect(f).toHaveBeenCalledTimes(2)
})
test.each([true, false])('completion marker %s', async (done) => {
  fixture(done)
  const { e, j } = await engine()
  e.registry.remove('fixture')
  e.registry.register(new Ollama(() => 11434))
  await e.registry.refresh(j.data.settings, new AbortController().signal)
  const p = e.registry.get('ollama').info
  expect(p.version).toBe('0.9')
  expect(p.models[0].device).toBe('GPU')
  for (const task of ['CHAT', 'SCRIPT_GENERATION'] as const) {
    const out = await e.run({ ...req(), task })
    expect(out.status).toBe(done ? 'completed' : 'partial')
    expect(out.text).toBe('한국어')
    if (done) expect(out.metrics?.tps).toBe(8)
  }
})
test('server unavailable', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError()))
  await expect(new Ollama(() => 11434).check(new AbortController().signal)).rejects.toThrow('network')
})
test('validation and section ranges', () => {
  expect(changes('연봉 5,000만원', '연봉 6,000만원')).toHaveLength(2)
  expect(groups('한 문장.\n두 문장.', 200)[0].ids).toEqual([0, 1])
  expect(() => validate({ ...req(), format: 'outline' }, '{"chapters":[]}')).toThrow()
  expect(cosine([1, 0], [1, 0])).toBe(1)
  expect(() => cosine([1], [1, 0])).toThrow()
  expect(keywordScores(['산업용 로봇', '로봇', '차량'])[0]).toBeGreaterThan(0)
})
