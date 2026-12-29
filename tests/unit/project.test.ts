import { it, expect, beforeEach, afterEach } from 'vitest'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtemp, readFile, writeFile, mkdir, rm } from 'node:fs/promises'
import { active, newProject, projectSchema, defaults, validName } from '../../src/shared/project'
import { History, ProjectFiles, record } from '../../src/main/services/history'
import {
  decode,
  encode,
  locateMedia,
  readProject,
  reference,
  withExtension
} from '../../src/main/services/files'
import { commitProject, modify, seek, useProjectStore, zoomBy } from '../../src/renderer/src/stores/editor'
import { finishSave } from '../../src/renderer/src/features/projects'
let root: string, path: string, history: History, files: ProjectFiles
const p = newProject('기술직의 미래 7가지', defaults, true)
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'bara 한글 '))
  path = join(root, p.name + '.barastudio')
  history = new History(join(root, 'userData'))
  await history.load()
  files = new ProjectFiles(history)
})
afterEach(() => rm(root, { recursive: true, force: true }))
it('serializes the versioned envelope', () =>
  expect(JSON.parse(encode(p)).format).toBe('BARA_STUDIO_PROJECT'))
it('decodes all fields', () => expect(decode(encode(p))).toEqual(p))
it('round trips a Korean file in a directory with spaces', async () => {
  const saved = await files.save(path, p, false)
  expect((await readProject(path)).project).toEqual(saved)
})
it('extends names once', () => expect(withExtension(withExtension('file'))).toBe('file.barastudio'))
it.each(['', 'bad json', '{}', '{"format":"OTHER"}'])('rejects damage %s', (text) =>
  expect(() => decode(text)).toThrow()
)
it.each([0, 2])('rejects schema %s', (schemaVersion) =>
  expect(() => decode(JSON.stringify({ ...JSON.parse(encode(p)), schemaVersion }))).toThrow()
)
it.each(['CON', 'NUL.txt', 'com1', 'bad/dir', 'a.', ''])('rejects Windows name %s', (name) =>
  expect(validName(name)).toBe(false)
)
it('rejects duplicate tracks', () => {
  const copy = structuredClone(p)
  active(copy).tracks.push(active(copy).tracks[1])
  expect(projectSchema.safeParse(copy).success).toBe(false)
})
it('rejects duplicate clips', () => {
  const copy = structuredClone(p),
    clips = active(copy).tracks[0].clips
  clips.push(clips[0])
  expect(projectSchema.safeParse(copy).success).toBe(false)
})
it('rejects negative frames', () => {
  const copy = structuredClone(p)
  active(copy).tracks[0].clips[0].durationFrames = -1
  expect(projectSchema.safeParse(copy).success).toBe(false)
})
it('fails closed on collision', async () => {
  await writeFile(path, 'existing')
  await expect(files.save(path, p, false)).rejects.toThrow()
  expect(await readFile(path, 'utf8')).toBe('existing')
})
it('preserves the original on Save As', async () => {
  const first = await files.save(path, p, false)
  await files.save(path + '2.barastudio', p, true)
  expect((await readProject(path)).project).toEqual(first)
})
it('does not replace a broken original', async () => {
  await writeFile(path, 'broken')
  await expect(files.save(path, p, true)).rejects.toThrow()
  expect(await readFile(path, 'utf8')).toBe('broken')
})
it('does not replace the original on backup failure', async () => {
  const saved = await files.save(path, p, false)
  await writeFile(join(root, 'Backups'), 'not a folder')
  await expect(files.save(path, p, true)).rejects.toThrow('backupError')
  expect((await readProject(path)).project).toEqual(saved)
})
it('navigation stays clean and edits increment revision', () => {
  commitProject(p)
  seek(45)
  zoomBy(25)
  expect(useProjectStore.getState().dirty).toBe(false)
  modify(() => ({ name: 'edited' }))
  expect(useProjectStore.getState()).toMatchObject({ dirty: true, revision: 1 })
})
it('cancelled write keeps the path and data', () => {
  commitProject(p, path)
  finishSave(0, { cancelled: true })
  expect(useProjectStore.getState()).toMatchObject({ project: p, path })
})
it('late save does not lose newer edits', () => {
  commitProject(p)
  modify(() => ({ name: 'latest' }))
  expect(finishSave(0, { path, project: p })).toBe(false)
  expect(useProjectStore.getState().project.name).toBe('latest')
})
it('deduplicates paths on Windows', () =>
  expect(record(record([], path, p), path.toUpperCase(), p)).toHaveLength(1))
it('limits recent entries to 20', () => {
  let list = record([], path, p)
  for (let i = 0; i < 26; i++) list = record(list, path + i, p)
  expect(list).toHaveLength(20)
})
it('detects missing, relative and relinked files', async () => {
  const file = join(root, 'image.png')
  await writeFile(file, 'image fixture')
  const asset = await reference(file)
  const missing = { ...asset, absolutePath: join(root, 'gone.png') }
  expect((await locateMedia({ ...p, mediaAssets: [missing] }, path)).offline).toEqual([asset.id])
  const moved = await locateMedia({ ...p, mediaAssets: [{ ...missing, relativePath: 'image.png' }] }, path)
  expect(moved.project.mediaAssets[0].absolutePath).toEqual(file)
  expect((await reference(file, missing)).id).toBe(asset.id)
})
it('recovers previous copy into a different project id', async () => {
  await files.save(path, p, false)
  await files.save(path, { ...p, name: 'changed' }, true)
  const result = await history.recover(history.list(path)[0].id)
  expect(result.project.name).toBe(p.name)
  expect(result.project.id).not.toBe(p.id)
})
it('serializes saves and retains five owned backups only', async () => {
  await mkdir(join(root, 'Backups'))
  const other = join(root, 'Backups', 'other.bak')
  await writeFile(other, 'keep')
  await Promise.all(Array.from({ length: 8 }, (_, i) => files.save(path, { ...p, name: String(i) }, true)))
  expect((await readProject(path)).project.name).toBe('7')
  expect(history.list(path)).toHaveLength(5)
  expect(await readFile(other, 'utf8')).toBe('keep')
})
