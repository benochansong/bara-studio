import { createHash, randomUUID } from 'node:crypto'
import { createReadStream } from 'node:fs'
import {
  mkdir,
  lstat,
  statfs,
  realpath,
  readFile,
  rename,
  unlink,
  readdir,
  copyFile,
  writeFile
} from 'node:fs/promises'
import { join, resolve, sep } from 'node:path'
import { z } from 'zod'
import {
  recordSchema,
  cachePrefs,
  sourceStamp,
  streamKey,
  type ProxyRecord,
  type Profile,
  type Link,
  type Dashboard
} from '../../shared/proxy/model'
import type { MediaAsset } from '../../shared/project'
import { movie, picture, type Build } from './generate'
import { probe } from '../engine/probe'
import { fresh } from '../engine/output'
import { Fault } from '../engine/runner'
import { writeIndex, readIndex } from '../services/files'
const MiB = 1048576
const lower = (p: string) => resolve(p).toLowerCase()
export const digest = (s: string) => createHash('sha256').update(s).digest('hex')
export async function fingerprint(file: string, signal?: AbortSignal) {
  const h = createHash('sha256')
  for await (const block of createReadStream(file, { signal })) h.update(block)
  return h.digest('hex')
}
const rev = (a: MediaAsset) => digest(sourceStamp(a))
const settings = z.strictObject({ directory: z.string(), token: z.uuid(), settings: cachePrefs })
const suffix = (r: ProxyRecord) => r.file + (r.kind === 'video' ? '.mp4' : '.png')
const keyFor = (hash: string, profile: Profile, v: number, a: number, kind: string) =>
  digest(JSON.stringify([1, hash, profile, v, a, kind]))
