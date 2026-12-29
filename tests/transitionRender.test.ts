import { test, expect } from 'vitest'
import { example } from './examplePipeline'
import { active, contentLength, type Project } from '../src/shared/project'
import { standard } from '../src/shared/transitions/registry'
import { place, cuts, checkLinks } from '../src/shared/transitions/timing'
import {
  createTransitionPlan,
  applyTransitionPlan,
  profile,
  previewTransitionPlan,
  cancelTransitionPlan
} from '../src/shared/transitions/plan'
import { preset } from '../src/shared/camera/presets'
import { makePlane, defaults } from '../src/shared/camera/model'
import { createCameraMotionPlan, applyCameraMotionPlan, targets } from '../src/shared/camera/plan'
import { record, navigate } from '../src/renderer/src/history/core'
import { defaults as limits, startHistory } from '../src/renderer/src/history/model'
import { empty } from '../src/shared/animation/model'
import { upsert } from '../src/shared/animation/commands'
import { writeFileSync } from 'node:fs'
const id = 'BARA_TRANSITION_DEMO',
  show = 'BARA_TRANSITION_SHOWCASE',
  bulk = 'BARA_AUTO_TRANSITION_100'
const image = (n: number) => 'Cut ' + String((n % 12) + 1).padStart(2, '0')
function attach(p: Project, presets: number[], name: string) {
  p.name = name
  const seq = active(p),
    points = cuts(seq, true).filter(
      (c) => c.track.id === 'V1' && ((c.out && c.into) || c.frame === 0 || c.frame === contentLength(seq))
    )
  expect(points).toHaveLength(presets.length)
  seq.transitions = points.map((c, i) =>
    place(p, c, { ...standard(presets[i], 30), durationFrames: name === show ? 11 : 15 })
  )
  expect(checkLinks(p)).toBe(true)
  return p
}
test(
  'Transitions • demo with camera, two real videos, UI-safe overlay and continuous audio',
  async () =>
    example(
      id,
      (put) => {
        for (let i = 0; i < 12; i++) {
          const video = i === 2 || i === 3
          const clip = put(video ? (i === 2 ? 'Spiral' : 'Wave') : image(i), 'V1', i * 5, 5, video ? 2 : 0)
          if ([0, 3, 4, 7, 10].includes(i))
            clip.camera = preset(i === 7 ? 30 : 0, 150, { width: 1920, height: 1080 }, 30, 'lens' + i)
          if (i === 4) {
            clip.animation = empty()
            upsert(clip.animation, 'rotation', 0, -2)
            upsert(clip.animation, 'rotation', 149, 2)
          }
        }
        put('Continuity', 'V2', 0, 60)
        put('Music', 'A2', 0, 60)
        for (let i = 0; i < 7; i++) put('Narration Test', 'A1', i * 9, Math.min(9, 60 - i * 9))
      },
      [
        [id, { quality: 'cq', crf: 18 }, 1800],
        [id + '_720', { width: 1280, height: 720, fps: '24' }, 165, [], 135],
        [id + '_QHD', { width: 2560, height: 1440, fps: '25' }, 615, [], 585],
        [id + '_4K', { width: 3840, height: 2160, fps: '60' }, 1665, [], 1635],
        [id + '_Vertical', { width: 1080, height: 1920, fit: 'fill', fps: '50' }, 1515, [], 1485],
        [id + '_Square', { width: 1080, height: 1080, fit: 'fill', fps: '30000/1001' }, 1365, [], 1335]
      ],
      false,
      (p) => {
        const scene = active(p)
          .tracks.find((t) => t.id === 'V1')!
          .clips.find((c) => c.camera?.preset === 30)!
        scene.camera!.layers = [
          makePlane(p.mediaAssets.find((a) => a.name === 'Balloon.png')!.id, 'Front', 0.8),
          makePlane(scene.assetId!, 'Rear', 1.7)
        ]
        return attach(p, [9, 1, 2, 11, 20, 31, 39, 44, 49, 54, 27, 58, 10], id)
      }
    ),
  900000
)
test(
  'Transitions • 60 presets on the actual timeline',
  async () =>
    example(
      show,
      (put) => {
        for (let i = 0; i < 59; i++) put(image(i), 'V1', i, 1)
      },
      [[show, { width: 1280, height: 720 }, 1770]],
      false,
      (p) => {
        p.settings.width = 1280
        p.settings.height = 720
        return attach(
          p,
          [9, ...Array.from({ length: 60 }, (_, i) => i + 1).filter((i) => i !== 9 && i !== 10), 10],
          show
        )
      }
    ),
  900000
)
test(
  'Transitions • full 500 s batch, reproducible cameras, cancel, undo and redo',
  async () =>
    example(
      bulk,
      (put) => {
        for (let i = 0; i < 100; i++) put('Survey ' + String(i + 1).padStart(3, '0'), 'V1', i * 5, 5)
      },
      [[bulk, { quality: 'cq', crf: 21 }, 15000]],
      false,
      (p) => {
        p.name = bulk
        const before = applyCameraMotionPlan(
          p,
          1,
          createCameraMotionPlan(p, 1, targets(p, 'images', []), defaults)
        )
        const points = cuts(active(before))
        expect(points).toHaveLength(99)
        const settings = profile('cinematic')
        const r = createTransitionPlan(before, 2, points, settings)
        expect(createTransitionPlan(before, 2, points, settings)).toEqual(r)
        expect(() => applyTransitionPlan(before, 2, cancelTransitionPlan(r))).toThrow()
        const after = applyTransitionPlan(before, 2, r)
        expect(active(after)).toEqual(active(previewTransitionPlan(before, 2, r)))
        const history = record(
          startHistory(before),
          before,
          after,
          { type: 'transform', label: 'transitionBatch' },
          limits
        )
        const undo = navigate(history, after, 0)!
        expect(undo.project).toEqual(before)
        expect(navigate(undo.history, before, 1)!.project).toEqual(after)
        expect(contentLength(active(after))).toBe(15000)
        writeFileSync(
          'verification/transitions/auto.json',
          JSON.stringify(
            {
              total: points.length,
              plain: r.plain.length,
              ids: r.generatedTransitions.map((t) => [t.cutFrame, t.presetId, t.durationFrames])
            },
            null,
            2
          )
        )
        return after
      }
    ),
  1800000
)
