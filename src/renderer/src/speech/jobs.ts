import { providers } from '../../../shared/speech/provider'
import { create } from 'zustand'
import { active, sequenceSettings, contentLength, type Project } from '../../../shared/project'
import { seconds } from '../../../shared/subtitles/timing'
import { revision, recognize, patch } from '../../../shared/speech/transcript'
import {
  transcript,
  options,
  type Source,
  type Options,
  type Transcript,
  type Model
} from '../../../shared/speech/model'
import type { Progress, Reply, Payload } from '../../../shared/speech/ipc'
import { program } from '../preview/transport'
import { inputs } from '../audio/playback'
import { useProjectStore, useSelectionStore, useWorkspaceStore, publish } from '../stores/editor'
import { begin } from '../audio/work'
import { useLibrary } from '../features/media'
import { usePreferencesStore } from '../stores/preferences'
type Tab = 'ai' | 'transcript' | 'captions' | 'verify' | 'export' | 'sync'
type State = {
  tab: Tab
  token: string
  error: string
  progress?: Progress
  info: Reply
  notice: string
  focus?: string
  kind?: Source['kind']
}
export const useSpeech = create<State>(() => ({
  token: '',
  tab: 'transcript',
  error: '',
  info: {},
  notice: ''
}))
export const set = useSpeech.setState
export const project = () => useProjectStore.getState().project
export const openSpeech = (tab: Tab = 'transcript', kind?: Source['kind']) => {
  set({ tab, kind, error: '' })
  useLibrary.setState({ source: false })
  useWorkspaceStore.setState({ space: 'director' })
}
export async function attempt(fn: () => unknown) {
  try {
    set({ error: '', notice: '' })
    await fn()
  } catch (e) {
    set({ error: e instanceof Error ? e.message : 'worker' })
  }
}
export function commit(next: Project) {
  if (
    !publish({ ...next, updatedAt: new Date().toISOString() }, { type: 'edit', label: 'speechRecognition' })
  )
    throw Error('save')
}
export function write(t: Transcript) {
  const p = project(),
    s = active(p)
  if (p.id !== t.projectId || s.id !== t.sequenceId) throw Error('stale')
  const value = transcript.parse({ ...t, updated: new Date().toISOString() })
  commit({ ...p, sequences: p.sequences.map((x) => (x === s ? { ...s, transcript: value } : x)) })
}
export async function inspect() {
  const info = await window.studio!.asr({ op: 'check' })
  set({ info })
}
export function payload(
  p: Project,
  kind: Source['kind'],
  id: string,
  o: Options,
  force: boolean,
  part?: string
): Payload {
  const s = active(p),
    settings = sequenceSettings(p),
    r = settings.frameRate,
    sel = useSelectionStore.getState()
  const direct = ['media', 'voice', 'recording'].includes(kind)
  const items = inputs(p, 0, Number.MAX_SAFE_INTEGER, kind === 'narration' ? 'voice' : 'all')
  let list = direct ? [] : items.items,
    from = 0,
    to = seconds(contentLength(s), r)
  if (direct) {
    const m = p.mediaAssets.find((m) => m.id === id)
    to = m?.metadata.duration ?? 0
    if (!m || !to) throw Error('audio')
  } else if (kind === 'clip') {
    const clip = s.tracks.flatMap((t) => t.clips).find((c) => c.id === id)
    list = list.filter(
      (x) => x.clip.id === id || (clip?.linkedGroupId && x.clip.linkedGroupId === clip.linkedGroupId)
    )
    if (!clip) throw Error('clip')
    from = seconds(clip.startFrame, r)
    to = seconds(clip.startFrame + clip.durationFrames, r)
  } else if (kind === 'track') {
    id = id || sel.trackIds[0]
    list = list.filter((x) => x.track.id === id)
  } else if (kind === 'range') {
    const a = program.get(),
      lo = a.inFrame ?? s.workArea?.startFrame,
      hi = a.outFrame ?? s.workArea?.endFrameExclusive
    if (lo == null || hi == null || hi <= lo) throw Error('range')
    from = seconds(lo, r)
    to = seconds(hi, r)
  }
  if (!direct && !list.length) throw Error('audio')
  const source = { kind, id: id || s.id, from, to, offset: from }
  if (part) {
    const t = s.transcript,
      x = t?.segments.find((a) => a.id === part)
    if (
      !t ||
      !x ||
      x.locked ||
      t.sourceRevision !== revision(p, t.source) ||
      kind !== t.source.kind ||
      (source.id !== t.source.id && ['clip', 'media', 'track', 'voice', 'recording'].includes(kind)) ||
      JSON.stringify(o) !== JSON.stringify(t.options)
    )
      throw Error('stale')
    source.id = t.source.id
    source.from = x.start - t.source.offset + t.source.from
    source.to = source.from + x.end - x.start
    source.offset = x.start
  }
  return {
    source,
    items: list,
    settings,
    board: direct ? undefined : items.board,
    options: options.parse(o),
    projectId: p.id,
    revision: revision(p, source),
    force
  }
}
export function cancelJob() {
  const token = useSpeech.getState().token
  if (token) void window.studio!.asr({ op: 'cancel', token })
}
export async function run(
  data: Payload | { op: 'verify' | 'register' | 'download'; model: Model },
  part?: string
) {
  if (useSpeech.getState().token) throw Error('busy')
  const token = crypto.randomUUID(),
    p = project(),
    s = active(p)
  set({ token, progress: undefined })
  const provider = new providers['faster-whisper'](
    (q) => window.studio!.asr(q),
    token,
    useSpeech.getState().info,
    (input) => {
      if (
        'op' in data ||
        input.audio.assetId !== data.source.id ||
        input.audio.revision !== data.revision ||
        input.model !== data.options.model ||
        input.start !== data.source.from ||
        input.end !== data.source.to
      )
        throw Error('stale')
      return data
    }
  )
  const task = begin('op' in data ? 'model' : 'recognition', cancelJob)
  const off = window.studio!.onAsr((v) => {
    if (v.token === token) {
      task.update(
        v.p.duration ? (100 * v.p.done) / v.p.duration : undefined,
        v.p.index == null ? undefined : v.p.index + '/' + (v.p.total ?? '…'),
        v.p.stage === 'queued' ? 'waiting' : 'running'
      )
      provider.updateProgress(v.p.done, v.p.duration)
      set({ progress: v.p })
    }
  })
  try {
    if ('op' in data) {
      const result = await window.studio!.asr({
        ...data,
        token,
        ko: usePreferencesStore.getState().lang === 'ko'
      })
      if (result.error) throw Error(result.error)
      task.finish(result.models ? 'completed' : 'cancelled')
      if (result.models)
        set({ info: { ...useSpeech.getState().info, models: result.models }, notice: 'verified' })
      return
    }
    const result = await provider.recognize(data)
    const now = project()
    if (active(now).transcript !== s.transcript || data.revision !== revision(now, data.source))
      throw Error('stale')
    if (!result.parts.length) throw Error('silence')
    const t = recognize(now, data.source, data.options, result)
    write(part && s.transcript ? patch(s.transcript, part, t) : t)
    set({ notice: 'completed', tab: 'transcript' })
    task.finish('completed')
  } catch (e) {
    const code = e instanceof Error ? e.message : 'worker'
    task.finish(/cancel|abort/i.test(code) ? 'cancelled' : 'failed', code)
    throw e
  } finally {
    off()
    set({ token: '', progress: undefined })
  }
}
