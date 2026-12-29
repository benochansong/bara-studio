import { test, expect } from 'vitest'
import { join, resolve, dirname } from 'node:path'
import { readFile, mkdtemp, mkdir } from 'node:fs/promises'
import { installExample } from '../../src/main/services/examples'
import { ProjectFiles, History } from '../../src/main/services/history'
import { decode, encode } from '../../src/main/services/files'
import { starter, starterNames, examples } from '../../src/shared/starters'
import { active, newProject, contentLength } from '../../src/shared/project'
import { createHash } from 'node:crypto'

const base = resolve('resources/examples')
const root = async () => {
  const dir = resolve('test-output')
  await mkdir(dir, { recursive: true })
  const folder = await mkdtemp(join(dir, 'Release60-'))
  const history = new History(join(folder, 'profile'))
  await history.load()
  return { folder, files: new ProjectFiles(history) }
}
test.each(examples)(
  'sample %s produces independent, editable, offline files',
  async (id) => {
    const { folder, files } = await root()
    const input = join(base, id, id + '.barastudio')
    const original = await readFile(input, 'utf8')
    const copy = await installExample(base, id, folder, files)
    const p = decode(await readFile(copy.path, 'utf8'))
    expect(p.id).not.toBe(decode(original).id)
    expect(contentLength(active(p))).toBe(['Welcome', 'Shorts'].includes(id) ? 450 : 900)
    for (const a of p.mediaAssets) {
      expect(dirname(a.absolutePath)).toBe(join(dirname(copy.path), 'Media'))
      const hash = async (file: string) =>
        createHash('sha256')
          .update(await readFile(file))
          .digest('hex')
      expect(await hash(a.absolutePath)).toBe(await hash(join(base, id, a.relativePath!)))
    }
    p.name = 'Saved copy'
    await files.save(copy.path, p, true)
    expect(await readFile(input, 'utf8')).toBe(original)
  },
  30000
)
test('reject non-sample project paths', async () => {
  const { folder, files } = await root()
  await expect(installExample(base, '../News', folder, files)).rejects.toThrow()
})
test.each(starterNames)('editable starter %s survives save and reopen', (id) => {
  for (const ko of [true, false]) {
    const s = active(decode(encode(starter(newProject('Test'), id, ko))))
    expect(s.captions?.tracks.length).toBeGreaterThan(0)
    expect(s.tracks.find((t) => t.id === 'A1')?.name).toBe(ko ? '내레이션' : 'Narration')
    if (id === 'children60') expect(s.captions?.tracks[0].languageCode).toBe('en')
    if (id !== 'report60') expect(s.tracks.find((t) => t.id === 'V4')!.clips.length).toBeGreaterThan(0)
  }
})
