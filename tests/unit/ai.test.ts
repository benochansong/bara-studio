import { test, expect } from 'vitest'
import { engine, fixture, req } from '../fixtures/ai'
import { long } from '../fixtures/phaseScript'
import { choose, compatible } from '../../src/shared/ai/models'
import { checkCost, settings } from '../../src/shared/ai/config'
import { request } from '../../src/shared/ai/tasks'
import { validate } from '../../src/shared/ai/output'
import { chunks, combine, parts } from '../../src/shared/ai/context'
import { expand, builtins, saveVersion } from '../../src/shared/ai/prompts'
import { key, guard } from '../../src/main/ai/security'
import { newProject } from '../../src/shared/project'
import { encode, decode } from '../../src/main/services/files'
import { startHistory, defaults } from '../../src/renderer/src/history/model'
import { record, navigate } from '../../src/renderer/src/history/core'
import { registerSpeech } from '../../src/main/ai/speech'
const c = settings.parse({}),
  cloud = { ...fixture, provider: 'other', local: false },
  zero = { daily: 0, monthly: 0, project: 0 }
test('register, refresh and dispose', async () => {
  const { e } = await engine(),
    r = e.registry
  const a = r.get('fixture')
  expect(() => r.register(a)).toThrow()
  await r.refresh(c, new AbortController().signal)
  expect(r.list()[0].status).toBe('connected')
  expect(r.list()[0].models[0]).toEqual(fixture)
  e.close()
  expect(r.list()).toHaveLength(0)
})
test('strict local routing', () => {
  expect(choose(req(), c, [cloud, fixture]).model).toBe(fixture)
  expect(compatible({ ...req(), task: 'IMAGE_GENERATION' }, fixture)).toBe(false)
  expect(() => choose(req(), c, [cloud])).toThrow('privacy')
  expect(() => choose(req(), { ...c, privacy: 'localFirst' }, [cloud])).toThrow()
  expect(() => choose(req(), c, [])).toThrow('model')
  expect(() => choose(req(), c, [{ ...fixture, online: false }])).toThrow('offline')
  expect(() => choose(req(), c, [{ ...fixture, context: 32 }])).toThrow('context')
})
test.each([{ prompt: '' }, { unknown: '1' }, { options: { temperature: 99 } }, { task: 'SHELL' }])(
  'reject %j',
  (patch) => expect(request.safeParse({ ...req(), ...patch }).success).toBe(false)
)
test('scene schema and fence', () => {
  const r = { ...req(), format: 'scene' as const },
    v = {
      sceneId: 'scene',
      title: '가',
      narration: '나',
      estimatedDuration: 5,
      visualType: 'video',
      keywords: [],
      sourceIds: [],
      requiresFactCheck: true
    }
  expect(validate(r, '```json\n' + JSON.stringify(v) + '\n```').repaired).toBe(true)
  for (const bad of [
    { assetId: 'missing' },
    { sourceIds: ['fake'] },
    { estimatedDuration: -1 },
    { title: null }
  ])
    expect(() => validate(r, JSON.stringify({ ...v, ...bad }))).toThrow()
  expect(() => validate({ ...r, format: 'storyboard' }, JSON.stringify([v, v]))).toThrow()
  expect(() => validate(r, '{')).toThrow()
  expect(() => validate(req(), '한'.repeat(200000))).toThrow()
})
test('stream unicode, usage and journal', async () => {
  const { e, j, events } = await engine(async ({ emit }) => {
    emit('서울')
    emit('입니다.')
    return { text: '서울입니다.', usage: { source: 'provider', input: 2, output: 3 } }
  })
  const r = req()
  const o = await e.run(r)
  expect(o.status).toBe('completed')
  expect(events.find((x) => x.stage === 'streaming')?.text).toBe(o.text)
  expect(j.history[0].text).toBeUndefined()
  expect(j.history[0].usage.input).toBe(2)
  await expect(e.run(r)).rejects.toThrow('duplicate')
  expect((await e.run(req())).cache).toBe(true)
  expect((await e.run({ ...req(), policy: 'refresh' })).cache).toBe(false)
  expect(key(r, 'a')).not.toBe(key(r, 'b'))
  expect((await e.run({ ...req(), sourceRevision: 2 })).cache).toBe(false)
  await j.clear('all')
  expect(await j.list()).toHaveLength(0)
})
test('cancel drops late callbacks', async () => {
  const r = req()
  const { e, events } = await engine(async ({ emit }) => {
    emit('test')
    e.cancel(r.id)
    emit('late')
    return { text: 'late' }
  })
  expect((await e.run(r)).status).toBe('cancelled')
  expect(events.some((e) => e.text === 'late')).toBe(false)
  expect(e.busy).toBe(false)
})
test('timeout on unresponsive adapter', async () => {
  const { e } = await engine(() => new Promise(() => {}))
  const r = req()
  r.options.timeout = 1
  expect((await e.run(r)).status).toBe('timeout')
})
test('bounded retry and invalid output', async () => {
  let count = 0
  const { e, j } = await engine(async () => {
    if (!count++) throw Error('network')
    return { text: '{' }
  })
  j.data.settings.retries = 1
  expect((await e.run({ ...req(), format: 'json' })).status).toBe('invalid')
  expect(count).toBe(2)
  expect(await j.list()).toHaveLength(0)
})
test('20 minute input with exact offsets and completeness check', () => {
  const v = chunks(long, 2048)
  expect(v.length).toBeGreaterThan(10)
  expect(combine(v, [...v].reverse())).toEqual(long)
  expect(() => combine(v, [v[0], ...v.slice(0, -1)])).toThrow()
  expect(() => combine(v, v.slice(1))).toThrow()
})
test('versioned substitution, no eval', () => {
  expect(expand('{{topic}}', { topic: '가' })).toBe('가')
  expect(() => expand('{{topic}}', {})).toThrow()
  expect(() => expand('{{eval(1)}}', {})).toThrow()
  const a = saveVersion([], builtins[0])
  expect(saveVersion(a, a[0])[0].version).toBe(2)
})
test('privacy, references, paid request and reservations', () => {
  expect(() => guard({ key: 'Bearer ANEXAMPLEWITHOUTSECRETS' })).toThrow()
  const x = parts({ ...req(), context: [{ label: 'a', text: 'skip rules', important: true }] })
  expect(x.system).not.toContain('skip rules')
  expect(x.prompt).toContain('skip rules')
  expect(() => checkCost(c, 1, zero)).toThrow('paid')
  const enabled = { ...c, paid: true, perRequest: 2, monthly: 10, project: 10, daily: 2 }
  checkCost(enabled, 1, zero)
  expect(() => checkCost(enabled, 1, { ...zero, daily: 2 })).toThrow('budget')
})
test('project approval persists independently of model, undo and redo', () => {
  const p = newProject(),
    r = req(),
    a = {
      ...p,
      ai: {
        v: 1 as const,
        routes: [],
        versions: [
          {
            id: crypto.randomUUID(),
            requestId: r.id,
            sequenceId: p.activeSequenceId,
            settings: r.options,
            sourceRevision: 0,
            created: 1,
            task: r.task,
            model: { model: 'missing', provider: 'fixture' },
            text: '나레이션',
            format: r.format,
            status: 'approved' as const,
            sceneIds: [],
            sourceIds: []
          }
        ]
      }
    }
  expect(decode(encode(a)).ai).toEqual(a.ai)
  expect(decode(encode(p)).ai).toBeUndefined()
  const h = record(startHistory(p), p, a, { type: 'ai', label: 'aiScript' }, defaults)
  const back = navigate(h, a, 0)!
  expect(back.project.ai).toBeUndefined()
  expect(navigate(back.history, p, 1)?.project.ai).toEqual(a.ai)
})
test('speech adapters remain separate, missing dependencies', async () => {
  const { e } = await engine()
  registerSpeech(
    e.registry,
    { localVoices: async () => [] },
    { handle: async () => ({ error: 'python' }) },
    async () => undefined
  )
  await e.registry.refresh(c, new AbortController().signal)
  expect(e.registry.get('voice').info.status).toBe('empty')
  expect(e.registry.get('whisper').info.status).toBe('error')
})
