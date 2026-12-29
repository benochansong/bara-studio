import { expect, test } from 'vitest'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { context } from '../src/shared/director/context'
import { plan, save, validate, changed } from '../src/shared/director/plan'
import { defaults } from '../src/shared/director/presets'
import { decode, encode } from '../src/main/services/files'
import { archive } from '../src/shared/director/compiler'
import { exportPlan, quality } from '../src/shared/director/review'
import { directorExport } from '../src/shared/director/model'
test.runIf(process.env.BARA_DIRECTOR_DEMO === '1')(
  'Production stress fixtures · metadata only, no AI or I/O during analysis',
  () => {
    const root = resolve('test-output/ProductionStress'),
      files = readdirSync(root).filter((n) => n.startsWith('load-'))
    const summary = []
    for (const count of [150, 1000]) {
      const p = files
        .map((id) => join(root, id, 'fixture.json'))
        .map((f) => decode(readFileSync(f, 'utf8')))
        .find((p) => p.ai?.storyboard?.scenes.length === count)!
      const cpu = process.cpuUsage(),
        memory = process.memoryUsage().rss,
        t = performance.now(),
        x = context(p),
        ready = performance.now(),
        v = save(x, defaults(), 'Stress'),
        d = plan(x, v),
        planned = performance.now()
      const shots = x.rows.reduce((n, r) => n + r.shots.length, 0),
        cues = x.s.captions?.tracks.reduce((n, t) => n + t.cues.length, 0)
      expect(x.frames).toBe(count === 150 ? 36000 : 108000)
      expect(shots).toBe(count === 150 ? 300 : 3000)
      expect(cues).toBe(count === 150 ? 1000 : 5000)
      expect(x.assets.size).toBe(count === 150 ? 500 : 5000)
      expect(d.scenes).toHaveLength(count)
      expect(quality(x, d)).toHaveLength(20)
      expect(d.actions.length).toBeGreaterThanOrEqual(count === 150 ? 300 : 5000)
      expect(validate(x, v)).toHaveLength(d.actions.length)
      const checked = directorExport.parse({ op: 'directorExport', data: exportPlan(d) })
      const checkTime = performance.now(),
        doc = encode(archive(p, v)),
        reloaded = decode(doc),
        done = performance.now()
      expect(reloaded.ai!.director!.versions[0].id).toBe(v.id)
      const usage = process.cpuUsage(cpu)
      reloaded.ai!.storyboard!.scenes[4].notes = 'review'
      const affected = changed(context(reloaded), v)
      expect(affected).toEqual([x.rows[4].id])
      const result = {
        count,
        shots,
        cues,
        assets: x.assets.size,
        frames: x.frames,
        decisions: d.actions.length,
        contextMs: ready - t,
        planMs: planned - ready,
        analysisMs: planned - t,
        validationMs: checkTime - planned,
        saveReopenMs: done - checkTime,
        bytes: Buffer.byteLength(doc),
        planBytes: Buffer.byteLength(JSON.stringify(checked)),
        cpuMs: (usage.user + usage.system) / 1000,
        rssBefore: memory,
        rssAfter: process.memoryUsage().rss
      }
      console.log(result)
      summary.push(result)
    }
    writeFileSync(resolve('test-output/Director41/Stress.json'), JSON.stringify(summary, null, 2))
  },
  120000
)
