import { test, expect } from 'vitest'
import { resolve, join } from 'node:path'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { decode, encode } from '../src/main/services/files'
import { outputCheck } from '../src/main/production/package47'
import { active, contentLength } from '../src/shared/project'
import { context, request } from '../src/shared/shorts/context'
import { find, rankingSeries } from '../src/shared/shorts/select'
import { build } from '../src/shared/shorts/compile'
import { quality } from '../src/shared/shorts/report'
import { rates } from '../src/shared/oneclick/model'
import { rate, type Options } from '../src/shared/shorts/schema'
const root = resolve('test-output/Shorts48'),
  read = (f: string) => decode(readFileSync(f, 'utf8'))
const input = (name: string) => read(join(root, 'Inputs', name + '.barastudio'))
const master = (name: string) =>
  read(resolve('test-output/OneClick47/OneClick_' + name + '/01_Project/OneClick_' + name + '.barastudio'))
const run = test.runIf(process.env.BARA_SHORTS === '1')
run(
  'real project series, time, memory and review evidence',
  () => {
    const evidence = []
    for (const name of ['Career_TOP10', 'Motivational', 'Documentary']) {
      const p = master(name),
        raw = encode(p),
        before = process.memoryUsage().rss,
        at = performance.now()
      const result = []
      for (const mode of (name === 'Career_TOP10'
        ? ['Ranking']
        : name === 'Motivational'
          ? ['Sentence', 'Quote', 'Summary']
          : ['Highlights', 'Summary', 'Trailer']) as Options['mode'][]) {
        const a = context(
          p,
          request(p, {
            mode,
            count: mode === 'Quote' ? 2 : 3,
            duration: mode === 'Quote' ? 40 : name === 'Documentary' ? 30 : 60,
            sample: true,
            rights: true
          })
        )
        const set = mode === 'Ranking' ? rankingSeries(a) : find(a)
        const rows = set.map((x) => {
          const q = build(a, x),
            seq = active(q)
          const starts = seq.tracks.find((t) => t.id === 'A1')!.clips.map((x) => x.startFrame)
          expect(starts, name + mode).toEqual(seq.captions!.tracks[0].cues.map((x) => x.startFrame))
          expect(quality(q).errors).toEqual([])
          expect(seq.shorts!.mapping.at(-1)?.end).toBe(contentLength(seq))
          return {
            mode: x.mode,
            score: x.score,
            title: x.title,
            start: x.segments[0].from,
            end: x.segments.at(-1)!.to,
            frames: contentLength(seq),
            reasons: x.reasons
          }
        })
        result.push(...rows)
      }
      expect(encode(p) === raw).toBe(true)
      evidence.push({
        name,
        frames: contentLength(active(p)),
        sourceScenes: p.ai?.production?.creator?.scenes.length,
        ms: Math.round(performance.now() - at),
        rssBefore: before,
        rssAfter: process.memoryUsage().rss,
        result
      })
    }
    const target = join(root, 'Analysis48.json')
    if (!existsSync(target)) writeFileSync(target, JSON.stringify(evidence, null, 2), { flag: 'wx' })
  },
  180000
)
run('missing, permissions, manual, disk, split, overlay, audio mix and original preservation', async () => {
  const p = input('Tracking'),
    asset = p.mediaAssets[0].id
  const prepare = (o: Partial<Options>) => {
    const a = context(p, request(p, { mode: 'Manual', asset, rights: true, from: 150, duration: 15, ...o }))
    return { a, c: { ...find(a)[0], status: 'Approved' as const } }
  }
  const { a, c } = prepare({})
  expect(() => build(a, c, '', [asset])).toThrow('missing')
  const denied = prepare({ rights: false })
  expect(() => build(denied.a, denied.c)).toThrow('rights')
  const q = build(a, c)
  await expect(outputCheck(q, root, async () => ({ bavail: 0, bsize: 4096 }))).rejects.toThrow('disk')
  for (const layout of ['Split', 'Inset'] as const) {
    const { a, c } = prepare({ layout })
    const seq = active(build(a, c))
    expect(seq.tracks.find((x) => x.id === 'V2')?.clips).toHaveLength(1)
  }
  for (const fps of rates) {
    const { a, c } = prepare({ fps })
    const out = build(a, c)
    expect(contentLength(active(out))).toBe(Math.round(rate(a.r.options) * 15))
    expect(quality(out).errors).toEqual([])
  }
  const b = input('Offline'),
    a2 = context(b, request(b, { mode: 'Chapter', music: b.mediaAssets[0].id, rights: true }))
  const mix = build(a2, find(a2)[0])
  expect(active(mix).autoMix).toBeDefined()
  expect(active(mix).tracks.find((x) => x.id === 'A2')?.clips.length).toBe(1)
})
