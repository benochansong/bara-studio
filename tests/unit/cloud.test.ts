import { test, expect, vi } from 'vitest'
import { tmpdir } from 'node:os'
import { mkdtemp, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Cloud } from '../../src/main/ai/cloud/provider'
import { Vault } from '../../src/main/ai/cloud/vault'
import { Ledger, reservation } from '../../src/main/ai/cloud/ledger'
import { headers, target, allowed, httpError } from '../../src/main/ai/cloud/network'
import { build } from '../../src/main/ai/cloud/requests'
import { read } from '../../src/main/ai/cloud/response'
import { engine, req } from '../fixtures/ai'
import { settings } from '../../src/shared/ai/config'
import {
  initial,
  redact,
  estimateCost,
  cloudId,
  type CloudId,
  type Profile,
  type Preview
} from '../../src/shared/ai/cloud'
const rate = { input: 2, output: 5, cached: 1, extra: 0, date: '2026-01-01', source: 'fixture' }
const profile: Profile = {
  model: 'test',
  context: 8192,
  max: 4096,
  json: true,
  stream: true,
  sampling: false,
  vision: false,
  pricing: rate
}
const config = settings.parse({
  privacy: 'cloudAllowed',
  mode: 'localFirst',
  perRequest: 1,
  monthly: 3,
  project: 2,
  daily: 2,
  paid: true
})
const root = () => mkdtemp(join(tmpdir(), 'bara-vault-'))
const unavailable = {
  isEncryptionAvailable: () => false,
  encryptString: () => {
    throw Error()
  },
  decryptString: () => {
    throw Error()
  },
  getSelectedStorageBackend: () => 'basic_text' as const
}
function endpoint(id: CloudId) {
  const v = initial(id)
  return { ...v, enabled: true, base: v.base || 'https://unit.invalid/v1', profiles: [profile] }
}
function response(id: CloudId) {
  if (id === 'openai')
    return [
      { type: 'response.output_text.delta', delta: '안녕' },
      {
        type: 'response.completed',
        response: { status: 'completed', usage: { input_tokens: 50, output_tokens: 3 }, output: [] }
      }
    ]
  if (id === 'anthropic')
    return [
      { type: 'message_start', message: { usage: { input_tokens: 50 } } },
      { type: 'content_block_delta', delta: { type: 'text_delta', text: '안녕' } },
      { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 3 } },
      { type: 'message_stop' }
    ]
  if (id === 'gemini')
    return [
      {
        candidates: [{ content: { parts: [{ text: '안녕' }] }, finishReason: 'STOP' }],
        usageMetadata: { promptTokenCount: 50, candidatesTokenCount: 3 }
      }
    ]
  return [
    {
      choices: [{ delta: { content: '안녕' }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 50, completion_tokens: 3 }
    },
    '[DONE]'
  ]
}
function wire(id: CloudId, drop = false) {
  const rows = response(id)
  if (drop) rows.pop()
  return new Response(
    rows.map((v) => 'data: ' + (typeof v === 'string' ? v : JSON.stringify(v)) + '\r\n\r\n').join('')
  )
}
async function setup(id: CloudId = 'openai', accept = true) {
  const dir = await root(),
    { j, e } = await engine(),
    ep = endpoint(id),
    secret = crypto.randomUUID()
  j.data.settings = { ...config, cloud: [ep] }
  const preview: Preview[] = []
  const transport = vi.fn(async (_e: unknown, path: string) =>
    path === '/models'
      ? Response.json({ data: [{ id: 'test' }], models: [{ name: 'models/test' }] })
      : wire(id)
  )
  const vault = new Vault(dir, unavailable)
  const cloud = new Cloud(
    vault,
    new Ledger(dir),
    e.registry,
    () => j.data.settings,
    (v) => {
      preview.push(v)
      cloud.consent(v.token, accept)
    },
    transport
  )
  await cloud.load()
  await vault.save(ep, secret)
  const r = { ...req(), model: { provider: id, model: 'test' } }
  return { cloud, j, e, ep, secret, preview, transport, r, dir }
}
test.each(cloudId.options)('catalog + stream %s with no real network', async (id) => {
  const { e, cloud, r, secret, transport, preview } = await setup(id)
  await cloud.connect(id, async () => true)
  const result = await e.run(r)
  expect(result.status).toBe('completed')
  expect(result.text).toBe('안녕')
  expect(result.usage.input).toBe(50)
  expect(result.usage.estimated).toBeCloseTo(0.000115, 8)
  expect(preview).toHaveLength(1)
  expect(JSON.stringify([result, preview, cloud.status()])).not.toContain(secret)
  expect((await e.run({ ...r, id: crypto.randomUUID() })).cache).toBe(true)
  expect(transport).toHaveBeenCalledTimes(2)
  expect(cloud.ledger.rows).toHaveLength(1)
})
test.each(cloudId.options)('stream cut off %s', async (id) => {
  await expect(read(id, wire(id, true), new AbortController().signal, true, () => {})).rejects.toThrow(
    'truncated'
  )
})
test('consent refused', async () => {
  const { e, cloud, r, transport } = await setup('openai', false)
  await cloud.connect('openai', async () => true)
  expect((await e.run(r)).error).toBe('cancelled')
  expect(transport).toHaveBeenCalledTimes(1)
  expect(cloud.ledger.rows).toHaveLength(0)
})
test('local only and budget check', async () => {
  const { e, cloud, r, transport, j } = await setup()
  j.data.settings.privacy = 'localOnly'
  await expect(cloud.connect('openai', async () => true)).rejects.toThrow('privacy')
  expect(transport).not.toHaveBeenCalled()
  j.data.settings.privacy = 'cloudAllowed'
  await cloud.connect('openai', async () => true)
  j.data.settings.monthly = 0.00001
  expect((await e.run(r)).error).toBe('budget')
  await expect(e.run({ ...r, id: crypto.randomUUID(), attachment: crypto.randomUUID() })).rejects.toThrow(
    'privacy'
  )
  expect(transport).toHaveBeenCalledTimes(1)
})
test('credentials are scoped and sessions leave no plaintext', async () => {
  const { cloud, ep, secret, dir } = await setup()
  expect(cloud.vault.read(ep).key).toBe(secret)
  expect(() => cloud.vault.read(endpoint('gemini'))).toThrow()
  expect(await readFile(join(dir, 'cloud-secrets.json'), 'utf8')).not.toContain(secret)
  await expect(cloud.vault.save(ep, secret, true)).rejects.toThrow('storage')
  await cloud.vault.clear(ep.id)
  expect(() => cloud.vault.read(ep)).toThrow('auth')
})
test('reservations persist over abort and simultaneous runs', async () => {
  const dir = await root(),
    a = new Ledger(dir)
  const item = reservation(req(), { model: 'm', provider: 'p' }, rate, 1000)
  const c = { ...config, monthly: item.amount * 1.5 }
  const res = await Promise.allSettled([
    a.reserve(c, item),
    a.reserve(c, { ...item, id: crypto.randomUUID() })
  ])
  expect(res.map((x) => x.status)).toEqual(['fulfilled', 'rejected'])
  await expect(a.reserve(config, item)).rejects.toThrow('duplicate')
  const b = new Ledger(dir)
  await b.load()
  expect(b.rows[0].state).toBe('uncertain')
  expect(b.rows[0].amount).toBeGreaterThan(0)
})
test.each(['perRequest', 'monthly', 'daily', 'project', 'weekly', 'byProvider', 'modelTokens'])(
  'limit %s',
  async (key) => {
    const ledger = new Ledger(await root())
    expect(() =>
      ledger.check(
        { ...config, [key]: 0.00001 },
        reservation(req(), { model: 'm', provider: 'p' }, rate, 400)
      )
    ).toThrow('budget')
  }
)
test('cost, masking, destination and headers', () => {
  expect(estimateCost(rate, 1e6, 0, 5e5)).toBe(1.5)
  expect(redact('test@example.com 010-1234-5678')).not.toContain('1234')
  expect(() => target({ ...endpoint('compatible'), base: 'https://a.test@b.test' })).toThrow()
  expect(() => target({ ...endpoint('custom'), base: 'http://example.com/v1' })).toThrow()
  expect(allowed('192.168.0.1')).toBe(false)
  expect(allowed('169.254.169.254')).toBe(false)
  expect(headers(endpoint('openai'), 'example')).toHaveProperty('Authorization')
  expect(headers(endpoint('anthropic'), 'example')).not.toHaveProperty('Authorization')
  expect(httpError(429, 'quota')).toBe('quota')
  expect(httpError(401, '')).toBe('auth')
  expect(httpError(429, '')).toBe('rate')
  const v = build('openai', profile, req())
  expect(JSON.parse(v.raw).store).toBe(false)
  expect(JSON.parse(v.raw).temperature).toBeUndefined()
  expect(() => build('openai', profile, req(), 'unsupported')).toThrow('capability')
})
test('embedding adapter ignores unrelated messages and sends only the explicit prompt', async () => {
  const r = req()
  r.task = 'EMBEDDING'
  r.options.stream = false
  const v = build('openai', { ...profile, embedding: true }, r)
  expect(v.route).toBe('/embeddings')
  expect(JSON.parse(v.raw)).toEqual({ input: r.prompt, model: profile.model, encoding_format: 'float' })
  expect(() =>
    build(
      'openai',
      { ...profile, embedding: true },
      { ...r, messages: [{ role: 'assistant', content: 'other' }] }
    )
  ).toThrow('capability')
})
test('safety refusal and incomplete response never pass as text', async () => {
  const s = new AbortController().signal
  const o = await read('openai', Response.json({ output: [], status: 'incomplete' }), s, false, () => {})
  expect(o.partial).toBe(true)
  await expect(
    read('gemini', Response.json({ candidates: [{ finishReason: 'SAFETY' }] }), s, false, () => {})
  ).rejects.toThrow('refused')
})
