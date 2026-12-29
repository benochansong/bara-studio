import { setParam } from '../../../shared/fx/model'
import { active, sequenceSettings } from '../../../shared/project'
import { boardFor, writeBoard } from '../../../shared/mixer/board'
import { board, type Channel, type Snapshot, type Board, type Dot } from '../../../shared/mixer/schema'
import {
  linked,
  applyMixerPlan,
  previewMixerPlan,
  createMixerPlan,
  cancelMixerPlan
} from '../../../shared/mixer/plan'
import { tailSamples, compile } from '../../../shared/mixer/routing'
import { written, dot, valueOf } from '../../../shared/mixer/automation'
import {
  useProjectStore as store,
  useWorkspaceStore as workspace,
  useSelectionStore as selection,
  publish
} from '../stores/editor'
import { useAudio } from '../audio/playback'
import { program } from '../preview/transport'
import { get, set } from './session'
export const current = () => active(store.getState().project)
export const base = () => boardFor(current())
export const live = () => get().preview ?? base()
export function safe(fn: () => void) {
  try {
    set({ error: '' })
    fn()
  } catch (e) {
    set({ error: e instanceof Error ? e.message : 'invalid' })
  }
}
export function cancel() {
  record = undefined
  set({ clipPreview: null, preview: null, armed: false, plan: cancelMixerPlan(), error: '', revision: -1 })
}
export function commit(b: Board, snapshots?: Snapshot[]) {
  safe(() => {
    const { revision, project: p } = store.getState(),
      s = active(p)
    if (get().preview && revision !== get().revision) throw Error('stale')
    if (get().plan || get().armed) throw Error('preview')
    tailSamples(compile(board.parse(b)), 48000)
    const after = writeBoard(s, b, snapshots)
    cancel()
    publish(
      { ...p, sequences: p.sequences.map((x) => (x === s ? after : x)), updatedAt: new Date().toISOString() },
      { type: 'edit', label: 'audio' }
    )
  })
}
export function preview(b: Board) {
  if (!get().plan) set({ preview: b, revision: store.getState().revision })
}
export function review(after: Board, name: string) {
  safe(() => {
    if (get().armed) throw Error('preview')
    const b = base(),
      seq = current().id,
      { revision } = store.getState()
    const plan = createMixerPlan(b, after, seq, revision, name)
    set({ preview: previewMixerPlan(plan, b, seq, revision), revision, plan })
  })
}
export function apply() {
  safe(() => {
    const b = applyMixerPlan(get().plan!, base(), current().id, store.getState().revision)
    cancel()
    commit(b)
  })
}
export function choose(c: Channel, add = false) {
  if (get().armed) return
  const ids = add ? [...new Set([c.id, ...get().ids])] : [c.id]
  if (add && get().ids.includes(c.id) && ids.length > 1) ids.shift()
  set({ ids, path: 'fader' })
  selection.setState({
    trackIds: current()
      .tracks.filter((t) => ids.includes(t.id))
      .map((t) => t.id),
    clipIds: [],
    clipId: null,
    anchor: null
  })
}
export const replace = (b: Board, id: string, patch: Partial<Channel>) => ({
  ...b,
  channels: b.channels.map((c) => (c.id === id ? { ...c, ...patch } : c))
})
export function patch(c: Channel, x: Partial<Channel>) {
  if (!c.locked || x.locked === false) commit(replace(base(), c.id, x))
}
export function multi(key: 'muted' | 'solo', on: boolean) {
  const { ids } = get()
  const b = base()
  commit({
    ...b,
    channels: b.channels.map((c) =>
      c.locked || (key === 'solo' && c.type === 'master') || (on && !ids.includes(c.id))
        ? c
        : { ...c, [key]: on }
    )
  })
}
export function flip(c: Channel, key: 'muted' | 'solo', exclusive = false) {
  if (c.locked || (key === 'solo' && c.type === 'master')) return
  const b = base()
  if (exclusive && key === 'solo')
    commit({ ...b, channels: b.channels.map((x) => (x.locked ? x : { ...x, solo: x.id === c.id })) })
  else commit(linked(b, c.id, key, !c[key]))
}
export function paste(c: Channel) {
  const src = get().copy
  if (!src || c.locked) return
  patch(c, {
    ...src,
    id: c.id,
    name: c.name,
    role: c.role,
    type: c.type,
    locked: false,
    color: c.color,
    output: c.output,
    solo: c.solo,
    enabled: c.enabled,
    sends: c.type === 'master' ? [] : src.sends,
    lanes: src.lanes.filter((l) => c.type !== 'master' || !l.path.startsWith('send/'))
  })
}
export function toggle() {
  const open = !(get().open && workspace.getState().space === 'audio')
  if (!open) cancel()
  workspace.setState({ space: 'audio' })
  set({
    open,
    ids: selection
      .getState()
      .trackIds.filter((id) => current().tracks.some((t) => t.id === id && t.kind === 'audio'))
  })
}
export function shortcut(e: KeyboardEvent) {
  if (!e.key || e.repeat) return false
  const k = e.key.toLowerCase()
  if (e.altKey && k === 'm') {
    toggle()
    return true
  }
  if (!get().open || workspace.getState().space !== 'audio' || e.altKey) return false
  if (k === 'escape') {
    cancel()
    return true
  }
  const c = live().channels.find((x) => x.id === get().ids[0]) ?? live().channels[0]
  if (e.ctrlKey) {
    if (k === 'c') set({ copy: c })
    else if (k === 'v') paste(c)
    else return false
  } else if (k === 'm' || k === 's') {
    const key = k === 'm' ? 'muted' : 'solo'
    if (e.shiftKey) multi(key, false)
    else flip(c, key)
  } else if (k === 'g') {
    set({ tab: 'strip' })
    requestAnimationFrame(() => document.getElementById('mix-input')?.focus())
  } else return false
  return true
}
type Take = {
  c: Channel
  hz: number
  path: string
  data: Dot[]
  value: number
  down: boolean
  started: boolean
}
let record: Take | undefined
export function arm(c: Channel, path: string) {
  if (get().armed) {
    finish()
    return
  }
  if (!['write', 'touch', 'latch'].includes(c.mode) || c.locked || get().plan) return
  record = {
    c,
    path,
    hz: sequenceSettings(store.getState().project).sampleRate,
    data: [],
    value: valueOf(c, path),
    down: false,
    started: c.mode === 'write'
  }
  set({ armed: true, revision: store.getState().revision })
}
function tick() {
  const r = record,
    n = Math.round(useAudio.getState().cursor)
  if (!r || n < 0 || !program.get().playing || !r.started) return
  if (r.data.length && r.data.at(-1)!.sample > n) {
    finish()
    return
  }
  if (r.data.at(-1)?.sample === n) r.data.pop()
  if (r.data.length >= 2 && r.data.at(-1)?.valueDb === r.value && r.data.at(-2)?.valueDb === r.value)
    r.data.pop()
  r.data.push(dot(n, r.value))
  const b = live(),
    after = written(r.c, r.path, r.hz, [...r.data, dot(n + Math.round(r.hz * 0.85), r.value)], false)
  preview(replace(b, r.c.id, after))
}
export function adjust(c: Channel, path: string, value: number, end: boolean) {
  if (c.locked || get().plan) return
  if (record) {
    const r = record
    if (c.id !== r.c.id || path !== r.path) return
    r.down = !end
    r.started = true
    r.value = value
    tick()
    if (end && c.mode === 'touch') {
      r.c = written(r.c, path, r.hz, r.data, true)
      r.started = false
      r.data = []
      preview(replace(live(), c.id, r.c))
    }
    return
  }
  const b = base()
  const next =
    path === 'fader' || path === 'pan'
      ? linked(b, c.id, path === 'fader' ? 'faderDb' : 'pan', value)
      : replace(
          b,
          c.id,
          path === 'mute'
            ? { muted: !!value }
            : path.startsWith('fx/')
              ? {
                  inserts: c.inserts.map((x) =>
                    path.startsWith('fx/' + x.id + ':')
                      ? setParam(x, path.slice(x.id.length + 4), value)
                      : 'fx/' + x.id === path
                        ? { ...x, value }
                        : x
                  )
                }
              : path.startsWith('send/')
                ? { sends: c.sends.map((x) => ('send/' + x.id === path ? { ...x, gainDb: value } : x)) }
                : { [path === 'input' ? 'inputGainDb' : path]: value }
        )
  if (end) commit(next)
  else preview(next)
}
function finish() {
  const r = record
  if (!r) return
  const b = live()
  const c = written(r.c, r.path, r.hz, r.data, r.c.mode === 'touch')
  record = undefined
  set({ armed: false })
  if (get().preview) commit(replace(b, c.id, c))
}
export function observe() {
  const off = program.use.subscribe((s, p) => {
    if (!s.playing && p.playing) finish()
  })
  const meter = useAudio.subscribe((s, p) => {
    if (record && s.cursor !== p.cursor) tick()
  })
  const project = store.subscribe((s, p) => {
    if (s.project !== p.project && get().revision >= 0 && s.revision !== get().revision) cancel()
  })
  return () => {
    off()
    meter()
    project()
    cancel()
  }
}
