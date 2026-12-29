import { test, expect } from 'vitest'
import { copyFile, mkdir, readFile, writeFile, stat, realpath } from 'node:fs/promises'
import { constants, existsSync } from 'node:fs'
import { resolve, join, basename, extname, relative, isAbsolute } from 'node:path'
import { encode, decode, rebase, readProject } from '../src/main/services/files'
import { outputKey } from '../src/shared/production/pipeline'
const root = resolve('test-output')
const names = [
  'Phase4/Production_Demo_03M/Exports/Production_Demo_03M',
  'Balanced_Growth_Production/Reviewed',
  'Career_Guide_Production/Career_Guide_Production',
  'Full_Production_20M/Exports/Full_Production_20M',
  'AI_Shorts_60/Exports/AI_Shorts_60'
]
for (const item of names)
  test(
    'Portable local test materials · ' + item,
    async () => {
      const file = resolve(root, item + '.barastudio')
      const p = decode(await readFile(file, 'utf8')),
        key = outputKey(p)
      const name = item.split('/').find((x) => x.includes('_'))!
      const dir = join(root, 'Phase4_Ready', name)
      const dest = join(dir, name + '.barastudio')
      if (!existsSync(dest)) {
        await mkdir(join(dir, 'Media'), { recursive: true })
        for (const [i, a] of p.mediaAssets.entries()) {
          const original = await realpath(a.absolutePath),
            local = relative(root, original)
          if (
            local.startsWith('..') ||
            isAbsolute(local) ||
            !['local', 'aiGenerated'].includes(a.source.type)
          )
            throw Error('Not a local test fixture')
          const base = basename(original)
          const target = join(dir, 'Media', String(i + 1).padStart(4, '0') + '-' + base)
          expect(extname(base).toLowerCase()).toBe(a.extension)
          await copyFile(original, target, constants.COPYFILE_EXCL)
          expect((await stat(target)).size).toBe(a.bytes)
          a.absolutePath = target
        }
        await writeFile(dest, encode(rebase(p, dest)), { flag: 'wx' })
      }
      const { project, offline } = await readProject(dest)
      expect(offline).toEqual([])
      expect(outputKey(project)).toBe(key)
      expect(project.mediaAssets.every((x) => x.absolutePath.startsWith(join(dir, 'Media')))).toBe(true)
      console.log(name, project.mediaAssets.length, 'references in Media')
    },
    120000
  )
