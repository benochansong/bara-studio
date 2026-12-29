import { test, expect } from 'vitest'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { decode, encode } from '../src/main/services/files'
import { active, type Project } from '../src/shared/project'
import { context } from '../src/shared/director/context'
import { save, plan } from '../src/shared/director/plan'
import { restore } from '../src/shared/director/restore'
import { cloneSequence } from '../src/renderer/src/timeline/commands'
import { archive, compile } from '../src/shared/director/compiler'

// Rebuild from the unchanged input and confirm equivalent rendering inputs.
// Stable IDs may differ across revisions, but source IDs and visual data must match.
function comparable(p: Project) {
  return JSON.parse(
    JSON.stringify(active(p), (key, value) => {
      if (key === 'sourceRevision') return undefined
      if (typeof value === 'string' && key === 'id' && value.startsWith('dir-')) return 'director'
      return value
    })
  )
}
for (const [name, source] of [
  ['Direction_Emotional', 'Balanced_Growth_Production'],
  ['Direction_Career', 'Career_Guide_Production'],
  ['AI_Director_Documentary', 'Full_Production_20M'],
  ['Direction_Shorts', 'AI_Shorts_60'],
  ['Comparison/Director_Test_Directed', 'Comparison/Director_Test_Original']
]) {
  test.runIf(process.env.BARA_DIRECTOR_DEMO === '1')(
    'Verified project ' + name,
    () => {
      const dir = resolve('test-output/Director41', name)
      function project(a: string, b: string) {
        return decode(readFileSync(join('test-output', a, b, b.split('/').at(-1) + '.barastudio'), 'utf8'))
      }
      const actual = project('Director41', name),
        old = actual.ai!.director!.versions[0],
        input = project(source.startsWith('Comparison') ? 'Director41' : 'Phase4_Ready', source)
      input.name = actual.name
      input.mediaAssets = actual.mediaAssets
      const x = context(input),
        v = save(x, old.config, old.name),
        d = plan(x, v)
      const approved = (old.receipt ?? []).map((a) => {
        const match = d.actions.find(
          (b) =>
            a.scene === b.scene &&
            a.target === b.target &&
            a.kind === b.kind &&
            a.after === b.after &&
            a.method === b.method
        )
        expect(match).toBeDefined()
        return match!.id
      })
      const next = approved.length ? compile(input, { ...v, approved }, approved) : archive(input, v)
      expect(comparable(next)).toEqual(comparable(actual))
      const dest = join(dir, 'Verified.barastudio')
      if (!existsSync(dest)) writeFileSync(dest, encode(next), { flag: 'wx' })
      const saved = decode(readFileSync(dest, 'utf8'))
      expect(comparable(saved)).toEqual(comparable(actual))
      const revision = saved.ai!.director!.versions[0]
      if (approved.length)
        expect(restore(saved, revision, cloneSequence).sequences).toHaveLength(input.sequences.length + 1)
      else expect(plan(context(saved), revision).scenes).toHaveLength(x.rows.length)
      console.log(name, d.actions.length, approved.length)
    },
    60000
  )
}
