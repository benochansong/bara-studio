import { test, expect } from 'vitest'
import { resolve, join } from 'node:path'
import { mkdir, writeFile, mkdtemp, stat } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { Manager } from '../src/main/library/manager'
import { preview, inspect } from '../src/main/library/assets'
import { waveFile } from '../src/shared/library/generator'
import { SearchIndex } from '../src/shared/library/search'
import { all, initial } from '../src/shared/library/model'
const base = resolve('.tools/library-metrics'),
  out = resolve('verification/library')
const ff = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe'),
  fp = resolve('resources/ffmpeg/win32-x64/ffprobe.exe')
const tools = () => ({ ff, fp }),
  now = () => performance.now()
const signal = new AbortController().signal
test('codecs', async () => {
  await mkdir(base, { recursive: true })
  const list = []
  for (const ext of ['wav', 'mp3', 'aac', 'm4a', 'flac', 'ogg', 'opus', 'aiff', 'wma']) {
    const name = join(base, '바람 소리.' + ext)
    if (!existsSync(name))
      execFileSync(
        ff,
        [
          '-loglevel',
          'error',
          '-n',
          '-i',
          resolve('test-output/BARA_SOUND_BANK/Ambient/Soft Wind.wav'),
          '-t',
          '1.5',
          '-metadata',
          'title=잔잔한 바람',
          name
        ],
        { windowsHide: true }
      )
    const a = await inspect(name, initial, signal, fp),
      pcm = await preview(a, ff, 0, 1, signal)
    expect(pcm.length).toBe(96000)
    expect(pcm.some((x) => Math.abs(x) > 1e-4)).toBe(true)
    list.push([ext, a.asset.metadata.codec, a.meta.title, pcm.length / 2])
  }
  await writeFile(join(out, 'codecs.json'), JSON.stringify(list))
}, 180000)
test('catalog scale', async () => {
  await mkdir(base, { recursive: true })
  const data = join(base, '실제 음원 10000'),
    profile = await mkdtemp(join(base, 'profile-'))
  const arr = new Float32Array(4800),
    results = []
  for (let i = 0; i < 10000; i++) {
    const group = join(data, 'set' + Math.floor(i / 100))
    if (i % 100 === 0) await mkdir(group, { recursive: true })
    const path = join(group, '시그널 ' + i + '.wav')
    if (existsSync(path)) continue
    for (let k = 0; k < 2400; k++)
      arr[2 * k] = arr[2 * k + 1] =
        Math.sin((k * (220 + i * 0.25) * Math.PI) / 24000) * 0.2 * Math.sin((k * Math.PI) / 2399)
    await writeFile(path, waveFile(arr), { flag: 'wx' })
  }
  for (const size of [100, 1000, 10000]) {
    const path = join(profile, String(size)),
      paths = Array.from({ length: size / 100 }, (_, i) => join(data, 'set' + i))
    const m = new Manager(path, tools, () => {})
    const before = process.cpuUsage(),
      t = now()
    const r = await m.change((db, s) => m.scan(db, paths, initial, s, 'folder'))
    const scan = now() - t,
      cpu = process.cpuUsage(before)
    expect(r.added).toBe(size)
    const updated = await m.change(async (db) => {
      db.items = db.items.map((row, i) => ({
        ...row,
        note: { ...row.note, tags: ['공장', 'Machine', 'Group' + (i % 15)], rating: i % 6 }
      }))
      db.collections = Array.from({ length: 100 }, (_, i) => ({
        id: String(i),
        name: 'set ' + i,
        ids: db.items.filter((_, k) => k % 100 === i).map((x) => x.id)
      }))
      return {}
    })
    expect(updated.catalog?.items.length).toBe(size)
    m.close()
    const boot = now(),
      lib = new Manager(path, tools, () => {}),
      db = await lib.open(),
      load = now() - boot
    const search = new SearchIndex(db.items, db.collections),
      ready = now() - boot
    const q = now()
    for (let j = 0; j < 25; j++) search.find({ ...all, query: '시그널 ' + j })
    const query = (now() - q) / 25,
      f = now()
    for (let j = 0; j < 25; j++) search.find({ ...all, rating: j % 6, channels: 2 })
    const filter = (now() - f) / 25,
      w = now()
    const a = await lib.analysis(db.items[0], signal),
      wave = now() - w
    expect(a.summary?.wave.length).toBe(64)
    const h = now()
    await preview(a, ff, 0, 0.05, signal)
    const listen = now() - h,
      b = now()
    await lib.change((v, s) => lib.scan(v, paths, initial, s, 'folder'))
    const incremental = now() - b
    let cancel = 0
    const abort = lib.change((v, s) => lib.scan(v, paths, { ...initial, duplicates: 'separate' }, s))
    setTimeout(() => {
      cancel = now()
      lib.cancel()
    }, 5)
    await expect(abort).rejects.toThrow()
    const stop = now() - cancel
    const row = {
      size,
      scan,
      load,
      ready,
      query,
      filter,
      wave,
      listen,
      incremental,
      stop,
      cpuMs: (cpu.user + cpu.system) / 1000,
      percentOneCore: (cpu.user + cpu.system) / 10 / scan,
      rss: process.memoryUsage().rss,
      maxKiB: process.resourceUsage().maxRSS,
      cache: lib.cache,
      indexBytes: (await stat(lib.storage.file)).size
    }
    console.log(row)
    results.push(row)
    await writeFile(join(out, 'performance.json'), JSON.stringify(results, null, 2))
    lib.close()
  }
}, 2400000)
