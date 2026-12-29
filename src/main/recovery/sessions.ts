import { randomUUID } from 'node:crypto'
import { readdir, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod'
import { version } from '../../../package.json'
import { job, type Job, type Entry } from '../../shared/recovery/model'
import { safeDirectory, writeIndex, bounded } from '../services/files'
import { regular } from './disk'

const marker = z.strictObject({
  sessionId: z.uuid(),
  processId: z.int().positive(),
  projectId: z.string().max(255),
  startTime: z.number(),
  lastHeartbeat: z.number(),
  lastSavedRevision: z.number().nullable(),
  lastRecoveryRevision: z.number().nullable(),
  activeJobs: z.array(job).max(200),
  cleanShutdown: z.boolean(),
  applicationVersion: z.string(),
  pending: z.boolean(),
  fault: z.boolean()
})
type Marker = z.infer<typeof marker>
export function active(m: Marker, now = Date.now()) {
  if (m.cleanShutdown || m.fault || now - m.lastHeartbeat > 180000) return false
  try {
    process.kill(m.processId, 0)
    return true
  } catch (e) {
    return (e as NodeJS.ErrnoException).code !== 'ESRCH'
  }
}
export class Sessions {
  readonly id = randomUUID()
  readonly dir: string
  readonly state: Marker = {
    sessionId: this.id,
    processId: process.pid,
    projectId: '',
    startTime: Date.now(),
    lastHeartbeat: Date.now(),
    lastSavedRevision: null,
    lastRecoveryRevision: null,
    activeJobs: [],
    cleanShutdown: false,
    applicationVersion: version,
    pending: false,
    fault: false
  }
  private serial = Promise.resolve()
  constructor(readonly home: string) {
    this.dir = join(home, 'sessions')
  }
  async start() {
    await safeDirectory(this.dir)
    await this.update()
  }
  update(changes: Partial<Marker> = {}) {
    Object.assign(this.state, changes, { lastHeartbeat: Date.now() })
    const snapshot = marker.parse(this.state)
    const task = this.serial.then(() => writeIndex(join(this.dir, this.id + '.json'), snapshot))
    this.serial = task.catch(() => {})
    return task
  }
  finish(e?: Entry) {
    return this.update({
      pending: false,
      ...(e
        ? {
            projectId: e.projectId,
            lastRecoveryRevision: e.revision,
            ...(e.reason === 'manual' ? { lastSavedRevision: e.revision } : {})
          }
        : {})
    })
  }
  async inspect(keep = 30) {
    const live: string[] = [],
      unclean: string[] = [],
      jobs: Job[] = []
    for (const f of await readdir(this.dir)) {
      if (!/^[a-f0-9-]{36}\.json$/.test(f) || f === this.id + '.json') continue
      const p = join(this.dir, f)
      try {
        await regular(p)
        const m = marker.parse(JSON.parse(await bounded(p, 256000)))
        if (m.sessionId + '.json' !== f) continue
        if (m.cleanShutdown) {
          if (Date.now() - m.lastHeartbeat > keep * 86400000) await unlink(p)
        } else if (active(m)) live.push(m.sessionId)
        else {
          unclean.push(m.sessionId)
          jobs.push(...m.activeJobs.map((j) => ({ ...j, status: 'unknown' as const })))
        }
      } catch {
        /* Unreadable markers are retained for inspection. */
      }
    }
    return { live, unclean, jobs: jobs.slice(-200) }
  }
}
