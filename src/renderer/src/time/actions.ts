import { active, type TimelineClip as Clip } from '../../../shared/project'
import { rate } from '../../../shared/transitions/timing'
import { migrate } from '../../../shared/time/controller'
import { applyTimeRemapPlan, createTimeRemapPlan, type Action } from '../../../shared/time/plan'
import {
  openDialog,
  useProjectStore as store,
  useSelectionStore,
  useWorkspaceStore,
  publish
} from '../stores/editor'
import { program } from '../preview/transport'
export function apply(c: Clip, action: Action['action'], settings?: Action['settings']) {
  const { project: p, revision } = store.getState()
  const plan = createTimeRemapPlan(p, revision, {
    ids: [c.id],
    action,
    settings: settings ?? migrate(c, rate(p)),
    frames: c.durationFrames
  })
  if (!plan.validationResult) return false
  program.pause()
  return publish(applyTimeRemapPlan(plan, p, revision), { type: 'project', label: 'timeEdit' })
}
export function timeKeys(e: KeyboardEvent) {
  if (
    useWorkspaceStore.getState().dialog ||
    !(e.target instanceof Element) ||
    e.target.closest('input,select,textarea,[contenteditable=true],[role=menu]') ||
    !e.target.closest('#timeline')
  )
    return false
  const c = active(store.getState().project)
    .tracks.flatMap((t) => t.clips)
    .find((c) => c.id === useSelectionStore.getState().clipId)
  if (!c || c.type === 'text') return false
  if (e.code === 'KeyR' && (e.altKey || (e.shiftKey && !e.ctrlKey))) {
    e.preventDefault()
    if (e.repeat) return true
    program.pause()
    if (!e.altKey || c.type === 'image' || !apply(c, e.ctrlKey ? 'reset' : 'reverse')) openDialog('timeRemap')
    return true
  }
  if (e.shiftKey && e.code === 'KeyF' && !e.ctrlKey && !e.altKey && c.type === 'video') {
    e.preventDefault()
    program.pause()
    openDialog('hold')
    return true
  }
  return false
}
