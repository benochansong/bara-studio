import { test, expect } from 'vitest'
import { tmpdir } from 'node:os'
import { mkdtemp, readFile, writeFile, stat, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { sample, png } from '../fixtures/imageGen'
import { Catalog, registry } from '../../src/main/stock/catalog'
import { routes, normalize, urlFor } from '../../src/main/stock/adapters'
import { content, retryAt, type Transport } from '../../src/main/stock/network'
import { Transfer, validateFile } from '../../src/main/stock/download'
import { active, mediaSchema } from '../../src/shared/project'
import { encode, decode } from '../../src/main/services/files'
import { inspectMedia } from '../../src/main/media/analysis'
import { bridge, commit } from '../../src/renderer/src/storyboard/bridge'
import { capabilities } from '../../src/shared/stock/policy'
import {
  providers,
  defaults,
  clean,
  fresh,
  empty,
  book,
  request,
  type Find,
  type Remote
} from '../../src/shared/stock/model'
import {
  dedupe,
  termsOf,
  segments,
  fits,
  rank,
  local,
  search,
  index,
  best,
  usage,
  keywords
} from '../../src/shared/stock/search'
import {
  link,
  authorized,
  canDownload,
  union,
  coverage,
  credits,
  segment,
  plan
} from '../../src/shared/stock/plan'
const root = () => mkdtemp(join(tmpdir(), 'Bara39-자료-'))
const mockVault = {
  isEncryptionAvailable: () => true,
  getSelectedStorageBackend: () => 'unknown' as const,
  encryptString: (s: string) => Buffer.from(s).reverse(),
  decryptString: (b: Buffer) => b.reverse().toString()
}
const query = (provider: Remote = 'Pexels'): Find => ({
  provider,
  action: 'search',
  page: 2,
  ko: false,
  id: crypto.randomUUID(),
  filter: { ...defaults(), kind: 'Photo' },
  query: '전기설비'
})
const fixture = {
  photos: [
    {
      id: 73,
      width: 1920,
      height: 1080,
      photographer: 'Fixture',
      url: 'https://www.pexels.com/photo/73/',
      src: { original: 'https://images.pexels.com/photos/73.jpeg' },
      alt: 'Electrical panel'
    }
  ]
}
const photo = () => normalize('Pexels', fixture, false, 'panel').entries[0]
const raw = png()
const cdn = 'https://images.pexels.com/photos/73.jpeg'
const signal = () => AbortSignal.timeout(8000)
const ok = (raw: unknown) => new Response(JSON.stringify(raw))
const cases: Record<string, () => unknown> = {
  '01 Pexels': () => expect(capabilities('Pexels').videoSearch).toBe(true),
  '02 Pixabay': () => expect(capabilities('Pixabay').categoryFilter).toBe(true),
  '03 Unsplash': () =>
    expect(capabilities('Unsplash')).toMatchObject({
      videoSearch: false,
      downloadTracking: true,
      localStorage: false
    }),
  '04 local': () => expect(providers.slice(0, 2)).toEqual(['Local', 'Catalog']),
  '05 authentication': async () => {
    const c = registry(await root(), mockVault, () => false)
    expect(c.size).toBe(3)
    expect(() => c.get('Pexels')!.validateConfiguration()).toThrow('auth')
  },
  '06/07 scoped credentials': async () => {
    const home = await root(),
      c = new Catalog(
        'Pexels',
        home,
        mockVault,
        () => false,
        async () => ok(fixture)
      )
    await c.initialize()
    await c.credentials('test-only-secret', true)
    const reply = await c.search(query())
    expect(JSON.stringify(reply)).not.toContain('test-only-secret')
    expect(JSON.stringify(reply)).not.toContain(cdn)
    expect(await readFile(join(home, 'Stock', 'Pexels', 'cloud-secrets.json'), 'utf8')).not.toContain(
      'test-only-secret'
    )
    expect(c.status()).toBe('encrypted')
    await c.credentials('', false)
    expect(c.checkAvailability()).toBe(false)
  },
  '08 video': () =>
    expect(routes({ ...query(), filter: defaults() }, 'x')[1].url.pathname).toBe('/v1/videos/search'),
  '09 photo only': () => expect(routes({ ...query('Unsplash'), filter: defaults() }, 'x')).toHaveLength(1),
  '10 Korean': () => expect(routes(query('Pixabay'), 'x')[0].url.searchParams.get('q')).toBe('전기설비'),
  '11 English': () => expect(keywords('용접공').english).toContain('Welder'),
  '12 dictionary': () => expect(keywords('공조냉동 기술자').queries).toContain('HVAC Technician'),
  '13 shot': () => expect(keywords('', sample().v).queries.length).toBeGreaterThan(0),
  '14 normalization': () => expect(photo().title).toBe('Electrical panel'),
  '15 duplicates': () => expect(dedupe([photo(), photo()])).toHaveLength(1),
  '16 pages': () => expect(routes(query(), 'x')[0].url.searchParams.get('page')).toBe('2'),
  '17 resolution': () => expect(fits(photo(), { ...defaults(), width: 3840 })).toBe(false),
  '18 portrait': () => expect(fits(photo(), { ...defaults(), direction: 'Portrait' })).toBe(false),
  '19 seconds': () =>
    expect(fits({ ...photo(), kind: 'Video', duration: 4 }, { ...defaults(), min: 5 })).toBe(false),
  '20 colors': () =>
    expect(
      routes({ ...query('Unsplash'), filter: { ...defaults(), color: 'red' } }, 'x')[0].url.searchParams.get(
        'color'
      )
    ).toBe('red'),
  '21 empty': () => expect(normalize('Pixabay', { hits: [] }, false, 'word').entries).toEqual([]),
  '22 video': () => {
    const r = normalize(
      'Pixabay',
      {
        hits: [
          {
            id: 1,
            type: 'animation',
            pageURL: 'https://pixabay.com/videos/id-1/',
            videos: { small: { url: 'https://cdn.pixabay.com/video/fixture.mp4', width: 640 } }
          }
        ]
      },
      true,
      'animation'
    ).entries[0]
    expect(r.video).toContain('fixture.mp4')
    expect(best(r.files)?.width).toBe(640)
  },
  '23 photos': () => expect(photo().files[0].url).toBe(cdn),
  '24 rank': () =>
    expect(rank(photo(), ['panel'], 8, 1920, 1080).score).toBeGreaterThan(
      rank(photo(), ['bus'], 8, 1920, 1080).score
    ),
  '25 unknown frames': () => expect(rank(photo(), [], 0, 1920, 1080).evidence[1].value).toBeNull(),
  '26 local search': () => expect(search(index([photo()]), ['panel'], defaults())).toHaveLength(1),
  '27 tags': () => expect(termsOf({ ...photo(), tags: ['출장'] })).toContain('출장'),
  '28 usage': () => expect(usage(sample().p).size).toBe(0),
  '29 actual required': () => {
    const { p, v } = sample()
    v.s.footage = 'Required'
    expect(plan(p, [], 'Real', v, [], undefined, 3, [photo()]).rows[0].ids).toEqual([])
  },
  '30 AI': () =>
    expect(fits({ ...photo(), origin: 'AI Generated Image' }, { ...defaults(), kind: 'AI' })).toBe(true),
  '31 default rights': () => expect(authorized(fresh('Pixabay'))).toBe(false),
  '33 creator': () => expect(photo().creator).toBe('Fixture'),
  '34 approval': () =>
    expect(canDownload({ ...fresh('Pexels'), state: 'Confirmed for Intended Use', checked: 1 })).toBe(false),
  '36 cancelled': async () => {
    const d = new Transfer(
      crypto.randomUUID(),
      () => {},
      () => {}
    )
    d.control('cancel')
    await expect(d.wait()).rejects.toThrow()
  },
  '38 corrupt': async () => {
    const f = join(await root(), 'bad.part')
    await writeFile(f, '<html>')
    await expect(validateFile(f, true, '', '', signal())).rejects.toThrow('corrupt')
  },
  '39 expired': async () => {
    await expect(
      content('Pexels', cdn, signal(), '', '', async () => new Response('', { status: 410 }))
    ).rejects.toThrow('expired')
  },
  '41 limits': () => expect(retryAt(new Headers({ 'retry-after': '15' }), 'Pixabay', 1000)).toBe(16000),
  '42 same page': () => expect(dedupe([photo(), { ...photo(), id: 'other' }])).toHaveLength(1),
  '45 ranges': () => expect(segments(4, 7, [])).toEqual([]),
  '47 reuse': () => expect(segments(30, 7, [[0, 10]])[0].repeat).toBe(false),
  '48 ratio': () => expect(() => plan(sample().p, [], 'All', undefined, [], [10, 10, 10])).toThrow('ratio'),
  '49 coverage': () =>
    expect(
      union([
        [0, 30],
        [20, 60],
        [50, 90]
      ])
    ).toBe(90),
  '58 Local Only': async () => {
    const c = new Catalog(
      'Pexels',
      await root(),
      mockVault,
      () => true,
      async () => {
        throw Error('unexpected')
      }
    )
    await expect(c.search(query())).rejects.toThrow('privacy')
  },
  '59 no frames in query': () => expect(request.safeParse({ ...query(), image: 'test' }).success).toBe(false),
  '62 unknown': () => expect(authorized({ ...fresh('Local'), state: 'Unknown', checked: 10 })).toBe(false),
  'reject foreign URLs': () => expect(() => urlFor('Pexels', 'https://example.org/file', 'media')).toThrow(),
  'no key in stored records': () =>
    expect(book.safeParse({ ...empty(), records: [{ ...clean(photo()), secret: 'no' }] }).success).toBe(
      false
    ),
  'no html': async () =>
    expect(
      content(
        'Pexels',
        cdn,
        signal(),
        '',
        '',
        async () => new Response('html', { headers: { 'content-type': 'text/html' } })
      )
    ).rejects.toThrow('response'),
  'cache URL never saved': () => expect(JSON.stringify(clean(photo()))).not.toContain(cdn),
  '40 disk safety': async () => {
    const { space } = await import('../../src/main/imageGen/storage')
    await expect(space(await root(), Number.MAX_SAFE_INTEGER)).rejects.toThrow('disk')
  }
}
for (const [name, fn] of Object.entries(cases))
  test(name, async () => {
    await fn()
  })
test('35/37/44 stream PNG, pause, range resume and actual validation', async () => {
  const d = await root(),
    parts: string[] = [],
    events: string[] = []
  const state = new Transfer(
    crypto.randomUUID(),
    (p) => {
      events.push(p.phase)
      if (p.phase === 'Downloading' && parts.length === 1) {
        state.control('pause')
        setTimeout(() => state.control('resume'), 25)
      }
    },
    () => {}
  )
  const transport: Transport = async (_, s, h) => {
    const offset = h?.Range ? 60 : 0
    parts.push(h?.Range ?? 'initial')
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        if (offset) {
          c.enqueue(raw.subarray(offset))
          c.close()
        } else {
          c.enqueue(raw.subarray(0, 60))
          s.addEventListener('abort', () => c.error(Error('aborted')))
        }
      }
    })
    return new Response(stream, {
      status: offset ? 206 : 200,
      headers: {
        etag: '"1"',
        'content-range': 'bytes 60-' + (raw.length - 1) + '/' + raw.length,
        'content-type': 'image/png',
        'accept-ranges': 'bytes',
        'content-length': String(raw.length - offset)
      }
    })
  }
  const out = await state.file(d, 'Pexels', cdn, false, '', '', transport)
  expect(await readFile(out.file)).toEqual(raw)
  expect(parts).toEqual(['initial', 'bytes=60-'])
  expect(events).toContain('Validating')
  expect((await readdir(d, { recursive: true })).some((f) => f.endsWith('.part'))).toBe(false)
})
test('63 24 hour cache across catalog instances', async () => {
  const d = await root()
  let n = 0
  for (const i of [0, 1]) {
    const c = new Catalog(
      'Pixabay',
      d,
      mockVault,
      () => false,
      async () => {
        n++
        return ok({ hits: [] })
      }
    )
    await c.initialize()
    if (!i) await c.credentials('fixture-token', true)
    expect((await c.search(query('Pixabay'))).cached).toBe(!!i)
  }
  expect(n).toBe(1)
})
test('64/65 Unsplash direct image link and one event per selection', async () => {
  let n = 0
  const c = new Catalog(
    'Unsplash',
    await root(),
    mockVault,
    () => false,
    async (u) => {
      if (u.pathname.endsWith('/download')) {
        n++
        return ok({})
      }
      return ok({
        results: [
          {
            id: 'a',
            user: { name: 'Fixture', links: { html: 'https://unsplash.com/@fixture' } },
            links: {
              html: 'https://unsplash.com/photos/a',
              download_location: 'https://api.unsplash.com/photos/a/download'
            },
            urls: { thumb: 'https://images.unsplash.com/test' }
          }
        ]
      })
    }
  )
  await c.credentials('fixture-key', false)
  const x = (await c.search(query('Unsplash'))).results![0]
  expect(c.allowPhoto(x.thumbnail!)).toBe(true)
  const id = crypto.randomUUID()
  await c.track(x.token!, id)
  await expect(c.track(x.token!, id)).rejects.toThrow('duplicate')
  expect(n).toBe(1)
})
test('32/46/50–57 linkage and video track protection', async () => {
  const { p, v } = sample(),
    file = join(await root(), '원본.png')
  await writeFile(file, raw)
  const asset = await inspectMedia(file)
  asset.preview = 'supported'
  p.mediaAssets = [asset]
  const x = local(p, [])[0],
    s = segment(p, x, v)
  expect(() => link(p, v, clean(x), s, [])).toThrow('license')
  x.license.state = 'Confirmed for Intended Use'
  x.license.checked = Date.now()
  expect(() => link(p, v, clean(x), s, [asset.id])).toThrow('offline')
  const a = link(p, v, clean(x), s, [])
  const args = { mode: 'Add Selection' as const, overlay: true, ids: [v.s.id] }
  const draft = bridge(a, a.ai!.storyboard!, args)
  const placed = commit(a, draft)
  expect(active(placed).tracks.find((t) => t.id === 'V2')?.clips[0].assetId).toBe(asset.id)
  expect(active(placed).tracks.find((t) => t.id === 'V1')!.clips).toEqual([])
  expect(credits(placed)[0].title).toBe(asset.name)
  expect(coverage(placed, [])?.frames).toBe(v.h.frames)
  expect(coverage(placed, [asset.id])?.frames).toBe(0)
  expect(decode(encode(placed)).ai!.stock!.links[0].media).toBe(asset.id)
  expect(() => bridge(placed, placed.ai!.storyboard!, args)).toThrow()
  active(a).tracks.find((t) => t.id === 'V2')!.locked = true
  expect(() => bridge(a, a.ai!.storyboard!, args)).toThrow()
  expect(await stat(file)).toHaveProperty('size', raw.length)
})
test('60 metadata stress 10,000 local assets, 1,000 candidates and records', async () => {
  const { p } = sample(),
    file = join(await root(), 'clip.png')
  await writeFile(file, raw)
  const a = await inspectMedia(file)
  p.mediaAssets = Array.from({ length: 10000 }, (_, i) =>
    mediaSchema.parse({
      ...a,
      id: 'asset' + i,
      type: i % 2 ? 'image' : 'video',
      tags: [i < 1000 ? 'panel' : 'tree']
    })
  )
  const start = performance.now()
  const found = search(index(local(p, [])), ['panel'], defaults())
  expect(found).toHaveLength(1000)
  expect(found.filter((x) => x.kind === 'Video')).toHaveLength(500)
  expect(book.parse({ ...empty(), records: found.map(clean) }).records).toHaveLength(1000)
  console.log('stock stress ms', performance.now() - start)
}, 30000)
