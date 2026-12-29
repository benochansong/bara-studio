import { test, expect } from 'vitest'
import { mkdtemp, mkdir, copyFile, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { examples } from '../src/shared/starters'
import { make60 } from './showcase60'
import { encode, decode, rebase } from '../src/main/services/files'
import { example } from './examplePipeline'
import { run59 } from './validate59'
const parent = await mkdtemp(resolve('test-output/Showcase60-'))
console.log(parent)
for (const id of [...examples, 'Demo'] as const)
  test(
    id,
    async () => {
      const { p, file, n, root } = await make60(parent, id)
      expect(p.name.length).toBeGreaterThan(1)
      if (id === 'Demo') return
      const width = p.settings.width,
        height = p.settings.height
      if (process.env.BARA_SAMPLE_RENDER === '1') {
        await example(
          id,
          () => {},
          [[id, { width, height, fps: '30', crf: 19, speed: 'veryfast' }, n]],
          false,
          undefined,
          parent,
          { hardware: false }
        )
        const cover = resolve('src/renderer/src/desktop/covers')
        await mkdir(cover, { recursive: true })
        run59('ffmpeg', [
          '-y',
          '-ss',
          id === 'News' ? '15' : '2',
          '-i',
          join(root, 'Exports', id + '.mp4'),
          '-frames:v',
          '1',
          '-vf',
          'scale=512:288:force_original_aspect_ratio=increase,crop=512:288',
          '-q:v',
          '2',
          join(cover, id + '.jpg')
        ])
        const dst = resolve('resources/examples', id)
        await mkdir(join(dst, 'Media'), { recursive: true })
        const virtual = 'C:\\BARA\\Samples\\' + id
        for (const a of p.mediaAssets) {
          await copyFile(a.absolutePath, join(dst, 'Media', a.name))
          a.absolutePath = join(virtual, 'Media', a.name)
          a.copiedFrom = null
          a.thumbnailKey = null
        }
        const data = encode(rebase(p, join(virtual, id + '.barastudio')))
        expect(data.toLowerCase()).not.toContain('users')
        expect(data).not.toContain(file)
        decode(data)
        await writeFile(join(dst, id + '.barastudio'), data)
      }
    },
    1800000
  )