async function checkedDirectory(p: string) {
  const s = await lstat(p)
  if (s.isSymbolicLink() || !s.isDirectory() || lower(await realpath(p)) !== lower(p))
    throw new Fault('access')
}
async function createRoot(base: string, token: string) {
  await checkedDirectory(base)
  const path = join(base, 'BARA-Cache-' + token)
  await mkdir(path)
  await writeFile(join(path, '.owner'), token, { flag: 'wx' })
  return path
}
export type Reference = { asset: MediaAsset; offline: boolean }
export class ProxyLibrary {
  private config: string
  private token = ''
  directory = ''
  settings = cachePrefs.parse({})
  records = new Map<string, ProxyRecord>()
  private verified = new Map<string, { stamp: string; source: string }>()
  private sourceDigests = new Map<string, string>()
  private current = new Map<string, Reference>()
  invalid = 0
  hits = 0
  misses = 0
  evictions = 0
  reserved = 0
  private queue = Promise.resolve()
  constructor(
    readonly root: string,
    readonly protectedPaths: () => string[] = () => []
  ) {
    this.config = join(root, 'proxy52.json')
  }
  serial<T>(action: () => Promise<T>) {
    const task = this.queue.then(action)
    this.queue = task.then(
      () => {},
      () => {}
    )
    return task
  }
  async init() {
    await mkdir(this.root, { recursive: true })
    const old = await readIndex(this.config, settings.nullable(), null)
    if (old) {
      this.token = old.token
      this.directory = old.directory
      this.settings = old.settings
    } else {
      this.token = randomUUID()
      this.directory = await createRoot(this.root, this.token)
      await this.save()
    }
    await this.guard()
    for (const name of await readdir(this.directory)) {
      if (!/^[a-f0-9-]{36}\.json$/.test(name)) continue
      try {
        const file = join(this.directory, name)
        const s = await fresh(file)
        if (s.size > 4 * MiB || s.nlink !== 1) throw Error()
        const r = recordSchema.parse(JSON.parse(await readFile(file, 'utf8')))
        if (r.file + '.json' !== name || keyFor(r.fingerprint, r.profile, r.v, r.a, r.kind) !== r.key)
          throw Error()
        if ((this.records.get(r.key)?.created ?? -1) < r.created) this.records.set(r.key, r)
      } catch {
        this.invalid++
      }
    }
  }
  private async guard() {
    await checkedDirectory(this.directory)
    const p = join(this.directory, '.owner')
    if ((await fresh(p)).size !== 36 || (await readFile(p, 'utf8')) !== this.token) throw new Fault('access')
  }
  private save() {
    return writeIndex(this.config, { directory: this.directory, token: this.token, settings: this.settings })
  }
  async configure(p: typeof this.settings) {
    const old = this.settings
    this.settings = cachePrefs.parse(p)
    try {
      await this.save()
    } catch (e) {
      this.settings = old
      throw e
    }
  }
  async available() {
    const d = await statfs(this.directory)
    return d.bavail * d.bsize
  }
  private async put(r: ProxyRecord) {
    await this.guard()
    const side = join(this.directory, r.file + '.json')
    const st = await lstat(side).catch(() => null)
    if (st && (!st.isFile() || st.nlink !== 1)) throw new Fault('access')
    await writeIndex(side, recordSchema.parse(r))
    this.records.set(r.key, r)
  }
  async pin(key: string, value: boolean) {
    const r = this.records.get(key)
    if (!r) throw new Fault('expired')
    await this.put({ ...r, pinned: value })
  }
  private async validate(r: ProxyRecord, force = false) {
    await this.guard()
    const path = join(this.directory, suffix(r)),
      s = await fresh(path)
    if (s.nlink !== 1 || s.size !== r.bytes || lower(await realpath(path)) !== lower(path))
      throw new Fault('validation')
    const stamp = [s.ino, s.size, s.ctimeMs, s.mtimeMs].join('/')
    const old = this.verified.get(r.file)
    if (force || old?.stamp !== stamp) {
      if ((await fingerprint(path)) !== r.hash) throw new Fault('validation')
      this.verified.set(r.file, { stamp, source: r.fingerprint })
    }
    return path
  }
  private async source(a: MediaAsset, signal?: AbortSignal, force = false) {
    const s = await fresh(a.absolutePath)
    if (
      s.size !== a.bytes ||
      s.mtime.toISOString() !== a.modifiedAt ||
      lower(await realpath(a.absolutePath)) !== lower(a.absolutePath)
    )
      throw new Fault('expired')
    const stamp = rev(a) + s.ino + ':' + s.ctimeMs
    let hash = this.sourceDigests.get(stamp)
    if (!hash || force) {
      hash = await fingerprint(a.absolutePath, signal)
      if (this.sourceDigests.size > 4096) this.sourceDigests.clear()
      this.sourceDigests.set(stamp, hash)
    }
    return hash
  }
  private matching(a: MediaAsset) {
    const revision = rev(a)
    return [...this.records.values()].filter((r) =>
      r.bindings.some((b) => b.revision === revision && b.asset === a.id)
    )
  }
  async original(a: MediaAsset) {
    if (this.directory && lower(a.absolutePath).startsWith(lower(this.directory) + sep))
      throw new Fault('validation', 'editing proxy')
    const prior = this.matching(a)
    if (prior.length) {
      const hash = await this.source(a)
      if (!prior.some((r) => r.fingerprint === hash)) throw new Fault('expired', 'source changed')
    }
  }
  async relink(old: MediaAsset, path: string) {
    const candidates = this.matching(old)
    if (!candidates.length) return null
    const hash = await fingerprint(path)
    return candidates.some((r) => r.fingerprint === hash)
  }
  async links(refs: Reference[], force = false) {
    this.current = new Map(refs.map((ref) => [ref.asset.id, ref]))
    const result: Link[] = []
    const byRev = new Map<string, ProxyRecord[]>()
    for (const r of this.records.values())
      for (const b of r.bindings) {
        const k = b.asset + '|' + b.revision
        const list = byRev.get(k) ?? []
        if (!list.includes(r)) list.push(r)
        byRev.set(k, list)
      }
    for (const { asset: a, offline } of refs) {
      const revision = rev(a)
      for (const r of byRev.get(a.id + '|' + revision) ?? []) {
        let status: Link['status'] = 'ready'
        try {
          if (!offline && (await this.source(a, undefined, force)) !== r.fingerprint) status = 'changed'
          if (status === 'ready') await this.validate(r, force)
        } catch (e) {
          status =
            (e as NodeJS.ErrnoException).code === 'ENOENT'
              ? 'missing'
              : e instanceof Fault && e.message === 'expired'
                ? 'changed'
                : 'damaged'
        }
        result.push({
          id: a.id,
          key: r.key,
          revision: sourceStamp(a),
          size: r.profile.size,
          width: r.width,
          height: r.height,
          bytes: r.bytes,
          codec: r.codec,
          audio: r.timing?.audioOffset != null,
          offline,
          status
        })
      }
    }
    return result
  }
  async path(ref: Reference, key: string) {
    const r = this.records.get(key)
    const a = ref.asset
    if (
      !r ||
      !r.bindings.some((b) => b.asset === a.id && b.revision === rev(a)) ||
      (ref.offline && !this.settings.offline)
    )
      throw new Fault('access')
    if (!ref.offline && (await this.source(a)) !== r.fingerprint) throw new Fault('expired')
    const path = await this.validate(r)
    this.served.set(key, Date.now())
    this.hits++
    r.hits++
    const save = Date.now() - r.last > 30000
    r.last = Date.now()
    if (save)
      void this.serial(async () => {
        if (this.records.get(r.key) === r) await this.put(r)
      }).catch(() => {})
    return path
  }
  private get bytes() {
    return Array.from(this.records.values()).reduce((n, r) => n + r.bytes, 0)
  }
  async build(a: MediaAsset, p: Profile, project: string, ctx: Build) {
    await this.guard()
    const signal = ctx.signal,
      revision = rev(a),
      hash = await this.source(a, signal, true),
      [v, stream] = streamKey(a)
    if (!['image', 'video'].includes(a.type)) throw new Fault('unsupported')
    const key = keyFor(hash, p, v, stream, a.type)
    const old = this.records.get(key)
    const bindings = old?.bindings.slice() ?? []
    if (!bindings.some((b) => b.asset === a.id && b.revision === revision && b.project === project))
      bindings.push({ asset: a.id, revision, project })
    if (old) {
      const path = await this.validate(old, true).catch(() => null)
      if (path) {
        if (old.kind === 'video') await ctx.preview?.(path)
        signal.throwIfAborted()
        const updated = { ...old, bindings, last: Date.now(), hits: old.hits + 1 }
        await this.put(updated)
        this.hits++
        return { record: updated, path, reused: true }
      }
    }
    this.misses++
    const duration =
      a.type === 'video' && ctx.caps.ffprobe
        ? (await probe(ctx.caps.ffprobe.path, a.absolutePath, signal)).duration
        : a.metadata.duration
    const estimate =
      a.type === 'video'
        ? Math.max(MiB, (duration ?? 0) * ((p.kb || 8000) + 192) * 125)
        : Math.max(MiB, (a.metadata.width ?? 0) * (a.metadata.height ?? 0) * 4)
    if (this.settings.autoClean) await this.cleanup(undefined, estimate)
    if (
      this.bytes + estimate > this.settings.budget * MiB ||
      (await this.available()) < estimate + this.settings.reserve * MiB
    )
      throw new Fault('disk')
    const file = randomUUID(),
      name = file + (a.type === 'video' ? '.mp4' : '.png'),
      path = join(this.directory, name),
      tmp = join(this.directory, '.part-' + name)
    this.reserved = estimate
    try {
      ctx.update({ phase: 'proxy', status: 'running' })
      const data = await (a.type === 'image' ? picture : movie)(a.absolutePath, tmp, a, p, ctx)
      const s = await fresh(tmp)
      if (
        s.nlink !== 1 ||
        this.bytes + s.size > this.settings.budget * MiB ||
        (await this.available()) < this.settings.reserve * MiB
      )
        throw new Fault('disk')
      const outputHash = await fingerprint(tmp, signal)
      if (hash !== (await this.source(a, signal, true))) throw new Fault('expired')
      const now = Date.now()
      const r = recordSchema.parse({
        ...data,
        file,
        hash: outputHash,
        schema: 1,
        key,
        fingerprint: hash,
        profile: p,
        v,
        a: stream,
        bytes: s.size,
        created: now,
        last: now,
        hits: 0,
        pinned: !!old?.pinned,
        bindings
      })
      await this.guard()
      signal.throwIfAborted()
      if (await lstat(path).catch(() => null)) throw new Fault('collision')
      await rename(tmp, path)
      await this.put(r)
      return { record: r, path, reused: false }
    } finally {
      this.reserved = 0
      await this.guard()
      if ((await lstat(tmp).catch(() => null))?.isFile()) await unlink(tmp).catch(() => {})
    }
  }

