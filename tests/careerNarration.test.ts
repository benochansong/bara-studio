import { test, expect } from 'vitest'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { setup } from './ttsRun'
import { decode } from '../src/main/services/files'
import { narrate } from '../src/shared/script/files'
import { empty, current } from '../src/shared/tts/model'
import { segment, timing } from '../src/shared/tts/script'
import { defaults } from '../src/shared/korean/model'
import { applyPronunciationPlan, createPronunciationPlan } from '../src/shared/korean/plan'
test('Career voice from the actual local career script', async () => {
  const x = setup('Career_Guide_Production'),
    file = join(x.reports, 'CareerVoice.json')
  if (existsSync(file)) return
  try {
    const { ko } = await x.init(),
      doc = decode(readFileSync('test-output/BARA_IMAGE_38/Industrial.barastudio', 'utf8')).ai!.writer!.draft
    const raw = segment(empty(ko), narrate(doc))
    Object.assign(raw.speakers[0].settings, {
      rate: 1.04,
      profile: 'Natural',
      pause: 210,
      paragraph: 360,
      chapter: 500
    })
    const d = applyPronunciationPlan(doc.id, raw, createPronunciationPlan(doc.id, raw, defaults()))
    await x.generate(d)
    expect(d.segments.every((s) => current(s)?.asset)).toBe(true)
    const frames = timing(d).at(-1)!.end
    console.log('Measured samples and seconds', frames, frames / 48000)
    writeFileSync(file, JSON.stringify({ d, frames, assets: x.assets }), { flag: 'wx' })
  } finally {
    x.engine.close()
  }
}, 3600000)
