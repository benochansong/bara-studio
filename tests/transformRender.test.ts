import { it } from 'vitest'
import { example } from './examplePipeline'
import { initialTransform as zero, type Transform } from '../src/shared/project'
import { preset } from '../src/shared/transformTools'
import { setAnchor } from '../src/shared/geometry'
const id = 'BARA_STUDIO_TRANSFORM_TEST'
const frame = { width: 1920, height: 1080 }
const layout = (name: Parameters<typeof preset>[1]) => preset({ id, t: zero, frame, src: frame }, name)
it(
  'renders ten scenes of static transform attributes through the timeline',
  () =>
    example(
      id,
      (put) => {
        put('Atmosphere', 'V1', 0, 5)
        put('Start', 'V2', 0, 5)
        for (let n = 1; n <= 6; n++) {
          put('Board ' + n, 'V1', 5 * n, 5)
          for (let i = 0; i < (n === 4 ? 4 : 3); i++) {
            let t: Partial<Transform> = { x: (i - 1) * 560, y: 50 }
            if (n === 1) t = { x: (i - 1) * 640, y: (i - 1) * 244 }
            if (n === 2) t = { ...t, scaleX: 50 + i * 50, scaleY: 50 + i * 50 }
            if (n === 3) t = setAnchor({ ...zero, ...t, rotation: [15, 45, 90][i] }, { x: -96, y: 45 })
            if (n === 4) t = { ...t, x: (i - 1.5) * 440, opacity: 25 * (i + 1), scaleX: 90, scaleY: 90 }
            if (n === 5)
              t = {
                ...t,
                left: i === 0 ? 50 : i === 2 ? 45 : 0,
                right: i === 1 ? 50 : i === 2 ? 45 : 0,
                x: t.x! + (i === 0 ? -130 : i === 1 ? 130 : 0),
                scaleX: 130,
                scaleY: 130
              }
            if (n === 6) t = { ...t, scaleX: i === 1 ? -100 : 100, scaleY: i === 2 ? -100 : 100 }
            put('Card ' + (i + 1), 'V' + (i + 2), n * 5, 5, 0, 1, false, t)
          }
        }
        put('Spiral', 'V1', 35, 10)
        put('Wave', 'V2', 35, 10, 0, 1, false, layout('pipBR'))
        put('PIP', 'V3', 35, 10)
        for (const [i, n] of ['Wave', 'Plate', 'Spiral', 'Orbit'].entries())
          put(
            n,
            'V' + (i + 1),
            45,
            10,
            0,
            1,
            false,
            layout((['gridTL', 'gridTR', 'gridBL', 'gridBR'] as const)[i])
          )
        put('Panels', 'V5', 45, 10)
        put('Atmosphere', 'V1', 55, 5, 5)
        put('Finish', 'V2', 55, 5)
        put('Music', 'A2', 0, 60)
      },
      [
        [id, { quality: 'cq', crf: 18 }, 1800],
        [id + '_4K', { width: 3840, height: 2160 }, 540, [], 480]
      ]
    ),
  900000
)
