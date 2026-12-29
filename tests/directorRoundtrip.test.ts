import { test, expect } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { active, contentLength } from '../src/shared/project'
import { context } from '../src/shared/director/context'
import { defaults } from '../src/shared/director/presets'
import { plan, save } from '../src/shared/director/plan'
import { compile } from '../src/shared/director/compiler'
import { restore } from '../src/shared/director/restore'
import { cloneSequence } from '../src/renderer/src/timeline/commands'
import { validateAudioAutomationPlan } from '../src/shared/duck/plan'
import { record, navigate } from '../src/renderer/src/history/core'
import { startHistory, defaults as limits } from '../src/renderer/src/history/model'
import { encode, decode } from '../src/main/services/files'
import { outputKey } from '../src/shared/production/pipeline'
const root = resolve('test-output/Director41')
function load(folder: string, id: string) {
  return decode(readFileSync(join(folder, id, id + '.barastudio'), 'utf8'))
}
test.runIf(process.env.BARA_DIRECTOR_DEMO === '1')(
  '150 shot edit, chapter scope, materialized preview, undo, redo and separate recovered original',
  () => {
    const p = load('test-output/Phase4_Ready', 'Full_Production_20M'),
      x = context(p),
      v = save(x, defaults('Cinematic Documentary'), 'Chapter test'),
      d = plan(x, v)
    expect(d.scenes.length).toBe(150)
    expect(d.scenes.every((row, i) => row.end > row.start && row.start === (d.scenes[i - 1]?.end ?? 0))).toBe(
      true
    )
    expect(
      x.rows.every((r) => r.media.every(({ c }) => existsSync(x.assets.get(c.assetId!)!.absolutePath)))
    ).toBe(true)
    const approved = d.actions.filter((q) => q.method !== 'review').map((q) => q.id)
    expect(approved.length).toBeGreaterThan(20)
    const selected = { ...v, approved }
    const ch = d.scenes[0].chapter,
      sub = d.scenes
        .filter((q) => q.chapter === ch)
        .flatMap((q) => q.actions.filter((q) => q.method !== 'review').map((q) => q.id))
    expect(sub.length).toBeGreaterThan(0)
    const partial = compile(p, selected, sub)
    expect(partial.ai!.director!.versions[0].receipt?.every((q) => sub.includes(q.id))).toBe(true)
    const preview = compile(p, v, approved, { preview: true }),
      out = compile(p, selected, approved)
    expect(outputKey(out)).toBe(outputKey(preview))
    const h = record(startHistory(p), p, out, { type: 'ai', label: 'aiScript' }, limits),
      undo = navigate(h, out, 0)!
    expect(undo.project).toEqual(p)
    expect(navigate(undo.history, p, 1)!.project).toEqual(out)
    const opened = decode(encode(out))
    const copy = restore(opened, opened.ai!.director!.versions[0], cloneSequence)
    expect(copy.sequences[0]).toEqual(active(opened))
    expect(contentLength(active(copy))).toBe(36000)
    expect(active(copy).tracks.map((t) => t.clips.length)).toEqual(
      active(p).tracks.map((t) => t.clips.length)
    )
    validateAudioAutomationPlan(active(copy).autoMix!, active(copy))
    console.log('Scoped / all', sub.length, approved.length)
  },
  90000
)
for (const [id, n] of [
  ['Direction_Emotional', 90],
  ['Direction_Career', 127],
  ['AI_Director_Documentary', 150],
  ['Direction_Shorts', 13]
] as const)
  test.runIf(process.env.BARA_DIRECTOR_DEMO === '1')(
    'Reopen ' + id,
    () => {
      const p = load(root, id),
        x = context(p),
        saved = p.ai!.director!.versions[0]
      expect(x.rows.length).toBe(n)
      expect(p.mediaAssets.every((m) => existsSync(m.absolutePath))).toBe(true)
      const d = plan(x, save(x, saved.config, saved.name))
      if (saved.applied) {
        expect(saved.output).toBe(outputKey(p))
        expect(d.actions.some((q) => q.method === 'graphic' || q.method === 'transition')).toBe(false)
      } else {
        expect(d.scenes.some((r) => r.warnings.includes('missing'))).toBe(true)
        expect(d.actions.some((q) => q.method === 'graphic' && q.after.match(/\d/))).toBe(false)
      }
      console.log(id, n, d.actions.length, d.scenes.filter((r) => r.warnings.includes('missing')).length)
    },
    30000
  )
