import fs from 'node:fs/promises'
import { test, expect, vi } from 'vitest'
import { createCanvas } from '@napi-rs/canvas'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import {
  make,
  empty,
  source,
  document,
  create,
  alpha,
  uid,
  effects,
  type Doc
} from '../../src/shared/thumbnail/model'
import { templates, copy, backgroundPrompt } from '../../src/shared/thumbnail/catalog'
import { compose } from '../../src/shared/thumbnail/compose'
import {
  group,
  align,
  snap,
  record,
  travel,
  history,
  clone,
  subtree,
  colorize,
  locked
} from '../../src/shared/thumbnail/editing'
import { command, settings } from '../../src/shared/thumbnail/ipc'
import { render, release } from '../../src/main/thumbnail/render'
import { register, validate } from '../../src/main/thumbnail/frames'
import { compare, deliver, batch } from '../../src/main/thumbnail/export'
import { reopen, put, serialize } from '../../src/main/thumbnail/store'
const doc = () => ({
  ...empty(source.parse({ title: '산업안전기사와 직업 TOP 10', series: '학습 자료', rights: true })),
  width: 640,
  height: 360
})
const out = () => mkdtemp(join(tmpdir(), '썸네일 테스트 '))
const media = new Map<string, Buffer>()
test('document rejects unknown properties, invalid crop, cycles and excessive dimensions', () => {
  const g = make('group')
  g.parent = g.id
  for (const patch of [
    { unknown: 3 },
    { layers: [g] },
    { layers: [make('text', { crop: { x: 1, y: 0, w: 1, h: 1 } })] },
    { width: 8192, height: 8192 }
  ]) {
    expect(document.safeParse({ ...doc(), ...patch }).success).toBe(false)
  }
  expect(command.safeParse({ op: 'asset', path: 'C:/x' }).success).toBe(false)
  expect(command.safeParse({ op: 'frame', id: uid(), seconds: -1 }).success).toBe(false)
})
test('100 bilingual recipes actually parse and rasterize with replaceable photos', async () => {
  const a = await register(media, createCanvas(80, 64).toBuffer('image/png'), 'image', 'r')
  const geometry = new Set<string>()
  for (const t of templates) {
    const d = compose({ ...doc(), ...(t.ratio === '9:16' ? { width: 360, height: 640 } : {}) }, [a], 0, t.id)
    expect(t.ko).toMatch(/[가-힣]/)
    expect(d.layers.some((v) => v.asset === a.id)).toBe(true)
    expect(d.layers.some((v) => v.role === 'Headline')).toBe(true)
    expect((await render(d, media, 160)).quality.status).not.toBe('Error')
    geometry.add(JSON.stringify(d.layers.map(({ x, y, w, h, type }) => [x, y, w, h, type])))
  }
  console.log('geometries', geometry.size)
  expect(templates).toHaveLength(100)
  expect(geometry.size).toBe(100)
}, 60000)
test('Korean copy, units, no invented returns, image prompt excludes letters', () => {
  const s = doc().source
  expect(copy(s).length).toBeGreaterThanOrEqual(5)
  expect(
    copy(s)
      .map((x) => x.main)
      .join('')
  ).not.toMatch(/연봉|수익률/)
  expect(copy({ ...s, title: '무조건 100% 성공' }).every((x) => !x.main.includes('무조건'))).toBe(true)
  expect(backgroundPrompt(s, 'helmet', 'left').negative).toContain('letters')
})
test('independent variants, locks, multi-selection group and snapshots', () => {
  const a = compose(doc(), []),
    b = compose(doc(), [], 1)
  const l = a.layers[0]
  l.locked = true
  l.x = 0.36
  expect(b.layers[0].x).not.toBe(0.36)
  expect(compose(a, []).layers.some((x) => x.id === l.id && x.x === 0.36)).toBe(true)
  expect(colorize(a, b.brand).layers[0]).toEqual(l)
  const rows = group(
      a.layers,
      a.layers.map((l) => l.id)
    ),
    parent = rows.at(-1)!
  expect(rows[0].parent).toBeUndefined()
  parent.locked = true
  expect(locked(rows[1], rows)).toBe(true)
  const fresh = clone(subtree(rows, [parent.id]))
  expect(fresh[0].parent).toBe(fresh.at(-1)?.id)
  expect(snap(0.504, 0.2, [0.5], 0.01).value).toBe(0.5)
  const h = history(),
    start = create(a),
    end = create(b)
  record(h, start, 'type')
  record(h, end, 'type')
  expect(travel(h, end)).toEqual(start)
  expect(travel(h, start, false)).toEqual(end)
})
test('wand, contraction, outline, invert, restoration and composite alpha', async () => {
  const d: Doc = doc()
  d.background = null
  const l = make('shape', { w: 0.8, h: 0.8, shape: 'Rectangle' })
  const g = make('group', { w: 1, h: 1 })
  l.parent = g.id
  const step = {
    tool: 'ellipse',
    points: [
      { x: 0.23, y: 0.2 },
      { x: 0.77, y: 0.8 }
    ],
    size: 0.08,
    tolerance: 0.1,
    remove: false
  }
  g.alpha = alpha.parse({ steps: [step], expand: -2, feather: 1, holes: true })
  g.strokeWidth = 5
  g.stroke = '#ffffff'
  d.layers = [l, g]
  const data = async (x: number) =>
    (await render(d, media)).canvas.getContext('2d').getImageData(x, 180, 1, 1).data[3]
  expect(await data(320)).toBe(255)
  expect(await data(30)).toBe(0)
  g.alpha.invert = true
  expect(await data(320)).toBe(0)
  g.alpha = alpha.parse({ steps: [{ ...step, tool: 'wand', points: [{ x: 0.5, y: 0.5 }], remove: true }] })
  expect(await data(320)).toBe(0)
  g.alpha.steps.push({ ...g.alpha.steps[0], tool: 'restore', remove: false })
  expect(await data(320)).toBeGreaterThan(0)
})
test('Korean mixed graphemes, all text styles, contrast and missing font fallback', async () => {
  const d = doc()
  for (const e of effects) {
    d.layers = [
      make('text', {
        font: 'unknown-font-for-test',
        textStyle: e,
        fontSize: 110,
        w: 0.95,
        h: 0.9,
        text: '산업안전기사의 핵심과 실습\nAI · 영상 2026년 👩‍🔧',
        fill: '#ffffff'
      })
    ]
    const r = await render(d, media, 320)
    expect(r.quality.text[0].size).toBeLessThan(110)
    expect(r.quality.text[0].lines.join('')).toContain('👩‍🔧')
    expect(r.quality.findings.some((f) => f.code === 'font')).toBe(true)
    expect(r.quality.findings.some((f) => f.code === 'claim')).toBe(true)
  }
}, 30000)
test('103 layers, gradient, transform, protected source and masked group', async () => {
  const d = doc(),
    g = make('group', {
      w: 1,
      h: 1,
      rotation: 16,
      alpha: alpha.parse({
        steps: [
          {
            tool: 'rect',
            size: 0.01,
            tolerance: 0.2,
            remove: false,
            points: [
              { x: 0.1, y: 0.1 },
              { x: 0.9, y: 0.9 }
            ]
          }
        ]
      })
    })
  d.layers = [
    g,
    ...Array.from({ length: 102 }, (_, i) =>
      make('shape', {
        parent: g.id,
        gradient: '#ffffff',
        x: (i % 10) / 10,
        y: Math.floor(i / 10) / 11,
        w: 0.08,
        h: 0.09
      })
    )
  ]
  const r = await render(document.parse(d), media)
  expect(r.canvas.width).toBe(640)
})
test('no overwrite, package, transparent PNG, missing media, restricted originals, malformed files', async () => {
  const dir = await out(),
    d = doc(),
    a = await register(media, createCanvas(160, 90).toBuffer('image/png'), 'one', 'r')
  d.layers = [make('image', { asset: a.id }), make('text', { text: '가나다', w: 0.7, h: 0.25 })]
  const b = { ...create(d), assets: [a] }
  const json = serialize(b, media)
  expect((await reopen(await put(dir, '저장.json', json))).media.size).toBe(0)
  a.permission = 'local'
  const path = await put(dir, '저장.json', serialize(b, media))
  expect(path).toContain('_02')
  const check = await reopen(path)
  expect(check.value).toEqual(b)
  expect((await render(d, new Map())).quality.status).toBe('Error')
  const r = await deliver(dir, b, d, media, settings.parse({ format: 'package' }), 'Layers')
  expect(JSON.parse(await readFile(r.file, 'utf8')).layers).toHaveLength(2)
  expect(
    (await deliver(dir, b, d, media, settings.parse({ format: 'transparent' }), 'alpha')).check?.alpha
  ).toEqual([0, 255])
  expect(
    (await deliver(dir, b, d, media, settings.parse({ format: 'webp', width: 320 }), 'web')).check?.width
  ).toBe(320)
  expect(
    (await deliver(dir, b, d, media, settings.parse({ format: 'jpeg', targetKB: 1 }), 'web')).check?.overLimit
  ).toBe(true)
  expect((await compare(dir, [d, d, d], media, settings.parse({}))).width).toBe(1728)
  await writeFile(join(dir, 'broken.json'), '{')
  await expect(reopen(join(dir, 'broken.json'))).rejects.toThrow()
  expect(() => validate(Buffer.from('bad'))).toThrow()
  expect((await reopen(path)).value).toEqual(b)
})
test('batch isolates failures and checkpoints completed documents', async () => {
  const dir = await out(),
    d = doc(),
    bad = { ...doc(), layers: [make('image', { asset: uid() })] }
  d.layers = [make('text', { text: '유지' })]
  const result = await batch(
    dir,
    { ...create(d), documents: [bad, d] },
    media,
    [bad.id, d.id],
    settings.parse({})
  )
  expect(result.errors.length).toBe(1)
  expect(result.files.length).toBe(1)
  expect(
    JSON.parse(await readFile(join(result.path, '06_Reports', 'Checkpoint.json'), 'utf8')).reports
  ).toHaveLength(1)
  release()
})

