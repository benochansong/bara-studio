import { test, expect } from 'vitest'
import { join, resolve } from 'node:path'
import { mkdtemp, readFile, writeFile, mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { createCanvas } from '@napi-rs/canvas'
import { active, type Project } from '../src/shared/project'
import { insert, usage, snapshot, update, type Preset } from '../src/shared/exchange/timeline'
import { inspectMedia } from '../src/main/media/analysis'
import { prepare } from '../src/main/exchange/decode'
import { SourceWatch } from '../src/main/exchange/watch'
import { decode, encode } from '../src/main/services/files'
import { bind, targets } from '../src/shared/exchange/profiles'
import { start, draft } from '../src/shared/visualPrompt/model'
import { create, actor } from '../src/shared/visualPrompt/profiles'
import { artwork } from './exchangeFixture'
const id = () => crypto.randomUUID()
function fixture(name: string) {
  return resolve('test-output', name.startsWith('BARA_') ? 'Phase50' : 'Phase53', name, name + '.barastudio')
}
const make = () => mkdtemp(resolve('test-output/Project56-'))
for (const [name, preset] of [
  ['Newssue_Economic_Test', 'infographic'],
  ['BARA_BALANCED_GROWTH_QA', 'parallax'],
  ['KidoSong_Multi_Sequence_Test', 'character'],
  ['BARA_CAREER_TOP10_QA', 'sequence']
] as [string, Preset][]) {
  test.skipIf(!existsSync(fixture(name)))(
    'existing sequences • ' + name,
    async () => {
      const root = await make(),
        handle = id()
      const p = decode(await readFile(fixture(name), 'utf8'))
      async function read(second: boolean) {
        const { sheet, png } = await prepare(await artwork(root, second), handle, ['badge', 'figure'])
        const parts = await Promise.all(
          sheet.parts.slice(0, 2).map(async (part) => {
            const file = join(root, id() + '.png')
            await writeFile(file, png.get(part.layerId)!)
            return { part, asset: await inspectMedia(file) }
          })
        )
        return { sheet, parts }
      }
      const a = await read(false)
      const q = insert(p, a.sheet, a.parts, {
        at: 0,
        duration: 180,
        role: preset === 'character' ? 'character' : 'brand',
        placement: 'overlay',
        preset
      })
      if (preset === 'character') {
        const story = decode(await readFile(fixture('BARA_BALANCED_GROWTH_QA'), 'utf8')).ai!.storyboard!
        const book = start({ ...story, projectId: q.id }),
          person = create('Character', ['Mira', '미라'])
        const d = draft(story, id(), id())
        d.link.cast.push(actor(person.id))
        book.profiles.push(person)
        book.docs.push(d)
        q.ai = { v: 1, routes: [], versions: [], visualPrompts: book }
        expect(targets(q, q.canvasLinks![0])[0].clips).toEqual([d.scene + ' / ' + d.shot])
        const bound = bind(q, q.canvasLinks![0], person.id)
        expect(decode(encode(bound)).ai!.visualPrompts!.profiles[0].refs[0].id).toBe(a.parts[0].asset.id)
        expect(bound.ai!.images).toBe(q.ai.images)
        person.locks.push('refs')
        expect(() => bind(q, q.canvasLinks![0], person.id)).toThrow('conflict')
      }
      const b = await read(true),
        next = b.parts[0]
      q.canvasLinks![1].mode = 'locked'
      const link = q.canvasLinks![0]
      q.mediaAssets.push(next.asset)
      const changed = update(q, link, snapshot(b.sheet, next), 'sequence', null)
      const reopened = decode(encode(changed))
      expect(active(reopened).tracks.slice(2)).toEqual(active(p).tracks)
      expect(active(reopened).tracks[0]).toEqual(active(q).tracks[0])
      expect(active(reopened).tracks[1].clips[0].animation).toEqual(active(q).tracks[1].clips[0].animation)
      expect(reopened.canvasLinks!.at(-1)!.current.partHash).toBe(next.part.partHash)
      expect(reopened.sequences.filter((s) => s.id !== p.activeSequenceId)).toEqual(
        p.sequences.filter((s) => s.id !== p.activeSequenceId)
      )
    },
    90000
  )
}
const nested = fixture('Nested_Sequence_Test')
test.skipIf(!existsSync(nested) || !process.env.BARA_LINK_STRESS)(
  '1000 sources, 5000 layer uses, nested sequences and one UHD logo',
  async () => {
    const root = await make()
    const media = join(root, 'Media')
    await mkdir(media)
    const rss = () => Math.round(process.memoryUsage().rss / 1048576)
    const start = rss(),
      handles = new Map<string, string>()
    let p: Project = decode(await readFile(nested, 'utf8'))
    const before = performance.now()
    for (let i = 0; i < 1000; i++) {
      const wide = i === 0
      const c = createCanvas(wide ? 3840 : 64, wide ? 2160 : 48)
      const g = c.getContext('2d')
      g.fillStyle = 'hsl(' + (i % 360) + ',80%,60%)'
      g.fillRect(1, 1, 42 + (i % 15), 27)
      const file = join(root, i + '.png'),
        path = join(media, i + '.png'),
        handle = id()
      handles.set(handle, file)
      await writeFile(file, c.toBuffer('image/png'))
      const { sheet, png } = await prepare(file, handle, ['composite'])
      await writeFile(path, png.get('composite')!)
      const item = { part: sheet.parts[0], asset: await inspectMedia(path) }
      p = insert(p, sheet, [item], {
        at: 0,
        duration: 10,
        role: 'brand',
        placement: 'library',
        preset: 'still'
      })
    }
    const built = performance.now()
    for (const [i, s] of p.sequences.entries()) {
      const num = [2, 2, 1][i]
      for (let n = 0; n < num; n++) {
        const trackId = id()
        const ref = p.canvasLinks![0]
        const { sheet } = await prepare(handles.get(ref.handle!)!, ref.handle!)
        const base = active(
          insert(p, sheet, [{ asset: p.mediaAssets.at(-1000)!, part: sheet.parts[0] }], {
            at: 0,
            duration: 1,
            role: 'brand',
            placement: 'overlay',
            preset: 'still'
          })
        ).tracks[0]
        const clip = base.clips[0]
        if (clip.type !== 'image') throw Error('image expected')
        s.tracks.unshift({
          ...base,
          id: trackId,
          clips: p.canvasLinks!.map((l, j) => ({
            ...clip,
            trackId,
            id: id(),
            assetId: l.current.assetId,
            startFrame: j
          }))
        })
      }
    }
    const file = join(root, 'Links.barastudio')
    await writeFile(file, encode(p))
    const t = performance.now(),
      loaded = decode(await readFile(file, 'utf8')),
      opened = performance.now() - t
    const refs = usage(loaded)
    expect(loaded.canvasLinks!.every((l) => refs.get(l.current.assetId)?.length === 5)).toBe(true)
    const changed = new Set<string>(),
      watch = new SourceWatch((h) => changed.add(h))
    const init = performance.now()
    watch.sync(handles)
    const count = watch.count
    try {
      const files = [...handles.values()]
      const bytes = await readFile(files[220])
      for (const f of files.slice(1, 101)) await writeFile(f, bytes)
      await expect.poll(() => changed.size, { timeout: 30000 }).toBe(100)
    } finally {
      watch.close()
    }
    const result = {
      root,
      links: loaded.canvasLinks!.length,
      layerInstances: 5000,
      sequences: p.sequences.length,
      sourceImportMs: built - before,
      openMs: opened,
      batchChanges: changed.size,
      batchMs: performance.now() - init,
      watchers: count,
      closed: watch.count,
      startRSSMiB: start,
      endRSSMiB: rss()
    }
    await mkdir('reports', { recursive: true })
    await writeFile('reports/canvas-scale.json', JSON.stringify(result, null, 2))
    console.log(result)
    expect(watch.count).toBe(0)
  },
  240000
)
