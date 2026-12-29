import { expect, test } from 'vitest'
import { join, resolve } from 'node:path'
import { copyFileSync, existsSync, mkdirSync, writeFileSync, constants } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { active } from '../src/shared/project'
import { cloneSequence } from '../src/renderer/src/timeline/commands'
import { analyzeSequence } from '../src/shared/cinematic/analyze'
import { follow } from '../src/shared/cinematic/vision'
import { generate } from '../src/shared/cinematic/planner'
import { applyPlans } from '../src/shared/cinematic/compiler'
import { base, depthDefaults, region, trackDefaults } from '../src/shared/cinematic/schema'
import { example } from './examplePipeline'
import { ff, home, fixtures, locationAt } from './fixtures/cameraPlate'
const parent = 'test-output/Camera42'
for (const name of ['Original', 'Cinematic', 'Parallax', 'Tracking', 'Shorts'])
  test.runIf(process.env.BARA_CAMERA_EXPORT === '1')(
    name,
    async () => {
      const id = 'Camera_' + name,
        root = resolve(parent, id),
        media = join(root, 'Media'),
        short = name === 'Shorts',
        video = short || name === 'Tracking',
        length = short ? 60 : 10
      await fixtures()
      mkdirSync(media, { recursive: true })
      const copy = (from: string, to: string) => {
        if (!existsSync(join(media, to))) copyFileSync(from, join(media, to), constants.COPYFILE_EXCL)
      }
      const src = video ? 'Sensor.mp4' : 'Stage.png'
      copy(join(home, src), src)
      copy('test-output/Director41/Comparison/Director_Test_Original/Media/27-0028-Room Tone.wav', 'Tone.wav')
      const format = short ? { width: 1080, height: 1920 } : { width: 1280, height: 720 }
      await example(
        id,
        (put) => {
          put(video ? 'Sensor' : 'Stage', 'V1', 0, length)
          for (let i = 0; i < length; i += 20) put('Tone', 'A1', i, Math.min(20, length - i))
        },
        [[id, { ...format, fps: '30', crf: 17, speed: 'veryfast' }, length * 30]],
        false,
        async (p) => {
          Object.assign(p.settings, { width: 1280, height: 720 })
          if (name === 'Original') return p
          const a = analyzeSequence(p),
            r = a.rows[0],
            start = locationAt(video ? 0 : 75),
            b = { x: start.x - 0.075, y: start.y - 0.135, w: 0.15, h: 0.27 }
          let list = [region(b, 'Machine')]
          if (video) {
            const frames = execFileSync(
              ff,
              [
                '-v',
                'error',
                '-i',
                join(media, src),
                '-t',
                String(length),
                '-vf',
                'fps=10:start_time=0,scale=224:126',
                '-pix_fmt',
                'rgba',
                '-f',
                'rawvideo',
                'pipe:1'
              ],
              { maxBuffer: 90000000, windowsHide: true }
            )
            const stride = 224 * 126 * 4
            const times = Array.from({ length: length * 10 }, (_, i) => i / 10)
            list = await follow(
              times,
              0,
              'Both',
              list,
              trackDefaults,
              async (time) => ({
                width: 224,
                height: 126,
                data: new Uint8ClampedArray(
                  frames.buffer,
                  frames.byteOffset + Math.round(time * 10) * stride,
                  stride
                )
              }),
              new AbortController().signal
            )
            const errors = list[0].samples.map((s) => {
              const pt = locationAt(s.time * 30)
              return Math.hypot(s.x - pt.x, s.y - pt.y)
            })
            console.log(
              name,
              'tracking error',
              Math.max(...errors),
              list[0].samples.filter((s) => s.confidence < 0.49).length
            )
            expect(Math.max(...errors)).toBeLessThan(0.04)
          }
          const depth =
            name === 'Parallax'
              ? {
                  ...depthDefaults,
                  zones: [
                    { box: { x: 0, y: 0.42, w: 1, h: 0.08 }, value: 0.38 },
                    { box: b, value: 1 }
                  ]
                }
              : undefined
          const q = generate(
            a,
            r,
            {
              ...base,
              composition: 'Center',
              emotion: 'Determination',
              tracking: { ...trackDefaults, dead: 0.002, response: 1, smooth: 0.12, ahead: 0.05 }
            },
            list,
            video ? 36 : undefined,
            undefined,
            format,
            depth
          )
          q.status = 'Approved'
          console.log(name, q.camera.direction?.route, q.warnings)
          const out = applyPlans(p, [q], [], short ? cloneSequence : undefined)
          if (short) expect(out.sequences.find((s) => s.id === active(p).id)).toEqual(active(p))
          writeFileSync(join(root, 'Review.json'), JSON.stringify(q))
          return out
        },
        parent
      )
    },
    1800000
  )
