import { test } from 'vitest'
import { example } from './examplePipeline'
import { empty, type Field, type Mode } from '../src/shared/animation/model'
import { upsert } from '../src/shared/animation/commands'
import type { TimelineClip } from '../src/shared/project'
const id = 'BARA_STUDIO_ANIMATION_TEST'
function keys(c: TimelineClip, f: Field | 'scale', pairs: number[][], mode: Mode = 'ease-in-out') {
  const a = (c.animation ??= empty())
  for (const [n, v, incoming, outgoing] of pairs) {
    for (const k of f === 'scale' ? (['scaleX', 'scaleY'] as const) : [f]) {
      const m = upsert(a, k, n, v, mode)
      if (mode === 'cubic-bezier') m.easing = { x1: 0.25, y1: 0.05, x2: 0.7, y2: 1.09 }
      if (incoming !== undefined) Object.assign(m, { incoming, outgoing })
    }
  }
}
test(
  'BARA STUDIO ANIMATION TEST real timeline and streamed render',
  async () =>
    example(
      id,
      (put) => {
        put('Atmosphere', 'V1', 0, 5)
        const intro = put('Identity', 'V2', 0, 5)
        keys(intro, 'opacity', [
          [0, 0],
          [34, 1],
          [116, 1],
          [149, 0]
        ])
        keys(intro, 'scale', [
          [0, 80],
          [149, 100]
        ])
        put('Currents', 'V1', 5, 35)
        put('Coordinates', 'V5', 5, 35)
        const slide = put('Beacon', 'V2', 5, 5)
        keys(slide, 'x', [
          [0, -1250],
          [70, 0],
          [80, 0],
          [149, 1250]
        ])
        const zoom = put('Beacon', 'V2', 10, 5)
        keys(zoom, 'scale', [
          [0, 100],
          [75, 130],
          [149, 105]
        ])
        const spin = put('Beacon', 'V2', 15, 5)
        keys(spin, 'rotation', [
          [0, 0],
          [149, 720]
        ])
        for (let i = 0; i < 3; i++) {
          const layer = put('Contour ' + i, 'V' + (2 + i), 20, 5, 0, 1, false, { x: (i - 1) * 430 })
          keys(layer, 'opacity', [
            [0, 0],
            [33 + i * 24, 1],
            [90 + i * 10, 1],
            [149, 0]
          ])
        }
        const map = put('Current map', 'V2', 25, 5)
        keys(map, 'right', [
          [0, 99],
          [94, 0]
        ])
        keys(map, 'opacity', [
          [0, 0],
          [32, 1]
        ])
        const legend = put('Chart key', 'V3', 25, 5)
        keys(legend, 'bottom', [
          [0, 99],
          [50, 94],
          [145, 0]
        ])
        keys(legend, 'opacity', [
          [0, 0],
          [44, 1]
        ])
        const path = put('Beacon', 'V2', 30, 10, 0, 1, false, { scaleX: 62, scaleY: 62 })
        keys(
          path,
          'x',
          [
            [0, -730, 0, 190],
            [95, -260, -220, 220],
            [202, 334, -245, 245],
            [299, 727, -60, 0]
          ],
          'cubic-bezier'
        )
        keys(path, 'y', [
          [0, 204, 0, -180],
          [95, -226, 0, 0],
          [202, 237, 0, 0],
          [299, -245, 300, 0]
        ])
        keys(path, 'rotation', [
          [0, -50],
          [95, 0],
          [150, 48],
          [202, 0],
          [299, -75]
        ])
        path.animation!.spatial = true
        const bg = put('Currents', 'V1', 40, 8)
        keys(
          bg,
          'scale',
          [
            [0, 100],
            [239, 119]
          ],
          'linear'
        )
        const aux = put('Current map', 'V2', 40, 8)
        keys(
          aux,
          'x',
          [
            [0, -1750],
            [102, 0]
          ],
          'cubic-bezier'
        )
        const top = put('Beacon', 'V3', 40, 8)
        keys(
          top,
          'scale',
          [
            [0, 5],
            [55, 5],
            [133, 105],
            [218, 80]
          ],
          'cubic-bezier'
        )
        keys(
          top,
          'opacity',
          [
            [0, 0],
            [45, 1],
            [227, 0]
          ],
          'hold'
        )
        keys(top, 'rotation', [
          [0, -180],
          [205, 20]
        ])
        keys(top, 'anchorX', [
          [0, 0],
          [239, 48]
        ])
        keys(top, 'flipY', [
          [0, 0],
          [190, 1]
        ])
        put('Currents', 'V1', 48, 7)
        const fig = put('Current map', 'V2', 48, 7)
        keys(
          fig,
          'scale',
          [
            [0, 96],
            [209, 114]
          ],
          'linear'
        )
        keys(fig, 'x', [
          [0, 446],
          [209, 191]
        ])
        keys(fig, 'opacity', [
          [0, 0],
          [32, 1],
          [187, 1],
          [209, 0]
        ])
        const notes = put('Readout', 'V3', 48, 7)
        keys(notes, 'opacity', [
          [0, 0],
          [40, 1],
          [179, 1],
          [209, 0]
        ])
        const last = put('Atmosphere', 'V1', 55, 5, 5)
        keys(last, 'opacity', [
          [0, 1],
          [115, 1],
          [149, 0]
        ])
        const outro = put('Identity', 'V2', 55, 5)
        keys(outro, 'scale', [
          [0, 70],
          [110, 100]
        ])
        keys(outro, 'rotation', [
          [0, -10],
          [85, 0]
        ])
        keys(outro, 'opacity', [
          [0, 0],
          [30, 1],
          [100, 1],
          [149, 0]
        ])
        put('Music', 'A2', 0, 60)
      },
      [
        [id, { quality: 'cq', crf: 18 }, 1800],
        [id + '_60FPS', { fps: '60', width: 1280, height: 720 }, 955, [], 910]
      ]
    ),
  900000
)
