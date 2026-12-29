import { test, expect } from 'vitest'
import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { analyze } from '../src/shared/korean/analyze'
import { bank, serializeDictionary } from '../src/shared/korean/dictionary'
import { entry, defaults } from '../src/shared/korean/model'
import { createPronunciationPlan, applyPronunciationPlan } from '../src/shared/korean/plan'
import { empty } from '../src/shared/tts/model'
import { segment } from '../src/shared/tts/script'
import readings from './fixtures/readings.json'
test('large project, dictionary inventory and character offsets', () => {
  const dir = 'verification/korean'
  mkdirSync(dir, { recursive: true })
  const start = performance.now(),
    cpu = process.cpuUsage()
  const cfg = defaults()
  cfg.entries = Array.from({ length: 10000 }, (_, i) =>
    entry.parse({ original: 'VOC' + i, spoken: '사용자 용어' })
  )
  const d = segment(
    empty({
      provider: 'windows',
      locale: 'ko-KR',
      model: 'bench',
      voice: 'bench',
      age: '',
      gender: '',
      sampleRate: 0
    }),
    Array.from(
      { length: 1000 },
      (_, i) => 'VOC' + i * 10 + ' ' + (i + 1) + '번 장비를 이용해 3번 반복합니다.'
    ).join('\n')
  )
  const first = performance.now(),
    plan = createPronunciationPlan('bench', d, cfg),
    second = performance.now()
  expect(plan.rows).toHaveLength(1000)
  expect(plan.conflicts).toHaveLength(0)
  expect(plan.rows.every((x) => x.reading.spoken.startsWith('사용자 용어'))).toBe(true)
  const next = applyPronunciationPlan('bench', d, plan)
  const elapsed = performance.now() - start
  const stats = {
    indexAndAnalyze: second - first,
    elapsed,
    cpu: process.cpuUsage(cpu),
    rssKiB: process.resourceUsage().maxRSS,
    projectBytes: Buffer.byteLength(JSON.stringify(next)),
    cases: readings.length,
    bank: bank.length
  }
  const checked = new Map(readings.map(([a, b]) => [a, b] as const))
  const rows = bank.map((e) => ({
    ...e,
    reviewed: checked.get(e.original) === e.spoken && analyze(e.original).spoken === e.spoken
  }))
  const counts = Object.fromEntries(
    [...new Set(rows.map((e) => e.category))].map((k) => [
      k,
      {
        total: rows.filter((e) => e.category === k).length,
        exampleMatch: rows.filter((e) => e.category === k && e.reviewed).length
      }
    ])
  )
  console.log(stats, counts)
  writeFileSync(join(dir, 'Scale.json'), JSON.stringify({ stats, counts }, null, 2))
  writeFileSync(join(dir, 'Base_Readings.json'), JSON.stringify(rows, null, 2))
  writeFileSync(join(dir, 'Base_Readings.csv'), serializeDictionary(rows, 'csv'))
}, 60000)
