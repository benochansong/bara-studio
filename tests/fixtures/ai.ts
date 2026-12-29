import { mkdtemp } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { AIEngine } from '../../src/main/ai/engine'
import { Journal } from '../../src/main/ai/journal'
import { base, type TextProvider } from '../../src/main/ai/registry'
import type { Model } from '../../src/shared/ai/models'
import { request } from '../../src/shared/ai/tasks'
import type { Event } from '../../src/shared/ai/ipc'
export function req() {
  return request.parse({
    id: crypto.randomUUID(),
    projectId: 'one',
    sequenceId: 'two',
    sourceRevision: 0,
    session: 'a',
    task: 'CHAT',
    prompt: '한국어',
    system: '',
    options: {},
    policy: 'use',
    priority: 'normal',
    created: Date.now(),
    context: [],
    assetIds: [],
    sourceIds: [],
    format: 'text'
  })
}
export const fixture: Model = {
  model: 'test',
  provider: 'fixture',
  online: true,
  local: true,
  name: 'test',
  type: 'language',
  capabilities: ['text', 'chat', 'stream', 'json'],
  evidence: 'verified'
}
export async function engine(generate: TextProvider['generate'] = async () => ({ text: '테스트' })) {
  const j = new Journal(await mkdtemp(join(tmpdir(), 'bara-test-')))
  const events: Event[] = []
  const e = new AIEngine(j, (v) => events.push(v))
  e.registry.register({
    info: { ...base('fixture', 'Fixture', 'Tests only'), status: 'connected', models: [fixture] },
    generate,
    check: async () => ({ models: [fixture] })
  })
  return { e, j, events }
}
