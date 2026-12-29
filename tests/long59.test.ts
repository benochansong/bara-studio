import { test } from 'vitest'
import { directory59, produce, read59 } from './validate59'
for (const [id, source, frames] of [
  ['Growth', 'BARA_BALANCED_GROWTH_QA', 16860],
  ['Career', 'BARA_CAREER_TOP10_QA', 27000]
] as const) {
  test(
    'Long-form re-export ' + id,
    async () => {
      const root = directory59(id)
      const project = read59('Phase50/' + source + '/' + source)
      console.log(root)
      await produce(root, id, project, frames)
    },
    14400000
  )
}
