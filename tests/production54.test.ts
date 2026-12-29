import { test, expect } from 'vitest'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { readFile, writeFile, mkdtemp, copyFile, rename, stat, mkdir } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { decode, encode } from '../src/main/services/files'
import { active, contentLength } from '../src/shared/project'
import { plan, options } from '../src/renderer/src/recovery/plan'
import { defaults, type Save, type Internal } from '../src/shared/recovery/model'
import { execute, fingerprint } from '../src/main/recovery/operations'
import { reusable, type Output } from '../src/main/recovery/artifacts'
import { record, navigate } from '../src/renderer/src/history/core'
import { startHistory, defaults as history } from '../src/renderer/src/history/model'
test('recovery of script and scene, media offline and reconnected, 117 of 150 output references', async () => {
  const home = await mkdtemp(join(tmpdir(), 'production54-'))
  const rows = []
  for (const [phase, id, frames] of [
    ['Phase50', 'BARA_BALANCED_GROWTH_QA', 16860],
    ['Phase53', 'KidoSong_Multi_Sequence_Test', 54360],
    ['Phase50', 'BARA_TECH_DOCUMENTARY_QA', 36000]
  ] as const) {
    const p = decode(await readFile(join('test-output', phase, id, id + '.barastudio'), 'utf8'))
    expect(contentLength(active(p))).toBe(frames)
    const q: Save = {
      kind: 'auto',
      project: p,
      op: 'store',
      settings: defaults,
      changes: {
        full: true,
        state: randomUUID(),
        last: null,
        dirtySequences: [],
        dirtyEntities: [],
        dirtyRanges: [],
        revision: 117
      },
      session: randomUUID()
    }
    const ctx: Internal = {
      q,
      instance: randomUUID(),
      time: Date.now(),
      live: [],
      unclean: [],
      original: '',
      jobs: [],
      allowed: p.mediaAssets.map((a) => a.absolutePath)
    }
    let temp = ''
    if (id.startsWith('Kido')) {
      const source = p.mediaAssets[0]
      temp = join(home, 'video-image.png')
      await copyFile(source.absolutePath, temp)
      p.mediaAssets[0] = { ...source, absolutePath: temp, modifiedAt: (await stat(temp)).mtime.toISOString() }
    }
    const point = await execute(home, ctx)
    expect(point.entry).toBeTruthy()
    const check = () =>
      execute(home, { ...ctx, q: { op: 'verify', open: false, id: point.entry!.id, ko: true } })
    const r = await check()
    expect(r.project).toEqual(p)
    const row = { id, frames, entries: p.mediaAssets.length, report: r.report }
    if (temp) {
      await rename(temp, temp + '.offline')
      expect((await check()).offline).toContain(p.mediaAssets[0].id)
      await rename(temp + '.offline', temp)
      expect((await check()).offline).not.toContain(p.mediaAssets[0].id)
    }
    if (frames === 16860) {
      const edited = structuredClone(p)
      edited.scriptScenes[0].script = '새로운 문장'
      const image = active(edited)
        .tracks.flatMap((t) => t.clips)
        .find((c) => c.type === 'image')!
      image.name = '새 이미지 이름'
      const item = options(p).find((i) => i.kind === 'scene')!
      const fixed = plan(edited, r.project!, item, 'use', 117, 118).next!
      expect(fixed.scriptScenes[0].script).toBe(p.scriptScenes[0].script)
      expect(
        active(fixed)
          .tracks.flatMap((t) => t.clips)
          .find((c) => c.id === image.id)!.name
      ).toBe(image.name)
      const h = record(startHistory(edited), edited, fixed, { type: 'batch', label: 'recovery54' }, history)
      expect(navigate(h, fixed, 0)!.project).toBe(edited)
      expect(decode(encode(fixed)).scriptScenes).toEqual(p.scriptScenes)
    }
    if (frames === 36000) {
      const assets = p.mediaAssets.filter((a) => a.type === 'image').slice(0, 150)
      expect(assets).toHaveLength(150)
      const manifest: Output[] = [],
        requests = new Map<string, string>()
      for (const [index, a] of assets.entries()) {
        const input = 'verified-asset-test-' + index
        requests.set(a.id, input)
        if (index < 117)
          manifest.push({
            id: a.id,
            input,
            path: a.absolutePath,
            checksum: await fingerprint(a.absolutePath)
          })
      }
      const output = join(home, 'interrupted.json')
      await writeFile(output, JSON.stringify(manifest))
      const loaded: Output[] = JSON.parse(await readFile(output, 'utf8'))
      const result = await reusable(requests, loaded, ctx.allowed!)
      expect(result.verified).toHaveLength(117)
      expect(result.review).toHaveLength(33)
      expect(result.review.every((k) => !result.verified.includes(k))).toBe(true)
      loaded[0].input = 'different'
      loaded[1].checksum = 'broken'
      loaded[2].path = 'missing'
      expect((await reusable(requests, loaded, ctx.allowed!)).verified).toHaveLength(114)
      Object.assign(row, { referenceTrial: { verified: 117, review: 33, invalidated: 3, providerCalls: 0 } })
    }
    rows.push(row)
    await mkdir('reports', { recursive: true })
    await writeFile('reports/recovery-production.json', JSON.stringify(rows, null, 2))
  }
}, 600000)
