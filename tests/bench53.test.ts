import { test, expect } from 'vitest'
import { join } from 'node:path'
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { active, contentLength, type Sequence } from '../src/shared/project'
import { decode, encode, atomic } from '../src/main/services/files'
import { selectIds, visibleRows, rowsFor, laneIndex } from '../src/renderer/src/timeline/viewport'
import { stress, scales } from './fixture53'
import { defaults, startHistory } from '../src/renderer/src/history/model'
import { record, navigate } from '../src/renderer/src/history/core'
const now = () => performance.now()
function stats(f: (k: number) => number) {
  let total = 0
  const samples = Array.from({ length: 101 }, (_, i) => {
    const start = now()
    total += f(i)
    return now() - start
  }).sort((a, b) => a - b)
  return { total, median: samples[50], p95: samples[95], max: samples[100] }
}
export function full(s: Sequence, f: number) {
  return s.tracks.flatMap((t) =>
    t.clips.filter((c) => c.startFrame <= f && c.startFrame + c.durationFrames > f)
  )
}
test('same seed project baseline and replay', async () => {
  const stage = process.env.BARA_REPEAT === '1' ? 'repeat' : 'after'
  const root = 'test-output/Phase53/' + stage
  await mkdir(root, { recursive: true })
  await mkdir('reports', { recursive: true })
  const out = []
  for (const spec of scales) {
    const rssStart = process.memoryUsage().rss,
      begin = now(),
      p = stress(spec),
      create = now() - begin,
      s = active(p)
    const file = join(root, p.name + '.barastudio')
    const rows = rowsFor(s.tracks, {}, [])
    const range = stats((k) =>
      s.tracks.reduce((n, t) => n + laneIndex(t.clips).between(k * 3111, k * 3111 + 1).length, 0)
    )
    const display = stats((k) =>
      visibleRows(rows, k * 49, 390).reduce(
        (n, r) => n + laneIndex(r.track.clips).between(k * 2700, k * 2700 + 6000).length,
        0
      )
    )
    const selection = stats((k) => selectIds(s, 'c' + (k % spec[0]), [], null, false, false, true).length)
    const saveStart = now()
    let save: number | null = null,
      load: number | null = null,
      error = '',
      bytes = 0
    try {
      const text = encode(p)
      bytes = Buffer.byteLength(text)
      const target = await readFile(file, 'utf8').catch(() => null)
      if (target && decode(target).id !== p.id) throw Error('Unexpected file')
      await atomic(file, text, decode, !!target, async () => target ?? undefined)
      save = now() - saveStart
      const start = now(),
        reopened = decode(await readFile(file, 'utf8'))
      load = now() - start
      expect(contentLength(active(reopened))).toBe(324000)
      expect(JSON.stringify(reopened)).toBe(JSON.stringify(decode(text)))
    } catch (e) {
      error = String(e)
      throw e
    }
    const start = now()
    const tracks = s.tracks.map((t) => ({
      ...t,
      clips: t.clips.map((c, i) => (i < 10 ? { ...c, startFrame: c.startFrame + 1 } : c))
    }))
    const q = { ...p, sequences: [{ ...s, tracks }] }
    const h = record(startHistory(p), p, q, { type: 'project', label: 'projectSettings' }, defaults)
    const move = now() - start,
      undoStart = now(),
      u = navigate(h, q, 0)!,
      undo = now() - undoStart,
      redoStart = now(),
      r = navigate(u.history, u.project, 1)!,
      redo = now() - redoStart
    expect(r.project).toBe(q)
    out.push({
      spec,
      create,
      range,
      display,
      selection,
      save,
      load,
      error,
      bytes,
      move,
      undo,
      redo,
      rssStart,
      rssEnd: process.memoryUsage().rss,
      peak: process.resourceUsage().maxRSS * 1024
    })
    console.log(spec, save, load, error)
    await writeFile('reports/large-project-' + stage + '.json', JSON.stringify(out, null, 2))
  }
}, 1200000)
