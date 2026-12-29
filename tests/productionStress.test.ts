import { test, expect } from 'vitest'
import { mkdir, mkdtemp, writeFile, readFile, cp } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { active, newProject } from '../src/shared/project'
import { defaults } from '../src/shared/production/model'
import { configure } from '../src/shared/production/prepare'
import { chapter, paragraph } from '../src/shared/script/chapters'
import { generate } from '../src/shared/storyboard/generate'
import { analyze } from '../src/shared/storyboard/source'
import { defaults as settings } from '../src/shared/storyboard/model'
import { emptyBook, makeCue } from '../src/shared/subtitles/model'
import type { Word } from '../src/shared/speech/model'
import { assess, snapshot } from '../src/shared/production/pipeline'
import { readProject, encode, decode } from '../src/main/services/files'
import { bundle } from '../src/main/production/bundle'
import { added, clips } from './unit/historyFixture'
const root = resolve('test-output/ProductionStress')
test('collect, relocate, restore and edit approved local fixtures', async () => {
  await mkdir(root, { recursive: true })
  const p = snapshot(configure(structuredClone(added), defaults(0, '복구')), [])
  const result = await bundle(
    root,
    { op: 'production', action: 'package', include: ['Project', 'Media', 'Reports'], project: p, ko: true },
    {
      source: async (id) => {
        const asset = p.mediaAssets.find((x) => x.id === id)!
        return { asset, path: asset.absolutePath, revision: 'fixture' }
      }
    },
    []
  )
  expect(result.skipped).toBe(0)
  const copy = await mkdtemp(join(root, 'relocated-'))
  await cp(result.folder, copy, { recursive: true })
  const file = join(copy, 'Project', 'Project.barastudio')
  const { project, offline } = await readProject(file)
  expect(offline).toEqual([])
  expect(project.mediaAssets.every((a) => a.absolutePath.startsWith(join(copy, 'Project', 'Media')))).toBe(
    true
  )
  expect(project.ai?.production?.id).toBe(p.ai.production.id)
  expect(clips(project)).toEqual(clips(p))
  clips(project)[0].name = '이동 후 편집'
  expect(clips(decode(encode(project)))[0].name).toBe('이동 후 편집')
  expect(await readFile(file, 'utf8')).not.toMatch(/apiKey|accessToken|\.bin"|\.onnx"/)
})
test.each([
  [1200, 150, 2, 500, 1000],
  [3600, 1000, 3, 5000, 5000]
])(
  'production metadata load %d seconds',
  async (target, n, per, refs, cues) => {
    const p = configure(newProject('Load'), { ...defaults(0, '공정'), target })
    const d = p.ai.writer!.draft
    for (let i = 0; i < n; i++) {
      if (i % 50 === 0) d.chapters.push(chapter('Chapter ' + i))
      d.chapters.at(-1)!.paragraphs.push(paragraph('작업 순서를 확인합니다 ' + i + '.', d.settings))
    }
    const k = { ...settings('Industrial', target, 'ko'), mode: 'Fixed' as const, count: n, min: 1, max: 10 }
    const stamp = () => performance.now()
    const start = stamp(),
      a = analyze(p, k),
      analysis = stamp()
    const b = generate(p, k, a),
      split = stamp()
    expect(b.scenes).toHaveLength(n)
    for (const s of b.scenes) {
      const unit = Math.floor((s.end - s.start) / per)
      s.shots = Array.from({ length: per }, (_, j) => ({
        ...s.shots[0],
        id: crypto.randomUUID(),
        frames: j === per - 1 ? s.end - s.start - unit * j : unit
      }))
    }
    p.ai.storyboard = b
    const seq = active(p)
    seq.captions = emptyBook(seq)
    const t = seq.captions.tracks[0],
      pos = (i: number) => Math.floor((i * b.total) / cues)
    t.cues = Array.from({ length: cues }, (_, i) => makeCue(t.id, '검증 ' + i, pos(i), pos(i + 1)))
    p.mediaAssets = Array.from({ length: refs }, (_, i) => ({
      ...added.mediaAssets[1],
      name: 'fixture ' + i,
      id: crypto.randomUUID()
    }))
    const words: Word[] = Array.from({ length: cues * 10 }, (_, i) => ({
      start: (i * target) / cues / 10,
      end: ((i + 1) * target) / cues / 10,
      text: '절차'
    }))
    const v = seq.tracks.find((t) => t.id === 'V1')!
    v.clips = b.scenes.map((s, i) => ({
      ...clips(added)[0],
      id: crypto.randomUUID(),
      type: 'image',
      trackId: v.id,
      assetId: p.mediaAssets[i].id,
      startFrame: s.start,
      durationFrames: s.end - s.start,
      sourceOutFrame: s.end - s.start,
      keyframes: Array.from({ length: 20 }, (_, j) => ({ property: 'x', frame: j, value: j }))
    }))
    const index = stamp(),
      lookup = p.mediaAssets.slice(-n).flatMap((a) => Array<string>(per).fill(a.id))
    const linear = lookup.filter((id) => p.mediaAssets.some((a) => a.id === id)),
      mid = stamp()
    const known = new Set(p.mediaAssets.map((a) => a.id)),
      keyed = lookup.filter((id) => known.has(id)),
      end = stamp()
    expect(linear).toEqual(keyed)
    expect(words.at(-1)?.end).toBe(target)
    const check = stamp(),
      quality = assess(p),
      checked = stamp()
    expect(quality.q.actual).toBe(b.total)
    expect(b.total).toEqual(target * 30)
    await mkdir(root, { recursive: true })
    const dir = await mkdtemp(join(root, 'load-')),
      path = join(dir, 'fixture.json')
    const save = stamp(),
      data = encode(p)
    await writeFile(path, data, { flag: 'wx' })
    const open = stamp(),
      q = decode(await readFile(path, 'utf8')),
      done = stamp()
    expect(q.ai?.storyboard?.scenes.flatMap((s) => s.shots)).toHaveLength(n * per)
    expect(active(q).captions?.tracks[0].cues).toHaveLength(cues)
    console.log({
      target,
      n,
      refs,
      cues,
      words: words.length,
      analysis: analysis - start,
      split: split - analysis,
      linear: mid - index,
      indexed: end - mid,
      assess: checked - check,
      save: open - save,
      open: done - open,
      bytes: Buffer.byteLength(data),
      rss: process.resourceUsage().maxRSS
    })
  },
  90000
)