  private async eligibility(r: ProxyRecord) {
    const refs = r.bindings
      .map((b) => this.current.get(b.asset))
      .filter(
        (x): x is Reference =>
          !!x && r.bindings.some((b) => b.asset === x.asset.id && b.revision === rev(x.asset))
      )
    const offline = !refs.length || refs.some((a) => a.offline)
    const active = this.inUse.has(r.key) || Date.now() - (this.served.get(r.key) ?? 0) < 120000
    const eligible = !r.pinned && !active && !offline && refs.length === r.bindings.length
    return { offline, active, eligible, refs }
  }
  inUse = new Set<string>()
  private served = new Map<string, number>()
  async dashboard(): Promise<Dashboard> {
    const entries: Dashboard['entries'] = []
    for (const r of this.records.values()) {
      const { active, eligible, offline, refs } = await this.eligibility(r)
      const info = await lstat(join(this.directory, suffix(r))).catch(() => null)
      entries.push({
        key: r.key,
        size: info?.isFile() ? info.size : 0,
        hits: r.hits,
        created: r.created,
        last: r.last,
        pinned: r.pinned,
        active,
        eligible,
        offline,
        kind: r.kind,
        source: refs[0]?.asset.name ?? r.key.slice(0, 10),
        profile: r.width + '×' + r.height + ' ' + r.codec
      })
    }
    return {
      directory: this.directory,
      bytes: entries.reduce((s, e) => s + e.size, 0),
      available: await this.available(),
      reserved: this.reserved,
      hits: this.hits,
      misses: this.misses,
      evictions: this.evictions,
      invalid: this.invalid,
      settings: this.settings,
      entries
    }
  }
  async cleanup(keys?: string[], extra = 0) {
    await this.guard()
    const auto = !keys,
      targets = new Set(keys)
    const protectedFiles = new Set(this.protectedPaths().map(lower))
    const cap = this.settings.budget * MiB
    const pressured = this.bytes + extra > cap * 0.9
    for (const r of [...this.records.values()].sort((a, b) => a.last - b.last)) {
      if (
        auto
          ? (!pressured || this.bytes + extra <= cap * 0.75) &&
            Date.now() - r.last < this.settings.retention * 86400000
          : !targets.has(r.key)
      )
        continue
      const { refs, eligible } = await this.eligibility(r)
      if (!eligible) continue
      try {
        for (const ref of refs)
          if ((await this.source(ref.asset, undefined, true)) !== r.fingerprint) throw Error()
        const path = await this.validate(r, true),
          side = join(this.directory, r.file + '.json')
        if (protectedFiles.has(lower(path)) || protectedFiles.has(lower(side))) continue
        const st = await fresh(side)
        if (st.nlink !== 1 || st.size > 4 * MiB) continue
        const meta = recordSchema.parse(JSON.parse(await readFile(side, 'utf8')))
        if (meta.file !== r.file || meta.key !== r.key || meta.hash !== r.hash || meta.pinned) continue
        await this.guard()
        if (!(await this.eligibility(r)).eligible) continue
        await unlink(path)
        this.records.delete(r.key)
        this.verified.delete(r.file)
        this.evictions++
        await unlink(side)
      } catch {
        continue
      }
    }
  }
  async relocate(parent: string) {
    await this.guard()
    if (lower(parent).startsWith(lower(this.directory) + sep) || lower(parent) === lower(this.directory))
      throw new Fault('access')
    const disk = await statfs(parent)
    if (disk.bavail * disk.bsize < this.bytes + this.settings.reserve * MiB) throw new Fault('disk')
    const token = randomUUID(),
      directory = await createRoot(parent, token)
    for (const r of this.records.values()) {
      const src = await this.validate(r, true),
        dst = join(directory, suffix(r))
      await copyFile(src, dst, 1)
      if ((await fingerprint(dst)) !== r.hash) throw new Fault('validation')
      await writeFile(join(directory, r.file + '.json'), JSON.stringify(r), { flag: 'wx' })
    }
    await writeIndex(this.config, { directory, token, settings: this.settings })
    this.directory = directory
    this.token = token
    this.verified.clear()
  }
}