test('4K and 8K source downsampling without mutating original pixels', async () => {
  for (const width of [3840, 7680]) {
    const base = doc(),
      height = (width * 9) / 16
    base.layers = [make('shape', { x: 0.35, y: 0.45, w: 0.25, h: 0.32, shape: 'Ellipse', fill: '#dd0022' })]
    const c = await render({ ...base, width, height }, media)
    const bytes = await c.canvas.encode('png', { compressionLevel: 1 })
    const a = await register(media, bytes, 'source.png', '1')
    expect(a.width).toBe(width)
    const edit = make('image', {
      asset: a.id,
      w: 1,
      h: 1,
      correction: { ...base.layers[0].correction, warmth: 0.6 },
      crop: { x: 0.1, y: 0.05, w: 0.8, h: 0.9 }
    })
    const proxy = await render({ ...base, layers: [edit] }, media, 320)
    expect(proxy.canvas.height).toBe(180)
    expect(media.get(a.id)).toEqual(bytes)
    release()
  }
}, 60000)
test('EXIF orientation 6, actual WebP lossless and raw image validation', async () => {
  const base = doc()
  base.layers = [make('text', { w: 0.78, h: 0.75, text: '회전과 방향' })]
  const c = (await render(base, media)).canvas
  const jpg = await c.encode('jpeg', 90)
  const app1 = Buffer.from('ffe100224578696600004d4d002a00000008000101120003000000010006000000000000', 'hex')
  const a = await register(
    media,
    Buffer.concat([jpg.subarray(0, 2), app1, jpg.subarray(2)]),
    'rotate.jpg',
    'r'
  )
  expect([a.width, a.height]).toEqual([360, 640])
  const row = await deliver(
    await out(),
    create(base),
    base,
    media,
    settings.parse({ format: 'webp', lossless: true }),
    'sample'
  )
  expect(row.check?.meanRGBError).toBe(0)
})
test('allow role-specific subject masks without obstructing a new headline', async () => {
  const b = doc(),
    pic = await register(media, createCanvas(20, 20).toBuffer('image/png'), 'manual', 'r')
  const l = make('image', {
    asset: pic.id,
    role: 'Media',
    modified: true,
    alpha: alpha.parse({ invert: true })
  })
  const d = compose({ ...b, layers: [l] }, [pic])
  expect(d.layers.find((x) => x.asset === pic.id)?.alpha.invert).toBe(true)
  expect(d.layers.at(-1)?.type).toBe('text')
})

