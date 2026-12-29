import { create } from 'zustand'
import { diff } from '../../../shared/recovery/delta'
import type { Delivery, Reason, Request, Reply, Save, Entry } from '../../../shared/recovery/model'
import { changesSinceSave } from '../large/changes'
import { adjusting, openDialog, useProjectStore as project, useWorkspaceStore } from '../stores/editor'
import { usePreferencesStore } from '../stores/preferences'
import type { Key } from '../i18n'
type Editor = ReturnType<typeof project.getState>
const prefs = () => usePreferencesStore.getState().recovery
export const useRecovery = create(() => ({
  status: '' as Key | '',
  busy: false,
  info: {} as Reply,
  point: undefined as Entry | undefined,
  safe: false,
  render: undefined as undefined | { id: string; delivery: Delivery },
  warning: '' as Key | ''
}))
const set = useRecovery.setState
export const ask = async (q: Request): Promise<Reply> => {
  try {
    return (await window.studio?.recovery(q)) ?? { error: 'failed' }
  } catch {
    return { error: 'failed' }
  }
}
export const issue = (e: Reply['error']): Key =>
  e === 'space'
    ? 'rSpace'
    : e === 'storage'
      ? 'rStorage'
      : e === 'dependency'
        ? 'rDependent'
        : e === 'invalid'
          ? 'rInvalid'
          : e === 'busy'
            ? 'rBusy'
            : 'rFailure'
