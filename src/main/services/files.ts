import { transition } from '../../shared/transitions/model'
import { book } from '../../shared/subtitles/model'
import { design } from '../../shared/titles/model'
import { reconcile, keyOf as transitionKey } from '../../shared/transitions/timing'
import { constants } from 'node:fs'
import { open, copyFile, rename, unlink, link, lstat, mkdir, stat, realpath } from 'node:fs/promises'
import { basename, dirname, join, resolve, relative, isAbsolute, extname } from 'node:path'
import { randomUUID } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'
import { z } from 'zod'
import { mediaSchema, projectSchema, type MediaAsset, type Project } from '../../shared/project'
import { extension, type Issue, type FileResult } from '../../shared/files'
import { version } from '../../../package.json'

export class ProjectError extends Error {
  constructor(public issue: Issue) {
    super(issue)
  }
}
export function failure(e: unknown): FileResult {
  const code = (e as NodeJS.ErrnoException)?.code ?? ''
  const codes: Record<string, Issue> = {
    ENOENT: 'missing',
    ENOTDIR: 'missing',
    ENODEV: 'missing',
    EPERM: 'access',
    EROFS: 'access',
    EACCES: 'access',
    ENOSPC: 'diskFull',
    EBUSY: 'access'
  }
  const issue =
    e instanceof ProjectError
      ? e.issue
      : e instanceof SyntaxError || e instanceof z.ZodError
        ? 'invalid'
        : (codes[code] ?? 'ioError')
  return { issue, detail: String(e).slice(0, 1000) }
}
export const keyOf = (file: string) => resolve(file).replaceAll('\\', '/').toLowerCase()
export const withExtension = (file: string) =>
  file.toLowerCase().endsWith(extension) ? file : file + extension