test('simulated ENOSPC and cancellation preserve the last complete checkpoint', async () => {
  const dir = await out(),
    file = await put(dir, 'Recovery.json', 'first', true)
  const failure = vi
    .spyOn(fs, 'writeFile')
    .mockRejectedValueOnce(Object.assign(Error('storage'), { code: 'ENOSPC' }))
  try {
    await expect(put(dir, 'Recovery.json', 'second', true)).rejects.toMatchObject({ code: 'ENOSPC' })
  } finally {
    failure.mockRestore()
  }
  expect(await readFile(file, 'utf8')).toBe('first')
  const d = doc(),
    ctl = new AbortController()
  ctl.abort()
  const r = await batch(dir, create(d), media, [d.id], settings.parse({}), ctl.signal)
  expect(r.files).toHaveLength(0)
  expect(r.errors).toContain('stop')
})
test('editable vector and alpha package, matching widths and spacing', async () => {
  const d = doc(),
    a = make('shape', { w: 0.24 }),
    b = make('shape', { w: 0.32 }),
    ids = [a.id, b.id]
  d.layers = align(align([a, b], ids, 'Width'), ids, 'Space X')
  expect(d.layers.map((l) => l.w)).toEqual([0.24, 0.24])
  expect(d.layers[1].x).toBeCloseTo(0.88)
  const r = await deliver(await out(), create(d), d, media, settings.parse({ format: 'package' }), 'Artwork')
  expect(JSON.parse(await readFile(r.file, 'utf8')).vectorAssets).toHaveLength(2)
  expect(await readFile(join(r.file, '..', 'Vector_1.svg'), 'utf8')).toContain('<path')
})
