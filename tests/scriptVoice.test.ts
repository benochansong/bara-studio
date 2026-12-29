import { growth } from './fixtures/growthEdited'
import { paragraph } from '../src/shared/script/chapters'
import { test, expect } from 'vitest'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setup } from './ttsRun'
import { document } from '../src/shared/script/model'
import { duration } from '../src/shared/script/timing'
import { review } from '../src/shared/script/review'
import { narrate } from '../src/shared/script/files'
import { empty } from '../src/shared/tts/model'
import { segment, timing } from '../src/shared/tts/script'
import { defaults } from '../src/shared/korean/model'
import { createPronunciationPlan, applyPronunciationPlan } from '../src/shared/korean/plan'
test.skipIf(!process.env.BARA_LOCAL_TEST)(
  'Measured Korean script',
  async () => {
    const x = setup('Script34-production')
    try {
      const d = document.parse(JSON.parse(await readFile(join(x.root, 'C.json'), 'utf8')))
      const edited = !!process.env.BARA_EDITED
      if (edited) {
        const blocks = growth.split('\n\n')
        expect(blocks.length).toBe(d.chapters.length)
        d.title = d.titles[1]
        d.revision++
        d.chapters.forEach((c, i) => {
          const old = c.paragraphs
          c.paragraphs = blocks[i]
            .split('\n')
            .map((p, j) => ({ ...paragraph(p, d.settings), direction: old[j].direction }))
        })
        await writeFile(join(x.root, 'C-edited.json'), JSON.stringify(document.parse(d), null, 2))
      }
      const { ko } = await x.init()
      const draft = segment(empty(ko), narrate(d))
      const plan = applyPronunciationPlan(d.id, draft, createPronunciationPlan(d.id, draft, defaults()))
      await x.generate(plan)
      await x.save(plan, edited ? 'Growth-edited' : 'Growth')
      const measured = timing(plan).at(-1)!.end / 48000
      const result = {
        measured,
        estimate: duration(d).estimate,
        stats: review(d).stats,
        lines: plan.segments.length
      }
      await writeFile(
        join(x.reports, edited ? 'Voice-edited.json' : 'Voice.json'),
        JSON.stringify({ result, plan, assets: x.assets })
      )
      console.log(result)
      expect(measured).toBeGreaterThan(0)
    } finally {
      x.engine.close()
    }
  },
  1800000
)
