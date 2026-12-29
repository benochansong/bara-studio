import { test, expect } from 'vitest'
import { example } from './examplePipeline'
import { active } from '../src/shared/project'
import { preset } from '../src/shared/camera/presets'
import { makePlane, defaults } from '../src/shared/camera/model'
import {
  applyCameraMotionPlan,
  createCameraMotionPlan,
  cancelCameraMotionPlan,
  targets
} from '../src/shared/camera/plan'
import { writeFile } from 'node:fs/promises'
import { record, navigate } from '../src/renderer/src/history/core'
import { defaults as limits, startHistory } from '../src/renderer/src/history/model'
const id = 'BARA_CAMERA_MOTION_DEMO',
  bulk = 'BARA_AUTO_MOTION_100'
test(
  'Camera Motion Demo',
  async () =>
    example(
      id,
      (put) => {
        for (let i = 0; i < 12; i++) {
          const clip = put('Field ' + String(i + 1).padStart(2, '0'), 'V1', 5 * i, 5)
          const route = [0, 1, 2, 3, 18, 10, 7, 12, 36, 30, 25, 38][i]
          const c = preset(route, 150, { width: 1920, height: 1080 }, 30, 'shot' + i, 'normal')
          c.quality = false
          if (i === 4)
            c.focus = [
              { frame: 0, x: 0.44, y: 0.47 },
              { frame: 77, x: 0.57, y: 0.53 },
              { frame: 149, x: 0.49, y: 0.48 }
            ]
          if (i === 10)
            Object.assign(c.blur, {
              enabled: true,
              strength: 0.85,
              shutter: 270,
              samples: 5,
              preview: 'full'
            })
          clip.camera = c
        }
        put('Music', 'A2', 0, 60)
      },
      [
        [id, { quality: 'cq', crf: 18 }, 1800],
        [id + '_UHD', { width: 3840, height: 2160, fps: '24' }, 1395, [], 1365],
        [id + '_QHD', { width: 2560, height: 1440, fps: '25' }, 60, [], 30],
        [id + '_Vertical', { width: 1080, height: 1920, fit: 'fill', fps: '50' }, 1545, [], 1515],
        [id + '_Square', { width: 1080, height: 1080, fit: 'fill', fps: '60' }, 1330, [], 1300],
        [id + '_NTSC', { width: 1920, height: 1080, fps: '30000/1001' }, 1740, [], 1680]
      ],
      false,
      (p) => {
        p.name = id
        const asset = (s: string) => p.mediaAssets.find((a) => a.name === s + '.png')!.id
        for (const clip of active(p).tracks.flatMap((t) => t.clips)) {
          if (clip.camera && clip.camera.preset >= 30)
            clip.camera.layers = [
              makePlane(asset('Balloon'), 'Foreground', 0.54),
              makePlane(asset('Range'), 'Midground', 1),
              makePlane(clip.assetId!, 'Background', 1.85)
            ]
        }
        return p
      }
    ),
  900000
)
test('Auto motion • 100 separate image files, single undo, redo and full timeline', async () => {
  let stats = {}
  await example(
    bulk,
    (put) => {
      for (let i = 0; i < 100; i++) put('Survey ' + String(i + 1).padStart(3, '0'), 'V1', 5 * i, 5)
    },
    [[bulk, { quality: 'cq', crf: 21 }, 15000]],
    false,
    (p) => {
      p.name = bulk
      const ids = targets(p, 'images', [])
      const start = performance.now(),
        plan = createCameraMotionPlan(p, 1, ids, defaults),
        ms = performance.now() - start
      expect(plan.generatedMotions).toHaveLength(100)
      expect(createCameraMotionPlan(p, 1, ids, defaults)).toEqual(plan)
      expect(() => applyCameraMotionPlan(p, 1, cancelCameraMotionPlan(plan))).toThrow()
      const next = applyCameraMotionPlan(p, 1, plan)
      const history = record(startHistory(p), p, next, { type: 'transform', label: 'motionPreset' }, limits)
      const undo = navigate(history, next, 0)!
      expect(undo.project).toEqual(p)
      expect(navigate(undo.history, p, 1)!.project).toEqual(next)
      const choices = plan.generatedMotions.map((x) => x.motion.preset)
      const adjacent = choices.filter((x, i) => x === choices[i - 1]).length
      expect(adjacent).toBe(0)
      stats = { ms, choices, adjacent, keys: plan.generatedKeyframes, history: history.entries.length }
      return next
    }
  )
  if ('ms' in stats)
    await writeFile('test-output/' + bulk + '/Reports/Auto.json', JSON.stringify(stats, null, 2))
}, 1200000)

test('Camera on retimed real video with independent rotation axis and held ending', async () => {
  const name = 'BARA_CAMERA_VIDEO'
  const { copyFile, mkdir, constants } = await import('node:fs/promises')
  const { existsSync } = await import('node:fs')
  const dir = 'test-output/' + name + '/Media/'
  await mkdir(dir, { recursive: true })
  const { empty } = await import('../src/shared/animation/model')
  const { upsert } = await import('../src/shared/animation/commands')
  for (const f of ['Spiral.mp4', 'Music.wav'])
    if (!existsSync(dir + f))
      await copyFile('test-output/BARA_STUDIO_FIRST_RENDER/Media/' + f, dir + f, constants.COPYFILE_EXCL)
  await example(
    name,
    (put) => {
      const clip = put('Spiral', 'V1', 0, 3, 1, 1.5)
      clip.animation = empty()
      upsert(clip.animation, 'rotation', 0, -5)
      upsert(clip.animation, 'rotation', 89, 5)
      clip.camera = preset(12, 90, { width: 1920, height: 1080 }, 30, 'video')
      const held = put('Spiral', 'V1', 3, 1, 5.5, 1, true)
      held.camera = preset(1, 30, { width: 1920, height: 1080 }, 30, 'held')
      put('Music', 'A2', 0, 4)
    },
    [[name, { quality: 'cq', crf: 18 }, 120]]
  )
}, 120000)
