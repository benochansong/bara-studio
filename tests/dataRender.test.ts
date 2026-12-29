import { test, expect } from 'vitest'
import { demo, sizes, type Name } from './fixtures/data44'
import { example } from './examplePipeline'
import { active, contentLength, sequenceSettings } from '../src/shared/project'
import { encode, decode, rebase } from '../src/main/services/files'
import { exportGraphic } from '../src/main/render/graphics'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
const root =
  process.env.BARA_TOP10 === '1'
    ? 'test-output/Data44_Top10'
    : 'test-output/Data44' + (process.env.BARA_DATA_REVIEW === '1' ? '_Review' : '')
for (const name of Object.keys(sizes) as Name[])
  test.runIf(process.env.BARA_DATA === '1')(
    name,
    async () => {
      const id = 'Data_' + name,
        dir = resolve(root, id),
        file = join(dir, id + '.barastudio')
      mkdirSync(dir, { recursive: true })
      if (!existsSync(file)) writeFileSync(file, encode(rebase(demo(name), file)), { flag: 'wx' })
      const p = decode(readFileSync(file, 'utf8')),
        frames = sizes[name],
        { width, height } = sequenceSettings(p)
      expect(contentLength(active(p))).toBe(frames)
      const clip = active(p)
        .tracks.flatMap((t) => t.clips)
        .find((c) => c.type === 'text')!
      if (clip.type !== 'text') throw Error()
      const d = clip.text.motionGraphic!
      for (const [path, n] of [
        [join(dir, 'Preview.png'), Math.round((clip.durationFrames - 1) * 0.88)],
        ...(name === 'BarChart' ? [[resolve(root, 'Data_Transparent.png'), 299] as const] : [])
      ] as const) {
        if (!existsSync(path)) {
          if (n === 299) d.visualization!.panels[0].transparent = true
          await exportGraphic(d, path, 'png', n)
        }
      }
      if (process.env.BARA_DATA_RENDER === '1')
        await example(
          id,
          () => {},
          [[id, { width, height, fps: '30', speed: 'veryfast', crf: 18 }, frames]],
          false,
          undefined,
          root
        )
    },
    7200000
  )
