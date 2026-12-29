import { test, expect } from 'vitest'
import { writeFileSync } from 'node:fs'
import { engine, req } from './fixtures/ai'
import { Ollama } from '../src/main/ai/ollama/provider'
import { demo45 } from './fixtures/ranking45'
import { plan } from '../src/shared/ranking/planning'
import { direction, safeLine } from '../src/shared/ranking/writer'
test.runIf(process.env.BARA_RANKING_MODEL === '1')(
  'local Ollama review with protected facts',
  async () => {
    const { e, j } = await engine()
    e.registry.remove('fixture')
    e.registry.register(new Ollama(() => 11434))
    await e.registry.refresh(j.data.settings, new AbortController().signal)
    const { p, r } = demo45('Full_Production'),
      q = plan(p, r)
    const c = q.chapters.find((c) => c.rank === 10)!,
      scene = c.scenes[0],
      base = req()
    const result = await e.run({
      ...base,
      ...direction(q, scene),
      model: { provider: 'ollama', model: 'qwen3:4b' },
      options: {
        ...base.options,
        maxOutputTokens: 2048,
        temperature: 0.2,
        language: 'ko',
        timeout: 400,
        seed: 23
      }
    })
    console.log(result.status, result.error)
    const safe = safeLine(q, c, scene, result.text ?? '')
    writeFileSync(
      'test-output/Ranking45/Model_Review.json',
      JSON.stringify(
        {
          source: scene.script,
          candidate: result.text,
          safe,
          status: result.status,
          metrics: result.metrics
        },
        null,
        2
      )
    )
    expect(result.status).toBe('completed')
    expect(result.text).toMatch(/[가-힣]/)
    expect(safeLine(q, c, scene, result.text + ' 9999')).toBe(false)
  },
  480000
)
