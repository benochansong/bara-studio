import { test, expect } from 'vitest'
import { readFile, writeFile, mkdtemp, mkdir } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { atomic, rebase, readProject, bounded, encode, decode } from '../src/main/services/files'
import { active, contentLength, newProject } from '../src/shared/project'
import { stress, captions } from './fixture53'
import { directory } from '../src/renderer/src/timeline/viewport'
import { batch } from '../src/renderer/src/large/catalog'
import { inspectMedia } from '../src/main/media/analysis'
import { makeSequence } from '../src/renderer/src/timeline/commands'
import { compound, nest } from '../src/renderer/src/large/sequences'
const base = resolve('qa-results/integration')
const projects = [
  'Phase53/Nested_Sequence_Test/Nested_Sequence_Test',
  'Phase50/BARA_CAREER_TOP10_QA/BARA_CAREER_TOP10_QA',
  'Package58-Iqf4Eg/편집 검증',
  'Studio57-FKKpUO/Kinetic'
]
test.each(projects)(
  'preserve all decoded fields and original file in %s',
  async (source) => {
    await mkdir(base, { recursive: true })
    const root = await mkdtemp(join(base, 'IO-'))
    const src = resolve('test-output', source + '.barastudio')
    const original = await bounded(src)
    const p = decode(original)
    if (source.startsWith('Package')) expect(p.canvasLinks).toHaveLength(2)
    if (source.startsWith('Studio')) expect(p.sceneLibrary).toHaveLength(1)
    if (source.startsWith('Phase50')) expect(p.ai?.production).toBeTruthy()
    if (source.startsWith('Phase53')) expect(p.sequences.length).toBeGreaterThan(2)
    const file = join(root, '복사본 01 + (#검증) & Edit.barastudio')
    const copy = rebase({ ...p, name: '저장 검증' }, file)
    await atomic(file, encode(copy), decode, false)
    const saved = await bounded(file)
    expect(decode(saved)).toEqual(copy)
    const loaded = await readProject(file)
    expect(loaded.project).toEqual(copy)
    expect(loaded.offline).toEqual([])
    await expect(atomic(file, 'broken', decode, true)).rejects.toThrow()
    await expect(atomic(file, encode(p), decode, false)).rejects.toThrow()
    expect(await bounded(file)).toBe(saved)
    expect(await bounded(src)).toBe(original)
  },
  120000
)
test('four project sizes and UTF-8 text in native project files', async () => {
  await mkdir(base, { recursive: true })
  const folder = await mkdtemp(join(base, 'Levels-'))
  const source = await inspectMedia(resolve('tests/fixtures/alpha.png'))
  const rows = []
  for (const [seconds, n, images, cues, keys] of [
    [60, 20, 10, 20, 0],
    [900, 300, 150, 500, 0],
    [3600, 2000, 1000, 1000, 20000],
    [10800, 10000, 0, 10000, 100000]
  ]) {
    const time = performance.now()
    let p = stress([n, Math.min(10, n), cues, keys])
    const s = active(p),
      end = seconds * 30
    s.markers = s.markers.filter((m) => m.frame < end)
    const labels = [
      'BARA STUDIO 영상 편집 테스트',
      '균형잡힌 성장',
      '뉴슈 Newssue 경제 이야기',
      '2026년 12월 28일',
      '대한민국 산업안전 교육 영상'
    ]
    captions(s, cues, end)
    labels.forEach((label, i) => {
      s.captions!.tracks[0].cues[i].text = label
    })
    // The structural image entries share a tiny decoded asset; this is not an I/O throughput benchmark.
    p.mediaAssets = Array.from({ length: images }, (_, i) => ({
      ...source,
      id: 'image-' + i,
      name: 'Photo ' + i
    }))
    let count = 0
    for (const t of s.tracks) {
      t.clips = t.clips.map((c, i) => {
        const duration = end / t.clips.length
        c.startFrame = i * duration
        c.durationFrames = c.sourceOutFrame = duration
        if (!keys) delete c.animation
        if (c.animation)
          for (const channel of c.animation.channels)
            channel.keys.forEach((k, j) => (k.frame = Math.floor((j * duration) / channel.keys.length)))
        if (count >= images) return c
        const image = p.mediaAssets[count++]
        return { ...c, type: 'image' as const, assetId: image.id, name: image.name, text: undefined }
      })
    }
    s.tracks.push(...active(newProject()).tracks.filter((t) => t.kind === 'audio'))
    if (n === 10000) {
      p = compound(p, [s.tracks[0].clips[0].id, s.tracks[0].clips[1].id], 'First pair')
      const top = makeSequence('Parent', p.settings, 1, 2)
      p = nest({ ...p, sequences: [...p.sequences, top], activeSequenceId: top.id }, active(p).id, 0)
    }
    const built = performance.now()
    const path = join(folder, n + '.barastudio')
    const data = encode(p)
    await atomic(path, data, decode, false)
    const saved = performance.now()
    const q = decode(await bounded(path))
    const opened = performance.now()
    const d = directory(active(q))
    expect(d.items).toHaveLength(n)
    expect(d.items.reduce((sum, c) => sum + (c.animation?.channels[0]?.keys.length ?? 0), 0)).toBe(keys)
    const sourceProject = { ...q, activeSequenceId: s.id }
    if (n === 10000) expect(() => batch(q, [d.items[0].id], { labelColor: '#d19807' })).toThrow('trackLocked')
    const selected = active(sourceProject)
      .tracks.filter((t) => !t.locked)
      .flatMap((t) => t.clips)
      .slice(0, Math.min(n, 100))
    const changed = batch(
      sourceProject,
      selected.map((c) => c.id),
      { labelColor: '#d19807' }
    )
    const finish = performance.now()
    expect(changed).not.toBe(sourceProject)
    expect(contentLength(active(q))).toBe(end)
    const row = {
      seconds,
      n,
      images,
      cues,
      keys,
      activeClips: d.items.length,
      sequences: q.sequences.length,
      bytes: Buffer.byteLength(data),
      buildMs: built - time,
      saveMs: saved - built,
      openMs: opened - saved,
      selectAndEditMs: finish - opened,
      rss: process.memoryUsage().rss
    }
    rows.push(row)
    await writeFile(join(folder, 'levels.json'), JSON.stringify(rows, null, 2))
    expect(row.rss).toBeLessThan(4000 * 1024 * 1024)
    expect(await readFile(path, 'utf8')).toBe(data)
  }
}, 300000)
