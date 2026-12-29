import { test, expect } from 'vitest'
import { resolve, join } from 'node:path'
import { mkdirSync, existsSync, readdirSync, statSync, mkdtempSync, readFileSync } from 'node:fs'
import { decode } from '../src/main/services/files'
import type { Project } from '../src/shared/project'
import { create, book, empty } from '../src/shared/thumbnail/model'
import { context as content } from '../src/shared/thumbnail/context'
import { compose } from '../src/shared/thumbnail/compose'
import { settings, scan } from '../src/shared/thumbnail/ipc'
import { register, inspect, findFrames, extract } from '../src/main/thumbnail/frames'
import { put, reopen, serialize } from '../src/main/thumbnail/store'
import { render as preview } from '../src/main/thumbnail/render'
import { deliver } from '../src/main/thumbnail/export'
const bin = resolve('resources/ffmpeg/win32-x64'),
  ff = join(bin, 'ffmpeg.exe'),
  fp = join(bin, 'ffprobe.exe')
const read = (file: string) => decode(readFileSync(file, 'utf8'))
async function design(p: Project, path: string, dir: string) {
  const began = performance.now()
  const v = await inspect(fp, path),
    s = content(p),
    media = new Map<string, Buffer>()
  const [best] = await findFrames(ff, path, v, scan.parse({ count: 3 }))
  const f = await extract(ff, path, v, Math.max(0, best.seconds - 0.00005), false)
  const a = await register(media, f.bytes, v.name, v.revision, v, f.seconds, best.score)
  a.permission = 'local'
  const rank = /^Career/.test(v.name)
  const d = empty({
    ...s,
    title:
      (
        {
          Newssue: '경제 지표 읽기',
          Growth: '균형잡힌 성장',
          Kido: 'Count the seeds!',
          Mechanics: '기어의 원리',
          Career: '가상 직업 TOP 10'
        } as Record<string, string>
      )[p.name] || p.name,
    video: v.name,
    rights: true,
    sample: true,
    series: rank ? '가상 순위 · 기능 시험' : s.series
  })
  const docs = [0, 1, 2].map((i) =>
    compose(
      d,
      [a],
      i,
      s.short ? 92 : undefined,
      false,
      undefined,
      s.short ? (rank ? '가상 순위 · ' : '') + s.title.replace(/\s+·.*/, '').trim() : undefined
    )
  )
  const b = book.parse({ ...create(docs[0]), documents: docs, assets: [a] })
  mkdirSync(dir, { recursive: true })
  const reopened = await reopen(await put(dir, 'Design.json', serialize(b, media)))
  expect(reopened.value).toEqual(b)
  const reports = []
  const variants = []
  for (const doc of docs)
    variants.push((await preview(doc, reopened.media, s.short ? 360 : 640)).quality.score)
  for (const [i, doc] of docs.slice(0, s.short ? 1 : 3).entries()) {
    const out = await deliver(
      dir,
      b,
      doc,
      reopened.media,
      settings.parse({ format: i === 0 && !s.short ? 'jpeg' : 'png' }),
      s.short ? 'Cover' : 'Thumbnail_' + (i + 1)
    )
    expect(out.check?.width).toBe(doc.width)
    reports.push(out.quality)
  }
  await put(
    dir,
    'Quality.json',
    JSON.stringify(
      { sourceFrame: f.seconds, quality: reports, variants, elapsedMs: performance.now() - began },
      null,
      2
    )
  )
}

for (const id of ['Newssue', 'Kido', 'Mechanics', 'Growth', 'Career']) {
  test(
    id,
    async () => {
      const base = resolve('qa-results/videos')
      const paths = readdirSync(base).filter(
        (d) => d.startsWith(id + '-') && existsSync(join(base, d, id, 'validation.json'))
      )
      expect(paths.length).toBeGreaterThan(0)
      const dir = join(
        base,
        paths.sort(
          (a, b) =>
            statSync(join(base, b, id, 'validation.json')).mtimeMs -
            statSync(join(base, a, id, 'validation.json')).mtimeMs
        )[0],
        id
      )
      const project = read(join(dir, id + '.barastudio'))
      const dest = mkdtempSync(join(dir, 'Art-'))
      await design(project, join(dir, 'Exports', id + '.mp4'), dest)
      console.log(id, dest)
    },
    1800000
  )
}
