import { test, expect } from 'vitest'
import { execFileSync } from 'node:child_process'
import { resolve, join } from 'node:path'
import { existsSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { decode, encode, rebase } from '../src/main/services/files'
import { inspectMedia } from '../src/main/media/analysis'
import { active, sequenceSettings, contentLength } from '../src/shared/project'
import { freshGrade } from '../src/shared/color/model'
import { applyCommand } from '../src/renderer/src/timeline/commands'
import { example } from './examplePipeline'
import { probe, selectStream } from '../src/main/engine/probe'

const root = resolve('test-output/Phase51'),
  prev = resolve('test-output/Phase50'),
  bin = resolve('resources/ffmpeg/win32-x64')
const { smoke } = JSON.parse(readFileSync('reports/output-manifest.json', 'utf8'))
const first = join(prev, smoke, 'Offline/Offline.barastudio')
const runs = ['before', 'cpu', 'native', 'optimized', 'hybrid', 'amf', 'nvenc', 'qsv', 'auto'] as const
const run = runs.find((x) => x === process.env.BARA_BENCH)
const cases: Record<string, string> = {
  A: 'BARA_PERFORMANCE_1080P',
  B: 'BARA_PERFORMANCE_4K',
  C: 'BARA_PERFORMANCE_CAREER',
  D: 'BARA_PERFORMANCE_DOCUMENTARY'
}
async function setup(key: string, id: string, file: string) {
  const base =
    key === 'C' ? 'BARA_CAREER_TOP10_QA' : key === 'D' ? 'TechData' : key.startsWith('Career_') ? key : ''
  const source = base ? join(prev, base, base + '.barastudio') : first
  const raw = readFileSync(source, 'utf8')
  let p = decode(raw)
  if (!base) {
    const w = key === 'B' ? 3840 : 1920,
      h = (w * 9) / 16
    for (const settings of [p.settings, active(p).settings]) Object.assign(settings!, { width: w, height: h })
    const media = join(root, id, 'Media')
    mkdirSync(media, { recursive: true })
    const input = join(media, 'pattern.mp4')
    if (!existsSync(input))
      execFileSync(
        join(bin, 'ffmpeg.exe'),
        [
          '-nostdin',
          '-loglevel',
          'error',
          '-n',
          '-f',
          'lavfi',
          '-i',
          'testsrc2=s=' + w + 'x' + h + ':r=30:d=4',
          '-threads',
          '4',
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-crf',
          '16',
          '-pix_fmt',
          'yuv420p',
          input
        ],
        { windowsHide: true }
      )
    const a = await inspectMedia(input),
      meta = await probe(join(bin, 'ffprobe.exe'), input),
      v = selectStream(meta, 'video')!
    expect(v.width).toBe(w)
    Object.assign(a.metadata, {
      width: w,
      height: h,
      duration: meta.duration,
      frameRate: 30,
      codec: v.codec,
      hasAudio: false
    })
    a.preview = 'supported'
    p.mediaAssets.push(a)
    p = applyCommand(p, {
      type: 'place',
      input: {
        payload: { kind: 'bara-media', projectId: p.id, assetIds: [a.id] },
        video: 'V2',
        audio: 'A2',
        mode: 'videoOnly',
        start: 90,
        seconds: 4
      }
    }).project
    const item = active(p).tracks.find((t) => t.id === 'V2')!.clips[0]
    Object.assign(item.transform, { scaleX: 30, scaleY: 30, rotation: 6, x: -w * 0.28, y: -h * 0.22 })
    const grade = freshGrade(item.id)
    grade.mask = {
      kind: 'rectangle',
      x: 0.5,
      y: 0.5,
      w: 0.56,
      h: 0.65,
      feather: 0,
      opacity: 1,
      reviewed: true,
      invert: false
    }
    grade.basic.exposure = 0.4
    item.grades = [grade]
    p.name = id
  }
  writeFileSync(file, encode(rebase(p, file)), { flag: 'wx' })
  expect(readFileSync(source, 'utf8')).toBe(raw)
}
test.runIf(!!run)(
  'render the same saved timeline',
  async () => {
    if (!run) return
    for (const key of (process.env.BARA_GROUP || 'A,B').split(',')) {
      const id = cases[key] || key
      if (!cases[key] && !/^Career_(Rank_(0[1-9]|10)|TOP3|TOP10)_Shorts$/.test(key)) throw Error('fixture')
      const dir = join(root, id),
        file = join(dir, id + '.barastudio')
      mkdirSync(dir, { recursive: true })
      if (!existsSync(file)) await setup(key, id, file)
      const before = readFileSync(file, 'utf8'),
        p = decode(before),
        n = contentLength(active(p)),
        { width, height } = sequenceSettings(p)
      expect(n).toBe(
        key === 'D'
          ? 36000
          : key === 'C'
            ? 27000
            : !cases[key] && key.includes('Rank_') && !key.includes('01_')
              ? 1350
              : 1800
      )
      const name = key + '_' + run,
        folder = join(dir, 'Exports'),
        target = join(folder, name + '.mp4')
      if (existsSync(target)) {
        expect(existsSync(join(dir, 'Reports', name + '.json'))).toBe(true)
        continue
      }
      const start = performance.now()
      let prepareMs = 0
      console.log('benchmark', id, name, n)
      await example(
        id,
        () => {},
        [
          [
            name,
            {
              width,
              height,
              fps: '30',
              speed: 'veryfast',
              crf: 18,
              device:
                run === 'before' || run === 'native' || run === 'optimized'
                  ? 'cpu'
                  : run === 'hybrid'
                    ? 'amf'
                    : run
            },
            n,
            [],
            0,
            undefined,
            key === 'B' ? { autoMode: 'original' } : undefined
          ]
        ],
        false,
        undefined,
        root,
        {
          hardware: !['before', 'cpu', 'native', 'optimized'].includes(run),
          onPrepared: (ms) => {
            prepareMs = ms
            console.log('prepare', ms)
          }
        }
      )
      const report = JSON.parse(readFileSync(join(dir, 'Reports', name + '.json'), 'utf8'))
      expect(report.frames).toBe(n)
      expect(readFileSync(file, 'utf8')).toBe(before)
      writeFileSync(
        join(dir, 'Reports', name + '-stats.json'),
        JSON.stringify({
          prepareMs,
          wallMs: performance.now() - start,
          encoder: report.encoder,
          frames: n,
          renderMs: report.elapsedMs,
          rss: process.memoryUsage().rss
        }),
        { flag: 'wx' }
      )
    }
  },
  14400000
)
