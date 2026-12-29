import { test, expect } from 'vitest'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { writeFile, readFile } from 'node:fs/promises'
import { newProject, active } from '../src/shared/project'
import { encode, decode, rebase } from '../src/main/services/files'
import { setup } from './ttsRun'
import { examples, demo, long } from './fixtures/ko'
import { empty, current } from '../src/shared/tts/model'
import { request, segment, timing } from '../src/shared/tts/script'
import { defaults, entry } from '../src/shared/korean/model'
import { serializeDictionary } from '../src/shared/korean/dictionary'
import { createPronunciationPlan, applyPronunciationPlan } from '../src/shared/korean/plan'
import { createNarrationPlan, applyNarrationPlan } from '../src/shared/tts/plan'
import { serialize } from '../src/shared/subtitles/formats'
for (const [k, id] of [
  'BARA_KOREAN_NARRATION_DEMO',
  'BARA_KOREAN_PRONUNCIATION_TEST',
  'BARA_KOREAN_LONGFORM_TEST'
].entries())
  test(
    id,
    async () => {
      const x = setup(id),
        file = join(x.reports, 'Pronunciation_Report.json'),
        start = performance.now(),
        cpu = process.cpuUsage()
      if (existsSync(file)) return
      try {
        const { ko } = await x.init()
        const cfg = defaults(),
          source = [demo, examples, long.split('\n\n').slice(0, 8).join('\n\n')][k]
        cfg.entries.push(entry.parse({ original: 'BARA STUDIO', spoken: '바라 스튜디오', category: 'Brand' }))
        cfg.options.smart = true
        const t = performance.now()
        let d = segment(empty(ko), source)
        const settings = d.speakers[0].settings
        if (!k) Object.assign(settings, { rate: 0.82, profile: 'Natural', pause: 400, paragraph: 800 })
        const p = createPronunciationPlan(id, d, cfg)
        expect(p.conflicts).toEqual([])
        d = applyPronunciationPlan(id, d, p)
        const analysis = performance.now() - t
        expect(d.segments.every((s) => s.reading!.original === s.text)).toBe(true)
        if (k === 1) {
          const raw = segment(empty(ko), source)
          for (const s of raw.segments) s.spoken = s.text
          await x.generate(raw)
          await x.save(raw, 'Korean_Narration_Original')
        }
        await x.generate(d)
        const first = d.segments.findIndex((s) => s.text.includes('BARA STUDIO'))
        const next = {
          ...cfg,
          entries: [
            entry.parse({ ...cfg.entries[0], spoken: '바라 스튜디오', alternatives: ['바라스튜디오'] })
          ]
        }
        const revised = createPronunciationPlan(id, d, next)
        expect(revised.rows.filter((x) => x.changed)).toHaveLength(0)
        const prior = d.segments.map((s) => s.active)
        const row = d.segments[first]
        const token = row.reading!.tokens.find((t) => t.entry)!
        token.before = 160
        await x.generate(d, first, first + 1)
        expect(d.segments.filter((s, i) => s.active !== prior[i])).toHaveLength(1)
        const stamps = timing(d)
        const seconds = stamps.at(-1)!.end / 48000
        if (k === 2) expect(seconds).toBeGreaterThan(1200)
        for (const n of k === 1
          ? ['Korean_Pronunciation_Test', 'Korean_Narration_Corrected']
          : ['Korean_Narration_Full'])
          if (!existsSync(join(x.out, n + '.wav'))) await x.save(d, n)
        for (const format of ['json', 'csv'])
          await writeFile(
            join(x.out, 'Pronunciation_Dictionary.' + format),
            serializeDictionary(cfg.entries, format)
          )
        const stats = {
          seconds,
          analysis,
          elapsed: performance.now() - start,
          cpu: process.cpuUsage(cpu),
          maxRSS: process.resourceUsage().maxRSS,
          count: d.segments.length,
          cached: d.segments.filter((s) => current(s)?.cache).length
        }
        console.log(stats)
        const review = d.segments
          .map((s, i) =>
            [
              i + 1,
              s.text,
              request(d, s).spoken,
              s.reading!.flags.join(' '),
              current(s)!.asset,
              (stamps[i].end - stamps[i].start) / 48000
            ].join('\t')
          )
          .join('\n')
        await writeFile(join(x.reports, 'Pronunciation_Review.txt'), 'Listening Review Required\n' + review)
        if (k) {
          const project = newProject(id),
            path = join(x.root, id + '.barastudio')
          // The original A/B export is separate from the takes linked in this project.
          const referenced = new Set(d.segments.flatMap((s) => s.takes.flatMap((t) => [t.asset, t.raw])))
          project.mediaAssets.push(...x.assets.filter((a) => referenced.has(a.id)))
          const applied = applyNarrationPlan(
            project,
            createNarrationPlan(project, d, { origin: 0, captions: 'original', strategy: 'A1', duck: false })
          )
          if (!existsSync(path)) await writeFile(path, encode(rebase(applied, path)), { flag: 'wx' })
          const saved = active(decode(await readFile(path, 'utf8')))
          expect(saved.narration!.original).toBe(source)
          expect(saved.narration!.placed!.timing.at(-1)!.end).toBe(stamps.at(-1)!.end)
          for (const ext of ['srt', 'vtt'] as const)
            await writeFile(
              join(x.out, 'Korean_Subtitles.' + ext),
              serialize(saved.captions!.tracks[0], ext, project.settings.frameRate)
            )
        }
        await writeFile(file, JSON.stringify({ stats, d, assets: x.assets, stamps }, null, 2), { flag: 'wx' })
      } finally {
        x.engine.close()
      }
    },
    3600000
  )
