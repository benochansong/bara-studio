import { create } from 'zustand'
import {
  active,
  sequenceSettings,
  type Project,
  type TimelineTrack,
  type Sequence
} from '../../../shared/project'
import { edit, move, setFade, split, trim, removeCrossfade, rangeGain } from '../../../shared/audio/edit'
import { bounds, frameToSample, sampleToFrame, sourceAt } from '../../../shared/audio/clock'
import { isSound, type Clip, type Point, type Curve } from '../../../shared/audio/model'
import { clamp } from '../../../shared/audio/dsp'
import {
  createAudioEditPlan,
  applyAudioEditPlan,
  type AudioEditPlan,
  type Change
} from '../../../shared/audio/plan'
import {
  useProjectStore as store,
  useWorkspaceStore,
  useSelectionStore as selected,
  publish
} from '../stores/editor'
import { program } from '../preview/transport'
import { send, stopScrub, useAudio } from './playback'
import { select, patchTrack } from '../timeline/actions'

export const useDesk = create(() => ({
  tab: 'clip',
  message: '',
  expanded: false,
  range: [0, 0] as [number, number],
  lo: 0,
  width: 0,
  snap: 'sample',
  micro: false,
  pointIds: [] as string[],
  clipboard: null as { p: string; c: Clip } | null,
  points: [] as Point[],
  plan: null as AudioEditPlan | null,
  curve: { type: 'power' } as Curve,
  before: 0,
  after: 0,
  align: 'center' as 'start' | 'center' | 'end',
  policy: 'cancel' as 'cancel' | 'skip' | 'shorten' | 'adjust',
  ms: 500,
  zeroMs: 5,
  deltaDb: -6,
  autoZero: false
}))
export const desk = useDesk.setState,
  get = useDesk.getState
export const warn = (error: unknown) =>
  desk({ message: error instanceof Error ? error.message : String(error) })
