import { test, expect } from 'vitest'
import { mkdtemp } from 'node:fs/promises'
import { writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { produceVoice } from './productionVoice'
import { setup, ff } from './ttsRun'
import { empty } from '../src/shared/tts/model'
import { segment } from '../src/shared/tts/script'
import { defaults } from '../src/shared/korean/model'
import { createPronunciationPlan, applyPronunciationPlan } from '../src/shared/korean/plan'
import { worker } from '../src/main/speech/runtime'
import { run } from '../src/main/engine/runner'
import { balanced, workerResult } from '../src/shared/speech/model'
import { long, short, pronunciation } from './fixtures/phaseScript'

for (const big of [false, true])
  test(
    'Produce and transcribe ' + (big ? '20M' : '03M'),
    async () => {
      await produceVoice(
        big ? 'Production_Demo_20M' : 'Production_Demo_03M',
        big ? long : short,
        big ? Array<number>(20).fill(60) : [15, 30, 30, 30, 30, 30, 15],
        big ? 1.03 : 1.04,
        big ? 300 : 0
      )
    },
    3600000
  )
test('15 pronunciation cases, English, targeted retake and reanalysis', async () => {
  const x = setup('Phase3_Pronunciation'),
    id = 'P30'
  try {
    const { ko, en } = await x.init(),
      raw = segment(empty(ko), pronunciation.join(' '))
    const d = applyPronunciationPlan(id, raw, createPronunciationPlan(id, raw, defaults()))
    expect(d.segments.map((s) => s.text)).toEqual(pronunciation)
    await x.generate(d)
    const keys = d.segments.map((s) => s.active)
    await x.generate(d, 0, 1, true)
    expect(d.segments.slice(1).map((s) => s.active)).toEqual(keys.slice(1))
    const english = segment(
      empty(en),
      'This is a voice test. Today we explore how automation and robotics change work in a factory.'
    )
    await x.generate(english)
    const cache = await mkdtemp(resolve('.tools/speech/check30-')),
      signal = new AbortController().signal
    const root = resolve('.tools/speech/models/small'),
      home = resolve('.')
    const { identity } = await worker(home, { op: 'verify', root }, signal)
    for (const [name, draft, lang] of [
      ['English', english, 'en'],
      ['Pronunciation', d, 'ko']
    ] as const) {
      const mapping = draft.segments[0].id,
        input = join(cache, name + '.wav')
      await x.save(draft, mapping)
      await run(ff, [
        '-v',
        'error',
        '-nostdin',
        '-i',
        join(x.out, mapping + '.wav'),
        '-ar',
        '16000',
        '-ac',
        '1',
        '-c:a',
        'pcm_s16le',
        input
      ])
      const result = workerResult.parse(
        (
          await worker(
            home,
            { op: 'run', root, identity, options: { ...balanced, language: '' }, input, cache, mapping },
            signal
          )
        ).result
      )
      writeFileSync(join(x.reports, name + '.json'), JSON.stringify({ draft, result }, null, 2))
      expect(result.language).toBe(lang)
    }
  } finally {
    x.engine.close()
  }
}, 1800000)
