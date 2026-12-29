import { test, expect } from 'vitest'
import { resolve, join } from 'node:path'
import { mkdirSync, existsSync, readdirSync, writeFileSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { decode, encode, rebase } from '../src/main/services/files'
import { inspectMedia } from '../src/main/media/analysis'
import { probe, selectStream } from '../src/main/engine/probe'
import { active, contentLength, newProject, type Project } from '../src/shared/project'
import { context, request } from '../src/shared/shorts/context'
import { build } from '../src/shared/shorts/compile'
import { find } from '../src/shared/shorts/select'
import { example } from './examplePipeline'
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
const base = 'test-output/Phase50',
  smoke = base + '/' + (process.env.BARA_SMOKE_RUN || 'Smoke')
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
  const rank = /^Career_|^BARA_Career/.test(v.name)
  const d = empty({
    ...s,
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
function verify(file: string, n: number) {
  const v = JSON.parse(
    execFileSync(fp, ['-v', 'error', '-count_frames', '-show_streams', '-of', 'json', file], {
      encoding: 'utf8',
      windowsHide: true
    })
  )
  expect(Number(v.streams.find((x: { codec_type: string }) => x.codec_type === 'video').nb_read_frames)).toBe(
    n
  )
  expect(v.streams.some((x: { codec_type: string }) => x.codec_type === 'audio')).toBe(true)
}
test.runIf(process.env.BARA_CASE === 'Offline' || !!process.env.BARA_SMOKE_RUN)(
  'MP4 to two editable 30s cuts, JPEG, PNG and covers',
  async () => {
    const source = resolve(smoke, 'Offline/Offline.barastudio'),
      movie = resolve(smoke, 'Offline/02_Video/BARA STUDIO OFFLINE PRODUCTION TEST.mp4'),
      original = readFileSync(source, 'utf8')
    verify(movie, 1800)
    const p = newProject('오늘의 작은 기록'),
      m = await inspectMedia(movie)
    const meta = await probe(fp, movie),
      v = selectStream(meta, 'video')!,
      audio = selectStream(meta, 'audio')!
    Object.assign(m.metadata, {
      duration: meta.duration,
      width: v.width,
      height: v.height,
      hasAudio: true,
      channels: audio.channels,
      sampleRate: audio.sample,
      frameRate: 30,
      codec: v.codec
    })
    m.preview = 'supported'
    p.mediaAssets.push(m)
    for (const i of [0, 1]) {
      const id = 'Offline_Shorts_0' + (i + 1),
        dir = resolve(smoke, id),
        file = join(dir, id + '.barastudio')
      if (!existsSync(file)) {
        const a = context(
          p,
          request(p, {
            asset: m.id,
            mode: 'Manual',
            layout: 'Fit',
            suspectBurn: true,
            rights: true,
            duration: 30,
            from: i * 900,
            to: (i + 1) * 900,
            title: i ? '작은 실천 이어 가기' : '하루를 기록하는 방법',
            source: 'BARA Studio · 가상 기록',
            sample: true
          })
        )
        const c = find(a)[0]
        const q = build(a, { ...c, status: 'Approved' }, id)
        expect(contentLength(active(q))).toBe(900)
        expect(active(q).tracks.find((t) => t.id === 'A1')!.clips).toHaveLength(1)
        mkdirSync(dir, { recursive: true })
        writeFileSync(file, encode(rebase(q, file)), { flag: 'wx' })
      }
      await example(
        id,
        () => {},
        [[id, { width: 1080, height: 1920, fps: '30', speed: 'veryfast', crf: 18 }, 900]],
        false,
        undefined,
        smoke
      )
      const output = join(dir, 'Exports', id + '.mp4')
      verify(output, 900)
      if (!existsSync(join(dir, 'Images/Quality.json'))) await design(read(file), output, join(dir, 'Images'))
    }
    if (!existsSync(join(smoke, 'Offline/Images/Quality.json')))
      await design(read(source), movie, resolve(smoke, 'Offline/Images'))
    expect(readFileSync(source, 'utf8')).toBe(original)
  },
  3600000
)
const preliminary = process.env.BARA_CASE === 'FirstArt'
test.runIf(process.env.BARA_CASE === 'Covers' || preliminary)(
  'actual long and vertical frames into editable artwork',
  async () => {
    let count = 0
    for (const id of readdirSync(base).filter(
      (n) =>
        /^(Career_|BARA_|TechData)/.test(n) &&
        n !== 'BARA_TECH_DOCUMENTARY_QA' &&
        (!preliminary || n !== 'TechData')
    )) {
      const dir = resolve(base, id),
        folder = join(dir, 'Exports')
      if (!existsSync(folder)) continue
      const mp4 = readdirSync(folder).find((n) => n.endsWith('.mp4'))
      if (!mp4) continue
      console.log('artwork', id)
      if (!existsSync(join(dir, 'Images/Quality.json')))
        await design(read(join(dir, id + '.barastudio')), join(folder, mp4), join(dir, 'Images'))
      count++
    }
    expect(count).toBe(preliminary ? 14 : 15)
  },
  3600000
)