export function attempt(fn: () => void) {
  try {
    desk({ message: '' })
    fn()
  } catch (e) {
    warn(e)
  }
}
export const current = () => store.getState().project
export function focused(p: Project, ids: string[], primary: string | null) {
  const seq = active(p),
    tracks = seq.tracks.filter((t) => t.kind === 'audio')
  const sounds = tracks.flatMap((t) => t.clips.filter(isSound))
  const clip = sounds.find((c) => c.id === primary) ?? sounds.find((c) => ids.includes(c.id))
  const track = tracks.find((t) => t.id === clip?.trackId)
  return {
    clip,
    track,
    sounds,
    tracks,
    seq,
    k: sequenceSettings(p),
    asset: p.mediaAssets.find((a) => a.id === clip?.assetId)
  }
}
export function useFocus() {
  const p = store((s) => s.project),
    { clipIds, clipId } = selected()
  return { ...focused(p, clipIds, clipId), p, clipIds }
}
export function save(p: Project, ids?: string[]) {
  program.pause()
  stopScrub()
  const sel = selected.getState()
  const state = ids
    ? {
        ...sel,
        clipId: ids[0] ?? null,
        anchor: ids[0] ?? null,
        clipIds: ids,
        trackIds: active(p)
          .tracks.filter((t) => t.clips.some((c) => ids.includes(c.id)))
          .map((t) => t.id)
      }
    : sel
  const ok = publish({ ...p, updatedAt: new Date().toISOString() }, { type: 'edit', label: 'audio' }, state)
  if (ok && ids) select(ids, ids[0] ?? null)
  if (ok) desk({ message: '', plan: null })
}
export function sequence(s: Sequence, ids?: string[]) {
  const p = current()
  if (active(p).id !== s.id) throw Error('stale')
  save({ ...p, sequences: p.sequences.map((v) => (v.id === s.id ? s : v)) }, ids)
}
export function replace(c: Clip, list: Clip[], unlock = false) {
  const s = active(current()),
    t = s.tracks.find((t) => t.id === c.trackId)
  if (!t || !t.clips.includes(c)) throw Error('stale')
  if (t.locked || (!unlock && c.audio.edit?.locked)) throw Error('locked')
  if (c.linkedGroupId && list.length !== 1) throw Error('detach')
  const tracks = s.tracks.map((v) =>
    v === t ? { ...v, clips: v.clips.flatMap((x) => (x === c ? list : [x])) } : v
  )
  sequence(
    { ...s, tracks },
    list.map((x) => x.id)
  )
}
export function update(c: Clip, fn: (next: Clip) => void, unlock = false) {
  attempt(() => {
    const v = edit(c, sequenceSettings(current()))
    fn(v)
    replace(c, [v], unlock)
  })
}
export function frameRange(c: Clip) {
  const clock = sequenceSettings(current()),
    b = bounds(c, clock)
  const [a, z] = get().range
  return [clamp(a, 0, b.length), clamp(z, 0, b.length)] as const
}
export function cursor(c: Clip) {
  const k = sequenceSettings(current()),
    b = bounds(c, k),
    r = frameRange(c)
  return r[0] || r[1]
    ? r[0]
    : clamp(frameToSample(program.get().frame, k.frameRate, k.sampleRate) - b.start, 0, b.length - 1)
}
export function play(c: Clip, mode = 'range') {
  const p = current(),
    clock = sequenceSettings(p),
    b = bounds(c, clock)
  const [a, z] = frameRange(c)
  const first = b.start + (mode === 'to' ? 0 : a),
    last = b.start + (mode === 'from' || (z <= a && mode !== 'to') ? b.length : mode === 'to' ? a : z)
  if (first >= last) return
  const frame = Math.floor(sampleToFrame(first, clock.frameRate, clock.sampleRate))
  program.pause()
  program.seek(frame)
  useAudio.setState({ limit: [first, last] })
  program.play()
}
export function apply(changes: Change[], review = false) {
  const { project: p, revision } = store.getState()
  const plan = createAudioEditPlan(p, revision, changes)
  if (review) {
    desk({ plan, tab: 'batch', message: '' })
    return
  }
  save(applyAudioEditPlan(p, revision, plan))
}
export function applyPlan() {
  const { project, revision } = store.getState()
  if (get().plan) save(applyAudioEditPlan(project, revision, get().plan))
}
export function cross(c: Clip) {
  const k = sequenceSettings(current()),
    s = active(current()),
    o = get()
  const next = s.tracks
    .find((t) => t.id === c.trackId)
    ?.clips.filter(isSound)
    .find((v) => bounds(v, k).start === bounds(c, k).end)
  if (!next) throw Error('adjacent')
  apply([
    {
      clipId: c.id,
      cross: {
        samples: Math.round((o.ms * k.sampleRate) / 1000),
        align: o.align,
        policy: o.policy,
        curve: o.curve,
        incoming: o.after,
        outgoing: o.before
      }
    },
    { clipId: next.id }
  ])
}
export function action(c: Clip, kind: string) {
  const p = current(),
    k = sequenceSettings(p),
    b = bounds(c, k),
    [a, z] = frameRange(c),
    at = cursor(c)
  if (kind === 'gainRange') {
    replace(c, [rangeGain(c, k, a, z, get().deltaDb)])
    return
  }
  if (kind === 'uncrossIn' || kind === 'uncrossOut') {
    const s = active(p),
      t = s.tracks.find((v) => v.id === c.trackId)
    if (!t || t.locked) throw Error('locked')
    const id = kind === 'uncrossIn' ? c.audio.edit?.crossIn : c.audio.edit?.crossOut
    const sounds = t.clips.filter(isSound)
    const l = sounds.find((v) => v.audio.edit?.crossOut === id),
      r = sounds.find((v) => v.audio.edit?.crossIn === id)
    if (!id || !l || !r) throw Error('adjacent')
    const [x, y] = removeCrossfade(l, r, k)
    sequence(
      {
        ...s,
        tracks: s.tracks.map((v) =>
          v === t ? { ...v, clips: v.clips.map((w) => (w === l ? x : w === r ? y : w)) } : v
        )
      },
      [c.id]
    )
    return
  }
  if (kind === 'split') {
    replace(c, split(c, k, at, get().micro ? Math.round(0.003 * k.sampleRate) : 0))
    desk({ range: [0, 0] })
    return
  }
  if (kind === 'trim') {
    replace(c, [trim(c, k, a, z)])
    desk({ range: [0, 0] })
    return
  }
  if (kind === 'copy') {
    desk({ clipboard: { c: a < z ? trim(c, k, a, z) : c, p: p.id } })
    return
  }
  if (kind === 'paste' || kind === 'duplicate') {
    const clip = get().clipboard
    if (kind === 'paste' && clip?.p !== p.id) throw Error('empty')
    const v = move(
      kind === 'paste' ? clip!.c : c,
      k,
      kind === 'paste' ? frameToSample(program.get().frame, k.frameRate, k.sampleRate) : b.end
    )
    v.id = crypto.randomUUID()
    v.trackId = c.trackId
    delete v.linkedGroupId
    delete v.audio.edit!.crossIn
    delete v.audio.edit!.crossOut
    delete v.audio.edit!.inHandle
    delete v.audio.edit!.outHandle
    replace(c, [c, v])
    return
  }
  if (kind === 'insert') {
    const [l, r] = split(c, k, at)
    const n = Math.round((get().ms * k.sampleRate) / 1000)
    const t = active(p).tracks.find((x) => x.id === c.trackId)!
    if (c.linkedGroupId || t.locked || c.audio.edit?.locked) throw Error('detach')
    const list = t.clips.filter(isSound).flatMap((x) => {
      if (x === c) return [l, move(r, k, b.start + at + n)]
      const d = bounds(x, k)
      if (d.start < b.end) return [x]
      if (x.linkedGroupId || x.audio.edit?.locked) throw Error('locked')
      return [move(x, k, d.start + n)]
    })
    sequence({ ...active(p), tracks: active(p).tracks.map((x) => (x === t ? { ...t, clips: list } : x)) })
    return
  }
  if (kind === 'cross') {
    cross(c)
    return
  }
  if (kind === 'mute' || kind === 'lift' || kind === 'remove' || kind === 'rippleTrim') {
    if (a >= z) throw Error('range')
    const ranges: [number, number][] =
      kind === 'rippleTrim'
        ? [[0, a] as [number, number], [z, b.length] as [number, number]].filter(([x, y]) => x < y)
        : [[a, z]]
    apply(
      [{ clipId: c.id, cut: { mode: kind === 'rippleTrim' ? 'remove' : kind, ranges, keep: 0 } }],
      kind === 'remove' || kind === 'rippleTrim'
    )
  }
}
export async function zero(c: Clip, local: number, direction: number) {
  const p = current(),
    clock = sequenceSettings(p),
    hz = clock.sampleRate
  if (c.remap || (c.playbackRate ?? 1) !== 1) throw Error('range')
  const base = Math.round(sourceAt(c, clock) * hz)
  const reply = await send({
    op: 'zero',
    token: 'crossing',
    id: c.assetId,
    stream: c.streams?.a ?? -1,
    at: local + base,
    hz,
    radius: Math.round((get().zeroMs * hz) / 1000),
    direction
  })
  if (p !== current() || reply.cancelled) return local
  if (reply.zero === undefined) throw Error(reply.error)
  return clamp(reply.zero - base, 0, bounds(c, clock).length - 1)
}
export function key(e: KeyboardEvent) {
  if (e.ctrlKey && e.shiftKey && !e.altKey && e.code === 'KeyA') {
    useWorkspaceStore.setState({ space: 'audio' })
    return true
  }
  if (useWorkspaceStore.getState().space !== 'audio' || e.ctrlKey || e.altKey) return false
  const { clipIds, clipId, trackIds } = selected.getState(),
    f = focused(current(), clipIds, clipId)
  const t = f.track ?? f.tracks.find((t) => trackIds.includes(t.id)),
    c = f.clip
  if (e.code === 'Escape') {
    desk({ plan: null, range: [0, 0], message: '' })
    program.pause()
    stopScrub()
    return true
  }
  if (t && (e.code === 'KeyM' || e.code === 'KeyS')) {
    patchTrack(t.id, e.code === 'KeyM' ? { muted: !t.muted } : { solo: !t.solo })
    return true
  }
  if (c && e.code === 'KeyF' && e.shiftKey) {
    attempt(() => cross(c))
    return true
  }
  if (c && (e.code === 'KeyG' || e.code === 'KeyF')) {
    desk({ tab: 'clip' })
    requestAnimationFrame(() =>
      document.querySelector<HTMLInputElement>(e.code === 'KeyG' ? '#audioGain' : '#audioFade')?.focus()
    )
    return true
  }
  return false
}
export function fade(c: Clip, side: 'in' | 'out', n: number) {
  attempt(() => replace(c, [setFade(c, sequenceSettings(current()), side, n, get().curve)]))
}
export function trackPatch(t: TimelineTrack, role: TimelineTrack['role']) {
  const s = active(current())
  if (!t.locked) sequence({ ...s, tracks: s.tracks.map((v) => (v === t ? { ...v, role } : v)) })
}
