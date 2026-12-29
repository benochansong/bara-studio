import { it } from 'vitest'
import type { Options } from '../src/shared/engine'
import { example } from './examplePipeline'
const settings: [string, Partial<Options>, number, string[]?][] = [
  ['BARA_STUDIO_FIRST_RENDER', { quality: 'cq', crf: 18 }, 1800],
  ...['A1_Narration', 'A2_Music', 'A3_SFX', 'A4_Ambience', 'Full_Mix'].map(
    (name, i): [string, Partial<Options>, number, string[]] => [
      'BARA_STUDIO_' + name,
      { format: 'wav', audio: 'pcm_s24le' },
      1800,
      i < 4 ? ['A' + (i + 1)] : []
    ]
  ),
  ['BARA_STUDIO_SHORTS_TEST', { width: 1080, height: 1920 }, 90],
  ['BARA_STUDIO_4K_TEST', { width: 3840, height: 2160 }, 60],
  [
    'BARA_STUDIO_WEBM_TEST',
    { format: 'webm', video: 'libvpx-vp9', audio: 'libopus', width: 1280, height: 720 },
    90
  ]
]
it(
  'BARA STUDIO FIRST RENDER real pipeline',
  () =>
    example(
      'BARA_STUDIO_FIRST_RENDER',
      (put) => {
        put('Atmosphere', 'V1', 0, 5)
        put('Intro', 'V3', 0, 5)
        put('Spiral', 'V1', 5, 5)
        put('Wave', 'V1', 10, 5, 2)
        put('Plate', 'V1', 15, 10)
        put('Orbit', 'V2', 15, 10)
        put('Signal', 'V3', 17, 8, 0, 1, false, { opacity: 68 })
        put('Wave', 'V1', 25, 10)
        put('Spiral', 'V2', 25, 10, 0, 1, false, {
          scaleX: 65,
          scaleY: 65,
          x: 300,
          opacity: 88,
          left: 40,
          right: 3,
          top: 5,
          bottom: 5,
          rotation: -6
        })
        put('Signal', 'V3', 25, 10, 0, 1, false, { scaleX: 68, scaleY: 68, x: 300, opacity: 85 })
        put('Spiral', 'V1', 35, 4, 0, 0.5)
        put('Spiral', 'V1', 39, 4, 2, 2)
        put('Spiral', 'V1', 43, 2, 8, 1, true)
        put('Slow', 'V2', 35, 4)
        put('Fast', 'V2', 39, 4)
        put('Still', 'V2', 43, 2)
        put('Meters', 'V1', 45, 10)
        put('Atmosphere', 'V1', 55, 5, 5)
        put('End', 'V3', 55, 5)
        for (let i = 2; i <= 6; i++) put('Chapter ' + i, 'V4', 5 + (i - 2) * 10, 10)
        for (const t of [5, 15, 30, 45, 55]) put('Flash', 'V5', t, 0.2)
        put('Narration Test', 'A1', 45.5, 9)
        put('Music', 'A2', 0, 60)
        for (const t of [0, 5, 15, 30, 45, 55]) put('SFX', 'A3', t, 1)
        put('Ambience', 'A4', 12, 40)
      },
      settings,
      true
    ),
  900000
)
