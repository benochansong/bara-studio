import { test, expect } from 'vitest'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { newProject } from '../src/shared/project'
import { result } from '../src/shared/ai/ipc'
import { validate } from '../src/shared/ai/output'
import { encode, decode } from '../src/main/services/files'
const root = 'test-output/Ollama32/'
test.skipIf(!existsSync(root + 'B.json'))('B production scene plan draft', () => {
  const r = result.parse(JSON.parse(readFileSync(root + 'B.json', 'utf8')).result)
  expect(r.status).toBe('completed')
  const p = newProject('Ollama 32 B')
  validate({ format: 'outline', sourceIds: [], assetIds: [] }, r.text!)
  p.ai = {
    v: 1,
    routes: [],
    versions: [
      {
        id: crypto.randomUUID(),
        requestId: r.id,
        model: r.model,
        task: r.task,
        created: r.created,
        sourceRevision: 0,
        settings: r.options!,
        format: r.format,
        text: r.text!,
        sequenceId: p.activeSequenceId,
        sceneIds: [],
        sourceIds: [],
        status: 'draft'
      }
    ]
  }
  const doc = encode(p)
  expect(decode(doc).ai?.versions[0].text).toBe(r.text)
  writeFileSync(root + 'ScenePlan.barastudio', doc)
})
