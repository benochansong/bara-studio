import { expect, test } from 'vitest'
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync, constants } from 'node:fs'
import { resolve, join, basename, dirname } from 'node:path'
import { revision } from '../src/shared/duck/model'
import { validateAudioAutomationPlan } from '../src/shared/duck/plan'
import { cards } from './fixtures/productionCards'
import { inspectMedia } from '../src/main/media/analysis'
import { example } from './examplePipeline'
import { active, contentLength, type Project } from '../src/shared/project'
import { decode, encode, rebase } from '../src/main/services/files'
import { context } from '../src/shared/director/context'
import { plan, save } from '../src/shared/director/plan'
import { defaults } from '../src/shared/director/presets'
import { styles } from '../src/shared/director/model'
import { archive, compile } from '../src/shared/director/compiler'

const parent = 'test-output/Director41',
  source = resolve('test-output/Phase4_Ready')
function load(id: string) {
  return decode(readFileSync(join(source, id, id + '.barastudio'), 'utf8'))
}
const art = resolve(parent, 'Comparison', 'Source')
async function landscape(p: Project) {
  mkdirSync(art, { recursive: true })
  const rows = p.ai!.storyboard!.scenes.map((s) => ({ text: s.title, chapter: 2 }))
  cards(art, false, rows)
  const images = await Promise.all(rows.map((_, i) => inspectMedia(join(art, 'Plate' + i + '.png'))))
  const s = active(p)
  Object.assign(s.settings ?? p.settings, { width: 1920, height: 1080 })
  for (const t of s.tracks) {
    t.clips = t.clips.filter((c) => c.type !== 'text')
    for (const [i, c] of t.clips.entries())
      if (c.type === 'image') {
        const asset = p.mediaAssets.find((m) => m.id === c.assetId)!
        Object.assign(asset, { ...images[i], id: asset.id, folderId: asset.folderId })
        if (i) delete c.camera
      }
  }
  if (s.autoMix) validateAudioAutomationPlan(s.autoMix, s)
  for (const t of s.captions?.tracks ?? []) for (const q of t.cues) delete q.highlight
  s.transitions = []
  if (s.autoMix) s.autoMix = validateAudioAutomationPlan({ ...s.autoMix, sourceRevision: revision(s) }, s)
}
const samples = [
  ['Emotional', 'Balanced_Growth_Production', 6, 16860],
  ['Career', 'Career_Guide_Production', 4, 27000],
  ['Documentary', 'Full_Production_20M', 1, 36000],
  ['Shorts', 'AI_Shorts_60', 9, 1800],
  ['Original', 'AI_Shorts_60', 0, 1800],
  ['Directed', 'AI_Shorts_60', 0, 1800]
] as const
for (const [name, input, style, end] of samples)
  test.runIf(process.env.BARA_DIRECTOR_DEMO === '1')(
    name,
    async () => {
      const pair = name === 'Original' || name === 'Directed',
        id = pair
          ? 'Director_Test_' + name
          : name === 'Documentary'
            ? 'AI_Director_Documentary'
            : 'Direction_' + name,
        root = resolve(parent, pair ? 'Comparison/' + id : id),
        file = join(root, id + '.barastudio'),
        media = join(root, 'Media')
      if (!existsSync(file)) {
        const p = load(input)
        if (pair) await landscape(p)
        p.name = pair ? id : 'BARA STUDIO — AI Director ' + name + ' Demo'
        mkdirSync(media, { recursive: true })
        for (const [i, m] of p.mediaAssets.entries()) {
          expect([join(source, input, 'Media'), art]).toContain(dirname(m.absolutePath))
          const path = join(media, i + '-' + basename(m.absolutePath))
          if (!existsSync(path)) copyFileSync(m.absolutePath, path, constants.COPYFILE_EXCL)
          else expect(readFileSync(m.absolutePath).equals(readFileSync(path))).toBe(true)
          m.absolutePath = path
        }
        const start = performance.now(),
          x = context(p),
          cfg = defaults(styles[style])
        if (pair) {
          cfg.tune[x.rows[0].id] = { lock: true }
          cfg.levels.graphics = 97
          cfg.levels.transition = 75
        }
        const v = save(x, cfg, name),
          d = plan(x, v),
          ms = performance.now() - start
        expect(x.rows.at(-1)?.end).toBe(end)
        expect(x.frames).toBe(name === 'Emotional' ? 16556 : name === 'Career' ? 20419 : end)
        if (name === 'Documentary') expect(d.scenes).toHaveLength(150)
        const ids = d.scenes
          .filter((r) => !r.warnings.includes('missing'))
          .flatMap((r) => r.actions.filter((a) => a.method !== 'review').map((a) => a.id))
        const methods = Object.fromEntries(
          [...new Set(d.actions.map((a) => a.method))].map((k) => [
            k,
            d.actions.filter((a) => a.method === k && ids.includes(a.id)).length
          ])
        )
        console.log(name, d.scenes.length, d.actions.length, ms, methods)
        if (name === 'Directed')
          for (const k of ['graphic', 'caption', 'transition', 'music', 'camera'])
            expect(methods[k], k).toBeGreaterThan(0)
        const selected = { ...v, approved: ids }
        const output =
          name === 'Original'
            ? p
            : name === 'Career' || name === 'Emotional'
              ? archive(p, v)
              : compile(p, selected, ids)
        if (name === 'Documentary') {
          const chapter = d.scenes[0].chapter,
            sub = d.actions.filter(
              (a) => ids.includes(a.id) && d.scenes.find((r) => r.id === a.scene)?.chapter === chapter
            )
          expect(sub.length).toBeGreaterThan(0)
          expect(
            compile(
              p,
              selected,
              sub.map((a) => a.id)
            ).ai?.director?.versions[0].receipt
          ).toHaveLength(sub.length)
        }
        expect(contentLength(active(output))).toBe(x.frames)
        expect(active(output).tracks.find((t) => t.role === 'narration')).toEqual(
          active(p).tracks.find((t) => t.role === 'narration')
        )
        if (active(p).autoMix) {
          expect(active(output).autoMix).toEqual({
            ...active(p).autoMix,
            sourceRevision: revision(active(output))
          })
          validateAudioAutomationPlan(active(output).autoMix!, active(output))
        }
        if (pair)
          expect(active(output).tracks.find((t) => t.clips[0]?.type === 'image')?.clips[0]).toEqual(
            active(p).tracks.find((t) => t.clips[0]?.type === 'image')?.clips[0]
          )
        const data = encode(rebase(output, file))
        expect(decode(data).name).toBe(p.name)
        writeFileSync(join(root, 'Plan.json'), JSON.stringify({ ms, methods, plan: d }, null, 2), {
          flag: 'wx'
        })
        writeFileSync(file, data, { flag: 'wx' })
      }
      if (name === 'Career' || name === 'Emotional') return
      await example(
        id,
        () => {},
        [
          [
            id,
            {
              width: name === 'Shorts' ? 1080 : 1920,
              height: name === 'Shorts' ? 1920 : 1080,
              fps: '30',
              crf: 19,
              speed: 'veryfast'
            },
            end
          ]
        ],
        false,
        undefined,
        pair ? parent + '/Comparison' : parent
      )
    },
    7200000
  )
