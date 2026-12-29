import { expect, test } from 'vitest'
import { resolve, join } from 'node:path'
import { readdir, readFile, mkdtemp, mkdir } from 'node:fs/promises'
import { decode } from '../src/main/services/files'
import { type Doc, create, source, empty, book, alpha } from '../src/shared/thumbnail/model'
import { context } from '../src/shared/thumbnail/context'
import { compose } from '../src/shared/thumbnail/compose'
import { settings, scan } from '../src/shared/thumbnail/ipc'
import { register, inspect, findFrames, extract } from '../src/main/thumbnail/frames'
import { put, reopen, serialize } from '../src/main/thumbnail/store'
import { deliver, compare, batch } from '../src/main/thumbnail/export'
import { render } from '../src/main/thumbnail/render'
test.runIf(!!process.env.BARA_PRODUCTION_49)(
  'real artwork and twelve videos through the studio',
  async () => {
    const root = resolve('test-output/Thumbnail49')
    await mkdir(root, { recursive: true })
    const dir = await mkdtemp(join(root, 'Delivery_'))
    console.log(dir)
    const stamps: Record<string, number> = {},
      media = new Map<string, Buffer>()
    let last = performance.now()
    function stamp(name: string) {
      stamps[name] = Math.round(performance.now() - last)
      last = performance.now()
    }
    const factory = resolve(
        'test-output/BARA_IMAGE_38/Generated/Images/d7cb08c72d8f7ab2/Chapter_001/Scene_002/Shot_001/v1_fe4bcfec-7b82-46b5-97d5-42a0f8fc07b9.png'
      ),
      growth = resolve('test-output/Graphics43/Graphics_Growth/Media')
    const pics = await Promise.all(
      [factory, join(growth, (await readdir(growth))[0])].map(async (f) =>
        register(media, await readFile(f), f.split(/[\\/]/).at(-1)!, 'local')
      )
    )
    pics.forEach((a) => (a.permission = 'local'))
    stamp('load')
    const doc = (title: string, series = '', short = false) =>
      empty(
        source.parse({
          title,
          series,
          short,
          rights: true,
          sample: true,
          references: ['BARA Studio · 49 · ' + title]
        })
      )
    const variations = (d: Doc, n = 0) => [0, 1, 2].map((i) => compose(d, [pics[n]], i))
    const input = doc('50대에 새롭게 준비할 수 있는 기술직 TOP 10')
    const career = variations(input),
      growths = variations(doc('작은 습관이 인생을 바꾸는 이유'), 1)
    const education = compose(doc('산업안전기사 기계안전 핵심 개념 정리', '기초 학습 · 1강'), [pics[0]])
    const tech = compose(doc('양자컴퓨팅 산업과 주요 기업의 변화', '기술 분석'), [])
    const ranking = compose(input, [pics[0]], 0, 3)
    const chart = doc('기술 분야 비교', '가상 자료')
    chart.source.numbers = ['82', '60', '48', '36']
    const data = compose(chart, [], 0, 11)
    const offline = compose(doc('오늘의 안전 수칙', '산업 현장'), [pics[0]], 0, 43)
    const cut = doc('수동 윤곽 선택')
    cut.layers = [structuredClone(growths[0].layers.find((l) => l.type === 'image')!)]
    const l = cut.layers[0]
    Object.assign(l, {
      x: 0.5,
      y: 0.5,
      w: 1,
      h: 1,
      alpha: alpha.parse({
        steps: [
          {
            tool: 'polygon',
            size: 0.02,
            tolerance: 0.1,
            remove: false,
            points: [
              [0.071, 0.615],
              [0.072, 0.57],
              [0.094, 0.433],
              [0.133, 0.378],
              [0.202, 0.297],
              [0.208, 0.289],
              [0.195, 0.242],
              [0.192, 0.19],
              [0.2, 0.191],
              [0.195, 0.112],
              [0.205, 0.052],
              [0.229, 0.007],
              [0.32, 0.003],
              [0.355, 0.042],
              [0.371, 0.095],
              [0.362, 0.206],
              [0.369, 0.202],
              [0.36, 0.27],
              [0.34, 0.331],
              [0.384, 0.39],
              [0.422, 0.424],
              [0.448, 0.484],
              [0.465, 0.545],
              [0.472, 0.617]
            ].map(([x, y]) => ({ x, y }))
          }
        ],
        feather: 2
      })
    })
    cut.background = null
    const cover = compose(doc('산업안전기사 핵심', '기초 학습', true), [pics[0]], 0, 93)
    const docs = [...career, ...growths, education, tech, ranking, data, cover, cut, offline]
    const b = book.parse({ ...create(career[0]), assets: pics, documents: docs })
    stamp('compose')
    const sample = await put(dir, 'Thumbnail_Sample_Project.json', serialize(b, media))
    const again = await reopen(sample)
    expect(again.value).toEqual(b)
    stamp('roundtrip')
    const reports = []
    for (const [j, name] of [
      'Career_A',
      'Career_B',
      'Career_C',
      'Motivational_A',
      'Motivational_B',
      'Motivational_C',
      'Education',
      'Technology',
      'Ranking',
      'Data',
      'Shorts_Cover',
      'Transparent_Subject',
      'Offline_Test'
    ].entries()) {
      const d = again.value.documents[j],
        preview = await render(d, again.media, d.width > d.height ? 640 : 360)
      const out = await deliver(
        dir,
        b,
        d,
        again.media,
        settings.parse({ format: j < 3 ? 'jpeg' : 'png' }),
        'Thumbnail_' + name
      )
      expect(out.check?.width).toBe(d.width)
      expect(preview.quality.text.map((v) => v.lines)).toEqual(out.quality.text.map((v) => v.lines))
      if (j === 11) expect(out.check?.alpha).toEqual([0, 255])
      reports.push({ ...out, name, preview: preview.quality.score })
      stamp(name)
    }
    for (const d of career)
      await deliver(join(dir, 'Career_PNG'), b, d, media, settings.parse({}), 'Career_' + d.variant)
    await deliver(join(dir, 'Offline'), b, offline, media, settings.parse({ format: 'jpeg' }), 'Offline_Test')
    const comparison = await compare(dir, career, media, settings.parse({}))
    console.log('artwork', reports.length)
    const shorts = resolve('test-output/Shorts48/Delivery'),
      bin = resolve('resources/ffmpeg/win32-x64'),
      list: Doc[] = [],
      assets = []
    for (const name of (await readdir(shorts)).filter((s) =>
      /^Shorts_(Ranking.*|TOP\d+)\.barastudio$/.test(s)
    )) {
      const p = decode(await readFile(join(shorts, name), 'utf8')),
        s = context(p),
        file = join(shorts, 'Videos', name.replace('.barastudio', '.mp4'))
      console.log('source', name)
      const v = await inspect(join(bin, 'ffprobe.exe'), file),
        ff = join(bin, 'ffmpeg.exe')
      const [best] = await findFrames(ff, file, v, scan.parse({ count: 3 }))
      const f = await extract(ff, file, v, Math.max(0, best.seconds - 0.00005), false)
      const a = await register(media, f.bytes, name, v.revision, v, f.seconds, best.score)
      a.permission = 'local'
      assets.push(a)
      const d = empty({
        ...s,
        video: v.name,
        rights: true,
        short: true,
        series: '기능 시험 · 가상 순위',
        channel: '기술직 순위',
        sample: true
      })
      for (let i = 0; i < 3; i++)
        list.push(compose(d, [a], i, 92, false, undefined, s.title.replace(/\s+·.*/, '').trim()))
      stamp(name)
    }
    expect(list.length).toBe(36)
    const batchBook = book.parse({ ...create(list[0]), documents: list, assets })
    const result = await batch(
      dir,
      batchBook,
      media,
      list.map((d) => d.id),
      settings.parse({})
    )
    expect(result.errors).toEqual([])
    expect(result.files.length).toBe(36)
    stamp('covers')
    await put(dir, 'Shorts_Project.json', serialize(batchBook, media))
    await put(
      dir,
      'Thumbnail_Quality_Report.json',
      JSON.stringify(
        reports.map((v) => [v.name, v.quality]),
        null,
        2
      )
    )
    await put(
      dir,
      'Thumbnail_Export_Report.json',
      JSON.stringify(
        { reports, comparison, result, stamps, maxRSSKiB: process.resourceUsage().maxRSS },
        null,
        2
      )
    )
    console.log('Finished', stamps)
  },
  900000
)