export const maxSize = 64 * 1024 * 1024
export async function bounded(file: string, limit = maxSize) {
  const handle = await open(file, 'r')
  try {
    const info = await handle.stat()
    if (!info.isFile() || info.size > limit) throw new ProjectError('tooLarge')
    const data = Buffer.alloc(info.size)
    let pos = 0
    while (pos < info.size) {
      const read = await handle.read(data, pos, info.size - pos, pos)
      if (!read.bytesRead) throw new ProjectError('invalid')
      pos += read.bytesRead
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(data)
  } finally {
    await handle.close()
  }
}
const envelope = z.object({
  format: z.literal('BARA_STUDIO_PROJECT'),
  schemaVersion: z.int(),
  applicationVersion: z.string().min(1),
  project: z.unknown()
})
export function decode(data: string): Project {
  if (Buffer.byteLength(data) > maxSize) throw new ProjectError('tooLarge')
  const doc = envelope.parse(JSON.parse(data))
  if (doc.schemaVersion > 1) throw new ProjectError('newer')
  if (doc.schemaVersion < 1) throw new ProjectError('older') // No registered migrations before v1
  // On valid documents the full schema already checks every subtitle and title.
  // Only run detailed quarantine checks if that fails or a caption track points elsewhere.
  const valid = projectSchema.safeParse(doc.project)
  if (
    valid.success &&
    valid.data.sequences.every((s) => s.captions?.tracks.every((t) => t.sequenceId === s.id) ?? true)
  )
    return reconcileLoaded(valid.data)
  // Quarantine bad transition records while retaining the original data for recovery.
  const raw = doc.project as { sequences?: { transitions?: unknown; rejectedTransitions?: unknown[] }[] }
  if (Array.isArray(raw?.sequences))
    for (const s of raw.sequences) {
      if (!s || s.transitions === undefined) continue
      const rows = Array.isArray(s.transitions) ? s.transitions : [s.transitions]
      const valid: unknown[] = [],
        bad: unknown[] = []
      for (const value of rows) (transition.safeParse(value).success ? valid : bad).push(value)
      if (bad.length) {
        s.transitions = valid
        s.rejectedTransitions = [...(s.rejectedTransitions ?? []), ...bad]
      }
    }
  const docText = doc.project as {
    sequences?: {
      tracks?: { clips?: { type?: string; text?: { design?: unknown; rejectedDesign?: unknown } }[] }[]
    }[]
  }
  if (Array.isArray(docText?.sequences))
    for (const s of docText.sequences)
      if (Array.isArray(s?.tracks))
        for (const track of s.tracks)
          if (Array.isArray(track?.clips))
            for (const c of track.clips) {
              const a = c?.text
              if (c?.type === 'text' && a?.design !== undefined && !design.safeParse(a.design).success) {
                a.rejectedDesign = a.design
                delete a.design
              }
            }
  if (Array.isArray(docText?.sequences))
    for (const raw of docText.sequences) {
      const s = raw as { id?: string; captions?: unknown; rejectedCaptions?: unknown }
      if (s?.captions === undefined) continue
      const check = book.safeParse(s.captions)
      if (!check.success || check.data.tracks.some((t) => t.sequenceId !== s.id)) {
        s.rejectedCaptions = s.captions
        delete s.captions
      }
    }
  return reconcileLoaded(projectSchema.parse(doc.project))
}
function reconcileLoaded(project: Project) {
  for (const s of project.sequences) {
    if (!s.transitions?.length) continue
    const updated = reconcile({ ...project, activeSequenceId: s.id }).sequences.find(
      (seq) => seq.id === s.id
    )!
    const keys = new Set(updated.transitions?.map((t) => t.id + transitionKey(t)))
    const rejected = s.transitions.filter((t) => !keys.delete(t.id + transitionKey(t)))
    if (rejected.length) s.rejectedTransitions = [...(s.rejectedTransitions ?? []), ...rejected]
    s.transitions = updated.transitions
  }
  return project
}
export function encode(project: Project) {
  const data = JSON.stringify(
    {
      format: 'BARA_STUDIO_PROJECT',
      schemaVersion: 1,
      applicationVersion: version,
      project: projectSchema.parse(project)
    },
    null,
    project.sequences.some((s) => s.tracks.reduce((n, t) => n + t.clips.length, 0) > 1000) ||
      project.ai?.images ||
      project.ai?.visualPrompts ||
      project.colors ||
      project.sequences.some(
        (s) =>
          s.sync ||
          s.transcript ||
          s.narration ||
          s.adjustments ||
          s.captions ||
          s.rejectedCaptions ||
          s.tracks.some((t) =>
            t.clips.some((c) => c.grades || (c.type === 'text' && c.text.motionGraphic?.visualization))
          )
      )
      ? undefined
      : 2
  )
  if (Buffer.byteLength(data) > maxSize) throw new ProjectError('tooLarge')
  return data
}
export async function exists(file: string) {
  try {
    await lstat(file)
    return true
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return false
    throw e
  }
}
// Windows can briefly deny replacement while a reader holds the file.
// Keep the verified temporary file and original backup across attempts.
export async function replaceProject(file: string, expected: string, commit: () => Promise<void>) {
  await retryFileCommit(async () => {
    if ((await bounded(file)) !== expected) throw new ProjectError('saveFailed')
    await commit()
  })
}

// A scanner can hold a verified checkpoint between close and atomic rename.
// Retry only the commit, never an export, model invocation or other side effect.
export async function retryFileCommit(commit: () => Promise<void>) {
  const delays = [40, 100, 220, 440]
  for (let attempt = 0; ; attempt++) {
    try {
      await commit()
      return
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (attempt >= delays.length || !code || !['EBUSY', 'EACCES', 'EPERM'].includes(code)) throw error
      await wait(delays[attempt])
    }
  }
}
export async function atomic(
  file: string,
  data: string,
  verify: (s: string) => unknown,
  replace: boolean,
  beforeReplace?: () => Promise<string | undefined>
) {
  const tmp = join(dirname(file), '.bara-' + randomUUID() + '.tmp')
  const h = await open(tmp, 'wx')
  try {
    try {
      await h.writeFile(data, 'utf8')
      await h.sync()
    } finally {
      await h.close()
    }
    const check = await bounded(tmp)
    if (check !== data) throw new ProjectError('saveFailed')
    verify(check)
    const expected = replace ? await beforeReplace?.() : undefined
    if (!replace || (beforeReplace && expected === undefined)) {
      try {
        await link(tmp, file)
      } catch (error) {
        if (!['EPERM', 'ENOTSUP', 'ENOSYS', 'EINVAL'].includes((error as NodeJS.ErrnoException).code ?? ''))
          throw error
        // New files on volumes without hard links still require exclusive creation.
        await copyFile(tmp, file, constants.COPYFILE_EXCL)
        if ((await bounded(file)) !== data) throw new ProjectError('saveFailed')
      }
      return
    }
    if (expected !== undefined) await replaceProject(file, expected, () => rename(tmp, file))
    else await retryFileCommit(() => rename(tmp, file))
  } finally {
    await unlink(tmp).catch(() => {})
  }
}
export async function writeIndex(file: string, value: unknown) {
  await mkdir(dirname(file), { recursive: true })
  await atomic(file, JSON.stringify(value), JSON.parse, true)
}
export async function readIndex<T>(file: string, schema: z.ZodType<T>, fallback: T) {
  try {
    return schema.parse(JSON.parse(await bounded(file, 4 * 1024 * 1024)))
  } catch {
    return fallback
  }
}
export function localPath(path: string) {
  return isAbsolute(path) && !/^[/\\]{2}/.test(path) && !path.slice(2).includes(':') && !path.includes('\0')
}
export async function safeDirectory(dir: string) {
  await mkdir(dir, { recursive: true })
  if ((await lstat(dir)).isSymbolicLink() || keyOf(await realpath(dir)) !== keyOf(dir))
    throw new ProjectError('access')
}
export const formats = {
  image: ['.jpg', '.jpeg', '.png', '.webp', '.bmp', '.gif', '.svg'],
  audio: ['.mp3', '.aac', '.wav', '.ogg', '.opus', '.flac', '.m4a', '.aif', '.aiff', '.wma'],
  video: ['.mp4', '.webm', '.mov', '.avi', '.mkv', '.m4v'],
  subtitle: ['.srt', '.vtt']
}
export function mediaType(file: string) {
  const extension = extname(file).toLowerCase()
  return (Object.keys(formats) as (keyof typeof formats)[]).find((k) => formats[k].includes(extension))
}
export async function reference(file: string, old?: MediaAsset): Promise<MediaAsset> {
  const type = mediaType(file)
  if (!type || (old && old.type !== type) || !localPath(file)) throw new ProjectError('unsupported')
  const info = await stat(file)
  if (!info.isFile() || !info.size) throw new ProjectError('invalid')
  return mediaSchema.parse({
    ...old,
    id: old?.id ?? randomUUID(),
    folderId: old?.folderId ?? null,
    type,
    bytes: info.size,
    name: old?.name ?? basename(file),
    originalName: basename(file),
    absolutePath: file,
    relativePath: '',
    createdAt: info.birthtime.toISOString(),
    importedAt: old?.importedAt ?? new Date().toISOString(),
    extension: extname(file).toLowerCase(),
    modifiedAt: info.mtime.toISOString(),
    thumbnailKey: null,
    preview: 'unknown',
    metadata: {}
  })
}
export async function locateMedia(p: Project, path: string) {
  const dir = dirname(path)
  const offline: string[] = []
  const assets = [...p.mediaAssets]
  let cursor = 0
  const worker = async () => {
    while (cursor < assets.length) {
      const i = cursor++,
        a = assets[i]
      const candidates = [
        a.relativePath && !isAbsolute(a.relativePath) ? resolve(dir, a.relativePath) : '',
        a.absolutePath,
        resolve(dir, p.metadata.mediaFolder, basename(a.originalName))
      ]
      let found = false
      for (const candidate of candidates) {
        if (!localPath(candidate) || mediaType(candidate) !== a.type) continue
        try {
          if ((await stat(candidate)).isFile()) {
            assets[i] = { ...a, absolutePath: candidate }
            found = true
            break
          }
        } catch {
          continue
        }
      }
      if (!found) offline.push(a.id)
    }
  }
  await Promise.all(Array.from({ length: Math.min(8, assets.length) }, worker))
  return { project: { ...p, mediaAssets: assets }, offline }
}
export function rebase(p: Project, file: string) {
  return {
    ...p,
    updatedAt: new Date().toISOString(),
    mediaAssets: p.mediaAssets.map((a) => ({ ...a, relativePath: relative(dirname(file), a.absolutePath) }))
  }
}
export async function readProject(file: string) {
  if (extname(file).toLowerCase() !== extension) throw new ProjectError('unsupported')
  return locateMedia(decode(await bounded(file)), file)
}
