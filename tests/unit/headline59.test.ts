import { expect, test } from 'vitest'
import { copy } from '../../src/shared/thumbnail/catalog'
import { source } from '../../src/shared/thumbnail/model'
test.each([
  ['Count the seeds!', 'Count the seeds?'],
  ['경제 읽기？', '경제 읽기?'],
  ['Next...?', 'Next?']
])('question variant • %s', (title, want) => {
  const variants = copy(source.parse({ title, rights: true }))
  expect(variants[0].main).toEqual(title)
  expect(variants.some(({ main }) => main === want)).toBe(true)
  expect(variants.map((v) => v.main).join(' ')).not.toMatch(/[！？!?][？?!！]|[!?]( in focus|의 핵심)/)
})