test.runIf(!!process.env.BARA_REOPEN_49)(
  'editable delivery, mask package and original media correspond',
  async () => {
    const folder = resolve('test-output/Thumbnail49', process.env.BARA_REOPEN_49!)
    expect(
      folder.startsWith(resolve('test-output/Thumbnail49') + (process.platform === 'win32' ? '\\' : '/'))
    ).toBe(true)
    const { value, media } = await reopen(join(folder, 'Thumbnail_Sample_Project.json'))
    const shorts = await reopen(join(folder, 'Shorts_Project.json'))
    const manifest = JSON.parse(await readFile(join(folder, 'Thumbnail_Export_Report.json'), 'utf8'))
    expect(value.documents).toHaveLength(13)
    expect(shorts.value.documents).toHaveLength(36)
    expect(shorts.media.size).toBe(12)
    const seen = new Set<string>()
    for (const d of shorts.value.documents) {
      const a = shorts.value.assets.find((a) => a.id === d.sourceMediaId)!
      expect(a.frame).toBe(d.sourceFrame)
      expect(d.layers.some((l) => l.asset === a.id)).toBe(true)
      expect(a.name.replace('.barastudio', '.mp4')).toBe(d.source.video)
      seen.add(d.source.sequenceId)
    }
    expect(seen.size).toBe(12)
    for (const file of manifest.result.files) {
      const { loadImage } = await import('@napi-rs/canvas')
      const image = await loadImage(await readFile(file))
      expect([image.width, image.height]).toEqual([1080, 1920])
    }
    const dir = await mkdtemp(join(folder, 'Exchange_'))
    for (const [name, i] of [
      ['Career', 0],
      ['Mask', 11]
    ] as const) {
      const d = value.documents[i],
        result = await deliver(dir, value, d, media, settings.parse({ format: 'package' }), name)
      const editable = await reopen(join(result.file, '..', 'Editable.json'))
      expect(editable.value.documents[0]).toEqual(d)
      const json = JSON.parse(await readFile(result.file, 'utf8'))
      expect(json.rasterAssets).toHaveLength(d.layers.length)
      if (i === 11) expect(json.masks).toHaveLength(1)
      else expect(json.vectorAssets.length).toBeGreaterThan(0)
    }
    const edited = {
      ...value.documents[0],
      layers: value.documents[0].layers.map((l) =>
        l.role === 'Headline' ? { ...l, text: '50대 기술직' } : l
      )
    }
    const web = await deliver(
      dir,
      value,
      edited,
      media,
      settings.parse({ format: 'webp', lossless: true }),
      'Reopened'
    )
    expect(web.check?.meanRGBError).toBe(0)
    await deliver(dir, value, edited, media, settings.parse({ format: 'svg' }), 'Reopened')
    console.log(dir)
  },
  120000
)
