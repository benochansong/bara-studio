import { expect, test } from 'vitest'
import {
  copyFileSync,
  constants,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync
} from 'node:fs'
import { resolve, join } from 'node:path'
import { createCanvas } from '@napi-rs/canvas'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { decode, encode, rebase } from '../src/main/services/files'
import { inspectMedia } from '../src/main/media/analysis'
import { newProject, active, initialTransform, contentLength } from '../src/shared/project'
import { emptyBook, makeCue } from '../src/shared/subtitles/model'
import { analyzeSequence } from '../src/shared/cinematic/analyze'
import { region, trackDefaults } from '../src/shared/cinematic/schema'
import { profile } from '../src/shared/cinematic/catalog'
import { generate } from '../src/shared/cinematic/planner'
import { applyPlans } from '../src/shared/cinematic/compiler'
import { follow } from '../src/shared/cinematic/vision'
import { example } from './examplePipeline'
import { ff } from './fixtures/cameraPlate'

async function worker(file: string) {
  if (existsSync(file)) return
  const child = spawn(
    ff,
    [
      '-v',
      'error',
      '-n',
      '-f',
      'rawvideo',
      '-pixel_format',
      'rgba',
      '-s',
      '960x540',
      '-r',
      '30',
      '-i',
      'pipe:0',
      '-an',
      '-c:v',
      'libx264',
      '-threads',
      '3',
      '-crf',
      '16',
      '-pix_fmt',
      'yuv420p',
      file
    ],
    { windowsHide: true }
  )
  const end = once(child, 'close'),
    c = createCanvas(960, 540),
    g = c.getContext('2d')
  for (let n = 0; n < 150; n++) {
    g.fillStyle = '#273751'
    g.fillRect(0, 0, 960, 540)
    g.fillStyle = '#3c5264'
    for (let i = 0; i < 12; i++) {
      g.fillRect(i * 90, 90, 76, 140)
      g.fillRect(i * 90, 245, 76, 178)
    }
    g.fillStyle = '#88aecc'
    g.fillRect(0, 432, 960, 6)
    g.fillStyle = '#bccfe1'
    g.font = 'bold 18px Segoe UI'
    g.fillText('BARA   /   SAFETY GEAR      01      •      SYNTHETIC TARGET', 40, 50)
    g.save()
    g.translate(260 + (440 * n) / 149, 372)
    const leg = 22 * Math.sin(n * 0.15)
    for (const sign of [-1, 1]) {
      g.strokeStyle = '#152339'
      g.lineWidth = 18
      g.beginPath()
      g.moveTo(12 * sign, -19)
      g.lineTo((12 + leg) * sign, 58)
      g.stroke()
    }
    g.fillStyle = '#e6c497'
    g.beginPath()
    g.arc(0, -129, 27, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#ffca37'
    g.beginPath()
    g.arc(0, -134, 32, Math.PI, 2 * Math.PI)
    g.fill()
    g.fillRect(-35, -138, 79, 8)
    g.fillStyle = '#fd7e28'
    g.fillRect(-36, -102, 72, 90)
    g.fillStyle = '#ffe9a6'
    g.fillRect(-36, -47, 72, 10)
    g.fillRect(-20, -102, 9, 80)
    g.fillRect(11, -102, 9, 80)
    g.restore()
    if (!child.stdin.write(Buffer.from(c.data()))) await once(child.stdin, 'drain')
  }
  child.stdin.end()
  expect((await end)[0]).toBe(0)
}
for (const emotional of [true, false])
  test.runIf(process.env.BARA_CAMERA_CASES === '1')(
    emotional ? 'A • 562 seconds' : 'B • 900 seconds',
    async () => {
      const id = emotional ? 'Camera_Growth' : 'Camera_Career_Safe',
        parent = 'test-output/Camera42',
        root = resolve(parent, id),
        media = join(root, 'Media'),
        file = join(root, id + '.barastudio')
      const src = emotional ? 'Balanced_Growth_Production' : 'Career_Guide_Production',
        folder = resolve('test-output/Phase4_Ready', src)
      const total = emotional ? 16860 : 27000
      if (!existsSync(file)) {
        mkdirSync(media, { recursive: true })
        const original = decode(readFileSync(join(folder, src + '.barastudio'), 'utf8'))
        const p = newProject(emotional ? '균형잡힌 성장' : '앞으로 주목할 기술직 10가지'),
          s = active(p)
        p.metadata.description =
          'Camera framing exercise • repeated test plates and manually labelled regions'
        for (const name of readdirSync(join(folder, 'Media')).filter((x) => x.endsWith('.png'))) {
          const path = join(media, name)
          if (!existsSync(path)) copyFileSync(join(folder, 'Media', name), path, constants.COPYFILE_EXCL)
          const m = await inspectMedia(path)
          m.preview = 'supported'
          p.mediaAssets.push(m)
        }
        const source = join(media, 'Worker.mp4')
        if (!emotional) {
          await worker(source)
          const m = await inspectMedia(source)
          Object.assign(m.metadata, { width: 960, height: 540, duration: 5, frameRate: 30, hasAudio: false })
          m.preview = 'supported'
          p.mediaAssets.push(m)
        }
        const tr = s.tracks.find((t) => t.id === 'V1')!,
          scenes = original.ai!.storyboard!.scenes
        s.captions = emptyBook(s)
        for (const [i, scene] of scenes.entries()) {
          const m = p.mediaAssets[emotional ? i % 2 : i % 12 === 0 ? 1 : 0],
            start = scene.start,
            end = scene.end
          let at = start
          while (at < end) {
            const asset = at === start ? m : p.mediaAssets[0],
              n = Math.min(end - at, asset.type === 'video' ? 150 : end - at)
            tr.clips.push({
              id: crypto.randomUUID(),
              trackId: tr.id,
              type: asset.type === 'video' ? 'video' : 'image',
              assetId: asset.id,
              startFrame: at,
              durationFrames: n,
              sourceInFrame: 0,
              sourceOutFrame: n,
              transform: { ...initialTransform },
              effects: [],
              keyframes: [],
              name: asset.name,
              enabled: true
            })
            at += n
          }
          const t = s.captions.tracks[0]
          t.cues.push({
            ...makeCue(t.id, scene.title || p.name, start, end),
            position: { x: 0.5, y: emotional ? 0.86 : 0.16 }
          })
        }
        const a = analyzeSequence(p),
          k = profile(emotional ? 7 : 4)
        const main = region({ x: 0.19, y: 0.065, w: 0.18, h: 0.325 }, 'Face'),
          machine = region({ x: 0.044, y: 0.67, w: 0.122, h: 0.225 }, 'Vehicle')
        let moving = region({ x: 0.223, y: 0.379, w: 0.095, h: 0.3 }, 'Person')
        if (!emotional) {
          const frames = execFileSync(
            ff,
            [
              '-v',
              'error',
              '-i',
              source,
              '-vf',
              'fps=10,scale=224:126',
              '-pix_fmt',
              'rgba',
              '-f',
              'rawvideo',
              'pipe:1'
            ],
            { maxBuffer: 9000000, windowsHide: true }
          )
          const bytes = 224 * 126 * 4
          ;[moving] = await follow(
            Array.from({ length: 50 }, (_, i) => i / 10),
            0,
            'Both',
            [moving],
            trackDefaults,
            async (t) => ({
              width: 224,
              height: 126,
              data: new Uint8ClampedArray(
                frames.buffer,
                frames.byteOffset + Math.round(t * 10) * bytes,
                bytes
              )
            }),
            new AbortController().signal
          )
          expect(moving.samples.at(-1)!.x).toBeGreaterThan(0.67)
        }
        let prev: ReturnType<typeof generate>['camera'] | undefined
        const plans = a.rows.map((r, i) => {
          const who = emotional ? main : r.c.type === 'video' ? moving : machine
          const q = generate(
            a,
            r,
            {
              ...k,
              emotion: emotional
                ? (['Calm', 'Hope', 'Nostalgia', 'Resolution'] as const)[Math.floor(i / 4) % 4]
                : 'Neutral'
            },
            [who],
            r.c.type === 'video' ? 36 : undefined,
            prev
          )
          q.status = 'Approved'
          prev = q.camera
          return q
        })
        const out = applyPlans(p, plans)
        expect(contentLength(active(out))).toBe(total)
        const data = encode(rebase(out, file))
        expect(active(decode(data)).tracks.find((t) => t.id === 'V1')!.clips.length).toBe(plans.length)
        const metrics = {
          scenes: scenes.length,
          clips: plans.length,
          total,
          still: plans.filter((q) => !q.camera.direction!.route).length,
          warnings: plans.flatMap((q) => q.warnings),
          routes: plans.map((q) => q.camera.direction!.route)
        }
        console.log(
          id,
          metrics.scenes,
          metrics.clips,
          metrics.still,
          metrics.warnings.filter((w) => w.code === 'face' || w.code === 'caption').length
        )
        expect(metrics.warnings.some((w) => w.code === 'caption' || w.code === 'face')).toBe(false)
        writeFileSync(join(root, 'metrics.json'), JSON.stringify(metrics))
        writeFileSync(file, data, { flag: 'wx' })
      }
      if (process.env.BARA_CAMERA_EXPORT === '1')
        await example(
          id,
          () => {},
          [[id + '_Excerpt', { width: 1920, height: 1080, fps: '30', speed: 'veryfast', crf: 20 }, 300]],
          false,
          undefined,
          parent
        )
    },
    600000
  )
