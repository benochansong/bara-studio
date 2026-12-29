import { create } from 'zustand'
import type { Project } from '../../../shared/project'
import { useSpeech, openSpeech } from '../speech/jobs'
import { useWorkspaceStore } from '../stores/editor'
export type Action =
  | 'open'
  | 'analyze'
  | 'narration'
  | 'subtitle'
  | 'motion'
  | 'music'
  | 'selected'
  | 'validate'
  | 'preview'
  | 'previous'
  | 'next'
  | 'apply'
  | 'cancel'
export const useSync = create<{ preview?: Project; request?: { act: Action } }>(() => ({}))
export function requestSync(act: Action) {
  useSync.setState({ request: { act } })
  openSpeech('sync')
}
export const combos = {
  open: 'Ctrl+Shift+Y',
  selected: 'Ctrl+Alt+Y',
  preview: 'Shift+Y',
  previous: 'Alt+ArrowLeft',
  next: 'Alt+ArrowRight',
  apply: 'Ctrl+Shift+Enter',
  cancel: 'Escape'
}
export type Bind = keyof typeof combos
const binds = Object.keys(combos) as Bind[]
const alternatives = [
  'Ctrl+Alt+Shift+Y',
  'Ctrl+Alt+Shift+J',
  'Ctrl+Alt+Shift+K',
  'Ctrl+Alt+Shift+U',
  'Ctrl+Alt+Shift+I',
  'Ctrl+Alt+Shift+O',
  'Ctrl+Alt+Shift+P'
]
export const choices = (key: Bind) => [combos[key], ...alternatives]
export const useBinds = create(() => ({ ...combos }))
export function rebind(key: Bind, value: string) {
  if (!choices(key).includes(value) || Object.values(useBinds.getState()).includes(value)) return
  useBinds.setState({ [key]: value })
  try {
    localStorage.setItem('bara.sync.' + key, value)
  } catch {
    return
  }
}
if (typeof localStorage !== 'undefined')
  for (const key of binds) rebind(key, localStorage.getItem('bara.sync.' + key) ?? '')
export function syncKey(e: KeyboardEvent) {
  if (
    e.isComposing ||
    e.keyCode === 229 ||
    e.metaKey ||
    e.defaultPrevented ||
    useWorkspaceStore.getState().dialog ||
    (e.target instanceof Element &&
      e.target.closest('input,select,textarea,[contenteditable=true],[role=menu]'))
  )
    return false
  const combo =
    (e.ctrlKey ? 'Ctrl+' : '') +
    (e.altKey ? 'Alt+' : '') +
    (e.shiftKey ? 'Shift+' : '') +
    e.code.replace(/^Key/, '')
  const action = binds.find((key) => useBinds.getState()[key] === combo)
  if (!action) return false
  const panel = useSpeech.getState().tab === 'sync' && useWorkspaceStore.getState().space === 'director'
  if (!panel && !['open', 'selected', 'preview'].includes(action)) return false
  e.preventDefault()
  if (!e.repeat) requestSync(action)
  return true
}
