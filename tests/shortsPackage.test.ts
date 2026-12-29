import { test, expect } from 'vitest'
import { resolve, join, basename, relative, dirname } from 'node:path'
import {
  existsSync,
  readFileSync,
  writeFileSync,
  copyFileSync,
  constants,
  mkdirSync,
  realpathSync
} from 'node:fs'
import { decode, encode, rebase } from '../src/main/services/files'
import { active, type Project } from '../src/shared/project'
import { summary, files, quality } from '../src/shared/shorts/report'
import { outputKey } from '../src/shared/production/pipeline'
import { materials } from '../src/shared/oneclick/report'
const parent = resolve('test-output/Shorts48'),
  dest = join(parent, 'Delivery')
const checked = (f: string) => {
  const absolute = realpathSync(f)
  expect(relative(resolve('test-output'), absolute)).not.toMatch(/^(?:\.\.|[a-z]:)/i)
  return absolute
}
const copy = (file: string, target: string) => {
  mkdirSync(dirname(target), { recursive: true })
  if (!existsSync(target)) copyFileSync(checked(file), target, constants.COPYFILE_EXCL)
  expect(readFileSync(checked(target)).equals(readFileSync(checked(file)))).toBe(true)
}
function save(f: string, body: string) {
  mkdirSync(dirname(f), { recursive: true })
  if (!existsSync(f)) writeFileSync(f, body, { flag: 'wx' })
}
test.skipIf(!process.env.BARA_SHORTS_PACKAGE)(
  'package only verified local examples with portable media',
  () => {
    const items = JSON.parse(readFileSync(join(parent, 'Shorts_Production_Report.json'), 'utf8'))
    const media = new Map<string, string>(),
      batch: { p: Project; files: string[] }[] = []
    expect(items).toHaveLength(22)
    for (const row of items) {
      const [movie, project] = row.files,
        root = resolve(project, '../..')
      const file = join(dest, basename(project)),
        id = basename(file, '.barastudio'),
        video = join(dest, 'Videos', basename(movie))
      const p = decode(readFileSync(checked(project), 'utf8')),
        rev = outputKey(p)
      expect(active(p).shorts?.id).toBe(row.id)
      for (const m of p.mediaAssets) {
        const src = checked(m.absolutePath)
        let target = media.get(src)
        if (!target) {
          target = join(dest, 'Media', String(media.size + 1).padStart(3, '0') + '_' + basename(src))
          copy(src, target)
          media.set(src, target)
        }
        m.absolutePath = target
      }
      const portable = encode(rebase(p, file))
      save(file, portable)
      if (id === 'Shorts_Ranking') save(join(dest, 'Shorts_Sample_Project.barastudio'), portable)
      copy(movie, video)
      copy(join(root, 'Check48.png'), join(dest, 'Frames', id + '.png'))
      copy(join(root, 'Decode48.json'), join(dest, 'Reports', id, 'Decode.json'))
      const q = decode(readFileSync(file, 'utf8'))
      expect(quality(q).errors).toEqual([])
      expect(outputKey(q)).toBe(rev)
      for (const m of q.mediaAssets) expect(existsSync(join(dest, m.relativePath))).toBe(true)
      const log = JSON.parse(readFileSync(join(root, 'Reports/Render_Report.json'), 'utf8'))
      const docs = {
        ...materials(q, basename(movie), {
          bytes: log.bytes,
          renderMs: log.elapsedMs,
          encoder: log.encoder,
          loudness: log.outputLoudness
        }),
        ...files(q)
      }
      for (const [path, body] of Object.entries(docs)) {
        if (
          path.endsWith('.srt') ||
          path.startsWith('08_Reports/Shorts/') ||
          path.endsWith('Usage_Report.json')
        )
          save(join(dest, 'Reports', id, basename(path)), body)
      }
      batch.push({ p: q, files: [relative(dest, video), relative(dest, file)] })
    }
    for (const [path, body] of Object.entries(summary(batch))) save(join(dest, path), body)
  },
  120000
)
