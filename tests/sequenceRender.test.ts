import { test, expect } from 'vitest'
import { mkdirSync, copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createCanvas, Image } from '@napi-rs/canvas'
import { join } from 'node:path'
import { example } from './examplePipeline'
import { active, contentLength } from '../src/shared/project'
import { createTimeRemapPlan, applyTimeRemapPlan } from '../src/shared/time/plan'
import { defaults } from '../src/shared/time/model'
import { createCameraMotionPlan, applyCameraMotionPlan } from '../src/shared/camera/plan'
import { defaults as camera } from '../src/shared/camera/model'
import { createTransitionPlan, applyTransitionPlan, profile } from '../src/shared/transitions/plan'
import { cuts } from '../src/shared/transitions/timing'
import { createColorPlan, applyColorPlan } from '../src/shared/color/plan'
import { analyze } from '../src/shared/color/analysis'
import { createTitlePlan, applyTitlePlan, parseRows } from '../src/shared/titles/plan'
import {
  context,
  createSubtitlePlan,
  applySubtitlePlan,
  defaults as text
} from '../src/shared/subtitles/plan'
const id = 'BARA_STUDIO_BATCH_100'
test('production plans from 100 images', async () => {
  const d = join('test-output', id, 'Media')
  mkdirSync(d, { recursive: true })
  for (let i = 0; i < 100; i++) {
    const name = 'Signal' + i + '.png'
    if (!existsSync(join(d, name)))
      copyFileSync(join('test-output', 'BARA_STUDIO_LONGFORM_20MIN', 'Media', name), join(d, name))
  }
  await example(
    id,
    (put) => {
      for (let i = 0; i < 100; i++) put('Signal' + i, 'V1', i, 1)
    },
    [[id, { fps: '30', width: 640, height: 360 }, 1800]],
    false,
    (initial) => {
      initial.settings.width = 640
      initial.settings.height = 360
      const ids = active(initial)
        .tracks.find((t) => t.id === 'V1')!
        .clips.map((c) => c.id)
      const plan = createTimeRemapPlan(initial, 0, {
        ids,
        frames: 1800,
        action: 'match',
        settings: defaults(30),
        match: {
          min: 0.5,
          max: 2,
          minimum: 1,
          maximum: 90,
          strategy: 'image',
          allocation: 'equal',
          priority: ['image'],
          style: 0
        }
      })
      expect(plan.conflicts).toEqual([])
      const retimed = applyTimeRemapPlan(plan, initial, 0)
      const q = createCameraMotionPlan(retimed, 1, ids, { ...camera, still: 0 })
      const moved = applyCameraMotionPlan(retimed, 1, q)
      const ctx = createCanvas(128, 72).getContext('2d')
      const frames = new Map(
        active(moved)
          .tracks.find((t) => t.id === 'V1')!
          .clips.map((c) => {
            const img = new Image()
            img.src = readFileSync(join(d, c.name))
            ctx.drawImage(img, 0, 0, 128, 72)
            return [c.id, [{ frame: 0, stats: analyze(ctx.getImageData(0, 0, 128, 72)).stats }]] as [
              string,
              { frame: number; stats: ReturnType<typeof analyze>['stats'] }[]
            ]
          })
      )
      const color = createColorPlan(
        moved,
        2,
        {
          ids,
          method: 'reference',
          policy: 'preserve',
          mode: 'combined',
          style: 1,
          strength: 0.8,
          ref: frames.get(ids[0])![0].stats
        },
        frames
      )
      const graded = applyColorPlan(moved, 2, color)
      const a = createTransitionPlan(graded, 3, cuts(active(graded)), profile('dynamic'))
      const cut = applyTransitionPlan(graded, 3, a)
      const titles = createTitlePlan(cut, 4, parseRows('신호의 모양\n연결의 원리\n움직임의 변화', 'plain'), {
        start: 0,
        duration: 600,
        template: 1
      })
      const named = applyTitlePlan(cut, 4, titles)
      const s = context(named, 5)
      const b = createSubtitlePlan(
        s,
        s.b.tracks[0],
        Array.from({ length: 20 }, (_, i) => '연결의 형태를 비교합니다. ' + (i + 1)).join('\n'),
        { ...text(), end: 1800, estimate: true }
      )
      const book = applySubtitlePlan(s, b)
      const final = {
        ...named,
        sequences: named.sequences.map((v) => (v.id === s.sequenceId ? { ...v, captions: book } : v))
      }
      expect(contentLength(active(final))).toBe(1800)
      expect(contentLength(active(initial))).toBe(3000)
      expect(color.generatedGrades).toHaveLength(100)
      expect(a.generatedTransitions.length).toBeGreaterThan(0)
      writeFileSync(
        'verification/phase2/chain.json',
        JSON.stringify({
          camera: q.generatedMotions.length,
          transition: a.generatedTransitions.length,
          color: color.generatedGrades.length,
          titles: titles.generatedTitles.length,
          captions: b.generatedCues.length
        })
      )
      return final
    }
  )
}, 1800000)
