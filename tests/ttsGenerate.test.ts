import { test, expect } from 'vitest'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { writeFile } from 'node:fs/promises'
import { setup } from './ttsRun'
import { demo, longScript } from './fixtures/narration'
import { empty, current } from '../src/shared/tts/model'
import { segment, request, timing, changed } from '../src/shared/tts/script'
for (const long of [false, true])
  test(
    long ? 'long' : 'demo',
    async () => {
      const id = long ? 'BARA_TTS_LONGFORM_TEST' : 'BARA_AI_NARRATION_DEMO'
      const x = setup(id),
        file = join(x.reports, 'TTS_Generation_Report.json')
      if (existsSync(file)) return
      const start = performance.now(),
        cpu = process.cpuUsage()
      try {
        const { ko, en } = await x.init(),
          d = segment(empty(ko), long ? longScript : demo)
        if (!long) Object.assign(d.speakers[0].settings, { rate: 0.84, profile: 'Natural' })
        if (long) {
          await x.generate(d, 0, 3)
          const before = current(d.segments[0])
          const cancel = x.engine.generate(request(d, d.segments[3]), true)
          x.engine.cancel()
          await expect(cancel).rejects.toThrow()
          expect(current(d.segments[0])).toBe(before)
          await expect(
            x.engine.generate({
              ...request(d, d.segments[3]),
              settings: { ...d.speakers[0].settings, voice: 'missing' }
            })
          ).rejects.toThrow()
          await x.generate(d, 3)
          const orig = d.segments[56],
            copy = structuredClone(orig)
          orig.text = '수정된 현장 기록을 한번 더 살펴봅시다.'
          expect(changed(d, orig)).toBe(true)
          await x.generate(d, 56, 57)
          const old = current(copy)!
          orig.text = copy.text
          orig.active = copy.active
          expect(current(orig)).toEqual(old)
          const reused = await x.engine.generate(request(d, orig), false, true)
          expect(reused.take.cache).toBe(true)
          const switched = await x.engine.generate(
            { settings: { ...old.settings, ...en }, text: 'Welcome.', spoken: 'Welcome.' },
            false,
            true
          )
          expect(switched.take.settings.locale).toBe('en-US')
        } else await x.generate(d)
        const seconds = () => timing(d).at(-1)!.end / 48000
        if (long && seconds() < 1200) {
          const n = d.segments.length
          while (seconds() < 1200)
            d.segments.push({
              ...d.segments[d.segments.length % n],
              id: crypto.randomUUID(),
              chapter: 10,
              paragraph: 71
            })
          await x.generate(d, n)
        }
        const duration = seconds(),
          stats = {
            duration,
            elapsed: performance.now() - start,
            cpu: process.cpuUsage(cpu),
            maxRSS: process.resourceUsage().maxRSS,
            cached: d.segments.filter((s) => current(s)?.cache).length
          }
        console.log(stats)
        for (const [i, name] of ['Narration_Full', 'Narration_Processed'].entries())
          if (!existsSync(join(x.out, name + '.wav'))) await x.save(d, name, i === 0)
        await writeFile(file, JSON.stringify({ stats, d, assets: x.assets }, null, 2), { flag: 'wx' })
      } finally {
        x.engine.close()
      }
    },
    3600000
  )
