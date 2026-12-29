import { active } from '../src/shared/project'
import { bridge, commit } from '../src/renderer/src/storyboard/bridge'
import { review } from '../src/shared/storyboard/requirements'
import { validate } from '../src/shared/storyboard/validate'
import { output, restore } from '../src/shared/storyboard/files'
import { encode } from '../src/main/services/files'
import { enhance } from '../src/shared/storyboard/ai'
import { engine, req } from './fixtures/ai'
import { Ollama } from '../src/main/ai/ollama/provider'
import { example } from './examplePipeline'
import { readFile, mkdir, writeFile, copyFile } from 'node:fs/promises'
import { test, expect } from 'vitest'
import { decode } from '../src/main/services/files'
import { analyze } from '../src/shared/storyboard/source'
import { generate } from '../src/shared/storyboard/generate'
import { board, defaults } from '../src/shared/storyboard/model'
const dir = 'test-output/Storyboard36/'
test('production', async () => {
  await mkdir(dir, { recursive: true })
  for (const [name, style, target] of [
    ['A', 'Career', 900],
    ['B', 'Documentary', 1200],
    ['C', 'Growth', 562]
  ] as const) {
    let p = decode(await readFile('test-output/Script34-production/' + name + '.barastudio', 'utf8'))
    const k = defaults(style, target, 'ko'),
      d = p.ai!.writer!.draft
    p.name =
      'BARA STUDIO — ' +
      (name === 'A'
        ? 'Career Storyboard Demo'
        : name === 'B'
          ? 'Technology Storyboard Demo'
          : 'Balanced Growth Storyboard')
    if (name === 'A') {
      k.avg = 7.6
      k.max = 10
      d.chapters[0].paragraphs.push(...d.chapters.splice(1, 1)[0].paragraphs)
      d.chapters[0].title = '오프닝'
      d.chapters.at(-2)!.title = '전체 비교'
      d.title = '40대 이후 준비할 수 있는 기술 분야 5가지'
    }
    if (name === 'B') d.title = '미래를 변화시키는 5가지 산업 기술'
    if (name !== 'C') {
      const source = decode(await readFile('test-output/Research35/' + name + '.barastudio', 'utf8')).ai!
        .research!.studies[0]
      source.projectId = p.id
      source.evidence = []
      source.notes = []
      source.answers = []
      p.ai!.research = { v: 1, studies: [source] }
      for (const c of d.chapters) {
        const sources = source.sources.filter((src) =>
          name === 'A'
            ? src.title.startsWith(c.title.slice(0, 2)) ||
              (c.title.startsWith('배관') && src.title.includes('용접'))
            : c.title === '양자컴퓨팅'
        )
        if (sources.length) c.paragraphs[0].sentences[0].sources = sources.map((s) => s.id)
      }
    }
    const a = analyze(p, k),
      b = generate(p, k, a)
    if (name === 'C')
      Object.assign(b.profile, {
        characters: '주인공 한 명 · 40대 중반 남성, 짧은 검은 머리와 둥근 안경',
        clothes: '베이지색 셔츠와 남색 바지',
        locations: '따뜻한 작은 거실과 사무실'
      })
    p.ai!.storyboard = b
    const r = review(p, b),
      v = validate(p, b, r),
      f = output(p, b, r, 'JSON', 'Storyboard')
    expect(restore(f.text)).toEqual(b)
    expect(
      v.issues.some((x) => ['unassigned', 'duplicate', 'stale', 'timing', 'gap', 'overlap'].includes(x.code))
    ).toBe(false)
    const proposal = bridge(p, b, { mode: 'Markers Only' })
    if (name === 'B') {
      p = commit(p, proposal)
      expect(active(p).markers.length).toBe(b.scenes.length)
    }
    const data = encode(p)
    await writeFile(dir + name + '.barastudio', data)
    await writeFile(dir + name + '.json', f.text)
    expect(decode(data).ai!.storyboard).toEqual(b)
    console.log(
      JSON.stringify({
        name,
        counts: r.statistics,
        types: [...r.types],
        voice: a.natural,
        warnings: b.warnings,
        size: Buffer.byteLength(data),
        references: b.lines.filter((l) => l.sources.length).length,
        required: b.scenes.filter((s) => s.footage === 'Required').length,
        motion: b.scenes.filter((s) => s.shots[0].motion !== 'Static').length
      })
    )
    expect(b.scenes.length).toBeGreaterThanOrEqual(name === 'C' ? 60 : 100)
    expect(b.scenes.length).toBeLessThanOrEqual(name === 'A' ? 150 : name === 'C' ? 100 : 200)

    expect(board.parse(b).total).toBe(target * 30)
  }
})

test.runIf(process.env.BARA_LOCAL_TEST)(
  'real Ollama',
  async () => {
    await mkdir(dir, { recursive: true })
    const { e, j } = await engine()
    try {
      e.registry.remove('fixture')
      e.registry.register(new Ollama(() => 11434))
      await e.registry.refresh(j.data.settings, new AbortController().signal)
      const p = decode(await readFile('test-output/Script34-production/B.barastudio', 'utf8')),
        k = defaults('Documentary', 1200, 'ko'),
        a = analyze(p, k)
      const lines = await enhance(
        a.lines.slice(0, 3),
        'ko',
        'ollama/qwen3:4b',
        async (q) => {
          const r = req(),
            o = await e.run({
              ...r,
              ...q,
              model: { provider: 'ollama', model: 'qwen3:4b' },
              policy: 'refresh',
              options: { ...r.options, stream: false, temperature: 0.1, language: 'ko', timeout: 360 }
            })
          expect(o.status, o.error).toBe('completed')
          return o.text!
        },
        () => false,
        () => {}
      )
      console.log(lines.map((v) => v.hint))
      await writeFile(dir + 'B-ollama.json', JSON.stringify(lines, null, 2))
      expect(generate(p, k, { ...a, lines: [...lines, ...a.lines.slice(3)] }).scenes[0].title).toBe(
        lines[0].hint?.title
      )
    } finally {
      e.close()
    }
  },
  420000
)
import { readFileSync } from 'node:fs'
test('render approved sample', async () => {
  const id = 'BARA_STORY_36',
    folder = 'test-output/' + id + '/Media/'
  await mkdir(folder, { recursive: true })
  await copyFile('test-output/Production_Demo_20M/Media/Motion1.mp4', folder + 'Motion1.mp4')
  await example(
    id,
    () => {},
    [['Technology36', { width: 1280, height: 720 }, 120]],
    false,
    (p) => {
      const b = decode(readFileSync(dir + 'B.barastudio', 'utf8')).ai!.storyboard!
      const k = { ...defaults('Documentary', 4, 'ko'), input: 'Direct' as const, mode: 'Chapter' as const }
      const doc = generate(p, k, analyze(p, k, b.lines[0].text))
      doc.scenes[0].title = '미래를 변화시키는 5가지 산업 기술'
      const h = doc.scenes[0].shots[0]
      h.review = 'Approved'
      h.asset = p.mediaAssets[0].id
      h.graphic = 'Main Title'
      p.ai = { v: 1, routes: [], versions: [], storyboard: doc }
      return commit(p, bridge(p, doc, { mode: 'Add Selection', ids: [doc.scenes[0].id], graphics: true }))
    }
  )
}, 300000)
