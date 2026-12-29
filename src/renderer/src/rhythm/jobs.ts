import { active, type Project } from '../../../shared/project'
import { rate } from '../../../shared/transitions/timing'
import { analyzeSequence, fixed, picture } from '../../../shared/rhythm/context'
import { generateEditingPlan } from '../../../shared/rhythm/director'
import type { Config, Signal, EditingPlan } from '../../../shared/rhythm/model'
import { tempo, type Block } from '../../../shared/rhythm/signal'
import { applyEditingPlan } from './compile'
import { digest } from '../../../shared/duck/model'

type Event = { done: number; total: number; hits: number; frames: number; ms: number; stage: string }
const bank = new Map<string, Signal>()
export class AnalysisJob {
  private ctl = new AbortController()
  private worker?: Worker
  private token = crypto.randomUUID()
  paused = false
  status: Event = { done: 0, total: 0, hits: 0, frames: 0, ms: 0, stage: 'Ready' }
  constructor(private progress: (e: Event) => void) {}
  cancel() {
    this.ctl.abort()
    this.worker?.terminate()
    void window.studio?.rhythm({ op: 'stop', token: this.token })
  }
  private process(block: Block) {
    const worker = (this.worker ??= new Worker(new URL('./analysis.worker.ts', import.meta.url), {
      type: 'module'
    }))
    return new Promise<Signal>((resolve, reject) => {
      const abort = () => reject(Error('Cancelled')),
        signal = this.ctl.signal
      signal.addEventListener('abort', abort, { once: true })
      worker.onmessage = (e: MessageEvent<Signal>) => {
        signal.removeEventListener('abort', abort)
        resolve(e.data)
      }
      worker.onerror = () => reject(Error('Decode'))
      worker.postMessage(block)
    })
  }
  async start(p: Project, opt: Config, offline: string[], restore?: EditingPlan) {
    const signal = this.ctl.signal,
      start = performance.now(),
      s = active(p),
      fps = rate(p)
    const rows = s.tracks.flatMap((t) =>
      t.clips.flatMap((c) => {
        if (
          !c.assetId ||
          offline.includes(c.assetId) ||
          !c.enabled ||
          fixed(c) ||
          (opt.scope.length && !opt.scope.includes(c.id))
        )
          return []
        const speech = opt.speech ? t.id === opt.speech : t.role === 'narration'
        const music = opt.music ? t.id === opt.music : t.role === 'music'
        const kind: Block['kind'] | null = picture(c)
          ? 'picture'
          : speech && opt.features.includes('Silence')
            ? 'voice'
            : music && opt.features.includes('Beat')
              ? 'music'
              : null
        if (
          !kind ||
          (kind === 'picture' && !opt.features.some((k) => ['Scene', 'Match', 'Quality'].includes(k)))
        )
          return []
        const hz = c.type === 'image' ? 1 : Math.min(fps, c.durationFrames / fps > 300 ? 6 : 30)
        const width = Math.floor(fps * 20),
          count = c.type === 'image' ? 1 : Math.ceil(c.durationFrames / width)
        return [{ kind, hz, c, width, count, id: c.assetId }]
      })
    )
    const signals: Signal[] = []
    this.status.total = rows.reduce((n, r) => n + r.count, 0)
    try {
      for (const { kind, hz, c, width, count, id } of rows) {
        let full: Signal | undefined
        const r = c.sourceRate ?? p.settings.frameRate
        for (let i = 0; i < count; i++) {
          const offset = Math.max(0, i * width - (i ? Math.round(fps) : 0))
          while (this.paused && !signal.aborted) await new Promise((ok) => setTimeout(ok, 80))
          signal.throwIfAborted()
          const q = {
            op: 'sample' as const,
            id,
            kind:
              c.type === 'image'
                ? ('image' as const)
                : kind === 'picture'
                  ? ('video' as const)
                  : ('audio' as const),
            stream: (kind === 'picture' ? c.streams?.v : c.streams?.a) ?? -1,
            token: this.token,
            hz,
            seconds: c.type === 'image' ? 1 : (Math.min((i + 1) * width, c.durationFrames) - offset) / fps,
            start:
              c.type === 'image'
                ? 0
                : (c.sourceSeconds?.start ?? (c.sourceInFrame * r.den) / r.num) + offset / fps
          }
          if (!window.studio) throw Error('Decode')
          const rep = await window.studio.rhythm(q)
          signal.throwIfAborted()
          if (!rep.data) throw Error(rep.error ?? 'Decode')
          const at = c.startFrame + offset,
            key = digest([1, { ...q, token: '' }, at, c.id, kind, opt.profile, rep.revision])
          const cached = bank.get(key)
          const v =
            cached ??
            (await this.process({ id: c.id, at, fps, hz, profile: opt.profile, kind, data: rep.data }))
          if (cached) this.status.hits++
          bank.delete(key)
          bank.set(key, v)
          if (bank.size > 384) bank.delete(bank.keys().next().value!)
          const cutoff = c.startFrame + i * width
          if (!full) full = structuredClone(v)
          else {
            full.last = v.last
            full.boundaries.push(...v.boundaries.filter((b) => b.at >= cutoff))
            full.beats.push(...v.beats.filter((b) => b.at >= cutoff))
            full.silence.push(
              ...v.silence.filter((b) => b.end >= cutoff && !full!.silence.some((a) => a.end > b.start))
            )
            full.energy.push(...v.energy.slice(4))
            full.frames += v.frames
          }
          this.status = {
            ...this.status,
            done: this.status.done + 1,
            ms: performance.now() - start,
            frames: this.status.frames + v.frames,
            stage: kind
          }
          this.progress(this.status)
        }
        if (full) {
          if (full.beats.length) full.bpm = tempo(full.beats, fps)
          signals.push(full)
        }
      }
      signal.throwIfAborted()
      const x = analyzeSequence(p, opt, signals, offline)
      const q = generateEditingPlan(p, x, opt, restore?.settings.gridLocked ? restore.beats : undefined)
      if (restore?.revision === x.revision) {
        for (const d of q.decisions) {
          const old = restore.decisions.find(
            (v) => v.kind === d.kind && v.at === d.at && v.target === d.target && v.other === d.other
          )
          if (old && (old.locked || old.state === 'Rejected' || restore.settings === opt))
            Object.assign(d, old)
        }
      }
      this.status.stage = 'Review'
      this.progress({ ...this.status, ms: performance.now() - start })
      return { x, q }
    } finally {
      this.worker?.terminate()
    }
  }
}
export function validateEditingPlan(p: Project, result: Awaited<ReturnType<AnalysisJob['start']>>) {
  const preview = applyEditingPlan(p, result.x, result.q)
  return { preview, validationResults: analyzeSequence(preview, result.q.settings).notes }
}