let last: { project: Editor['project']; entry: Entry } | undefined
let active: Promise<boolean> | undefined
let manual = Promise.resolve()
let due = 0
let paused = false
export function dueNow(
  s: Pick<Editor, 'dirty' | 'status' | 'restoring' | 'switching'>,
  gesture: boolean,
  focus: boolean
) {
  return s.dirty && !gesture && !s.restoring && !s.switching && s.status !== 'saving' && !focus
}
const enabled = (kind: Reason) => {
  const p = prefs()
  return (
    kind === 'checkpoint' ||
    kind === 'restore' ||
    kind === 'emergency' ||
    (kind === 'manual'
      ? p.versions
      : p.enabled &&
        (kind === 'auto' ||
          (kind === 'major' && p.major) ||
          (kind === 'export' && p.beforeExport) ||
          (kind === 'ai' && p.beforeAI) ||
          (kind === 'close' && p.close)))
  )
}
async function write(kind: Reason, state: Editor, delivery?: Delivery) {
  const settings = prefs()
  const h = state.history
  const base = last?.entry.session === h.sessionId && last.entry.revision < state.revision ? last : undefined
  const delta = kind === 'auto' && settings.incremental && base ? diff(base.project, state.project) : null
  const q: Save = {
    op: 'store',
    delivery,
    kind,
    session: h.sessionId,
    settings,
    changes: changesSinceSave(state.project, h, state.revision),
    ...(delta && base ? { base: base.entry.id, delta } : { serialized: JSON.stringify(state.project) })
  }
  let result = await ask(q)
  if ((result.error === 'base' || result.error === 'invalid') && q.base)
    result = await ask({ ...q, base: undefined, delta: undefined, serialized: JSON.stringify(state.project) })
  if (!result.entry) {
    set({ status: issue(result.error), warning: issue(result.error) })
    return false
  }
  if (project.getState().history.sessionId === h.sessionId) {
    last = { project: state.project, entry: result.entry }
    set({
      point: result.entry,
      status: kind === 'checkpoint' ? 'rCheckpointSaved' : 'rCopySaved',
      warning: result.emergency ? 'rEmergency' : ''
    })
  }
  return true
}
export async function capture(
  kind: Reason,
  state = project.getState(),
  delivery?: Delivery
): Promise<boolean> {
  if (!enabled(kind)) return true
  if (adjusting() || state.restoring || state.switching) return false
  if (kind === 'auto' && active) return active
  const op = manual.then(async () => {
    if (
      kind === 'auto' &&
      (state.history.sessionId !== project.getState().history.sessionId ||
        last?.entry.state === state.history.currentId)
    )
      return true
    set({ busy: true, status: 'rSaving' })
    try {
      return await write(kind, state, delivery)
    } catch {
      set({ warning: 'rFailure' })
      return false
    } finally {
      set({ busy: false })
    }
  })
  manual = op.then(() => {})
  active = op
  try {
    return await op
  } finally {
    if (active === op) active = undefined
  }
}
export async function refresh(init = false) {
  const info = await ask({ op: 'list', init })
  if (info.error) {
    set({ warning: issue(info.error) })
    return
  }
  const health = info.health
  const danger = health?.source === 'changed' || health?.source === 'unavailable'
  const previous = paused
  paused = danger
  const pending = info.items?.some((i) => i.interrupted)
  const warning = health?.fallback
    ? 'rEmergency'
    : danger
      ? health?.source === 'changed'
        ? 'rChanged'
        : 'rStorage'
      : health && (!health.writable || health.free < 10737418240 || health.used > prefs().gib * 1073741824)
        ? 'rSpace'
        : ''
  const old = useRecovery.getState().warning
  set({
    info,
    safe: !!info.safe,
    warning: warning || (['rEmergency', 'rStorage', 'rChanged', 'rSpace'].includes(old) ? '' : old)
  })
  if (init && pending && prefs().crash) {
    set({ status: 'rAvailable' })
    if (!useWorkspaceStore.getState().dialog && !project.getState().dirty) openDialog('recovery54')
  }
  if (danger && !previous && project.getState().dirty) void capture('emergency')
}
export function monitor() {
  if (!window.studio?.recovery) {
    window.dispatchEvent(new CustomEvent('studio-start',{detail:4}))
    return
  }
  let stopped = false
  let pointer = false
  const down = () => {
      pointer = true
    },
    up = () => {
      pointer = false
    }
  window.addEventListener('pointerdown', down, true)
  window.addEventListener('pointerup', up, true)
  window.addEventListener('pointercancel', up, true)
  window.addEventListener('blur', up)
  due = Date.now() + prefs().seconds * 1000
  const settings = usePreferencesStore.subscribe((s, b) => {
    if (s.recovery !== b.recovery) due = Date.now() + s.recovery.seconds * 1000
  })
  const sub = project.subscribe((s, b) => {
    if (s.history.sessionId !== b.history.sessionId) {
      last = undefined
      due = Date.now() + prefs().seconds * 1000
      set({ point: undefined, status: '', warning: '', render: undefined })
      paused = false
    } else if (
      s.revision !== b.revision &&
      s.history.cursor > b.history.cursor &&
      b.dirty &&
      !b.restoring &&
      !adjusting()
    ) {
      const entry = s.history.entries.at(-1)
      if (entry && (entry.clips.length >= 50 || s.project.sequences.length < b.project.sequences.length))
        void capture('major', b)
    }
  })
  const timer = setInterval(() => {
    const settings = prefs(),
      s = project.getState()
    if (
      !settings.enabled ||
      active ||
      Date.now() < due ||
      !dueNow(
        s,
        pointer || adjusting(),
        !settings.background && (!document.hasFocus() || !!useWorkspaceStore.getState().dialog)
      )
    )
      return
    due = Date.now() + settings.seconds * 1000
    if (last?.entry.state !== s.history.currentId) void capture('auto')
  }, 1000)
  const health = setInterval(() => {
    if (!active && !stopped) void refresh()
  }, 30000)
  window.dispatchEvent(new CustomEvent('studio-start',{detail:3}))
  void refresh(true).finally(()=>{if(!stopped)window.dispatchEvent(new CustomEvent('studio-start',{detail:4}))})
  return () => {
    stopped = true
    clearInterval(timer)
    clearInterval(health)
    sub()
    settings()
    window.removeEventListener('pointerdown', down, true)
    window.removeEventListener('pointerup', up, true)
    window.removeEventListener('pointercancel', up, true)
    window.removeEventListener('blur', up)
  }
}
