import { test, expect } from 'vitest'
import { mkdir, writeFile } from 'node:fs/promises'
import { active } from '../src/shared/project'
import { evaluateChannel } from '../src/shared/animation/evaluate'
import { replaceCues } from '../src/shared/subtitles/edit'
import { indexOfCues } from '../src/shared/subtitles/model'
import { catalog } from '../src/renderer/src/large/catalog'
import { directory } from '../src/renderer/src/timeline/viewport'
import { decode, encode } from '../src/main/services/files'
import { stress, scales } from './fixture53'
function sample(fn: (i: number) => number) {
  let checksum = 0
  const a = Array.from({ length: 101 }, (_, i) => {
    const start = performance.now()
    checksum += fn(i)
    return performance.now() - start
  }).sort((a, b) => a - b)
  expect(checksum).toBeGreaterThan(0)
  return { iterations: a.length, checksum, median: a[50], p95: a[95], max: a[100] }
}
test('edit 5000 caption styles, persist and measure caption, key and catalog lookups', async () => {
  const p = stress(scales[4]),
    s = active(p),
    book = s.captions!,
    cues = book.tracks[0].cues
  const start = performance.now()
  const idx = catalog(p)
  const buildMs = performance.now() - start
  const at = indexOfCues(cues),
    all = directory(s).items
  const subtitle = sample((i) => idx.search('자막 ' + (9800 + i), 'subtitle').length)
  const project = sample((i) => idx.search(String(i + 9000)).length)
  const cueAt = sample((i) => at.at(i * 3131).length)
  const keys1000 = sample((i) => {
    let total = 0
    for (let k = 0; k < 1000; k++)
      total += evaluateChannel(all[(i * 97 + k) % all.length].animation!.channels[0], 1511, 0)
    return total
  })
  const edit = performance.now()
  const captions = replaceCues(
    book,
    cues.slice(0, 5000).map((c) => ({ ...c, styleId: 5 }))
  )
  const editMs = performance.now() - edit
  const saved = active(decode(encode({ ...p, sequences: [{ ...s, captions }] }))).captions!.tracks[0].cues
  expect(saved.length).toBe(10000)
  expect(
    saved.every(
      (c, i) =>
        c.id === cues[i].id &&
        c.text === cues[i].text &&
        c.startFrame === cues[i].startFrame &&
        c.endFrame === cues[i].endFrame &&
        c.styleId === (i < 5000 ? 5 : cues[i].styleId)
    )
  ).toBe(true)
  expect(cues[0].styleId).not.toBe(5)
  await mkdir('reports', { recursive: true })
  await writeFile(
    'reports/project-lookups.json',
    JSON.stringify(
      { buildMs, subtitle, project, cueAt, keys1000, editMs, stylesChanged: 5000, roundtrip: saved.length },
      null,
      2
    )
  )
}, 120000)
