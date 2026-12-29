import { create } from 'zustand'
import { active, sequenceSettings, type Project, type TimelineClip } from '../../../shared/project'
import { createCamera, camera, type Camera } from '../../../shared/camera/model'
import {
  projectCameras,
  applyCameraMotionPlan,
  previewCameraMotionPlan,
  type CameraMotionPlan
} from '../../../shared/camera/plan'
import { preset } from '../../../shared/camera/presets'
import { useWorkspaceStore, useSelectionStore, useProjectStore, publish } from '../stores/editor'
import { useLibrary } from '../features/media'
import { program } from '../preview/transport'
import type { Key } from '../i18n'
import { current } from '../animation/state'
export const guides = [
  'position',
  'target',
  'path',
  'start',
  'end',
  'focus',
  'safe',
  'rotation',
  'zoom',
  'depth'
] as const
export type Guide = (typeof guides)[number]
export const useCamera = create(() => ({
  editing: false,
  preview: undefined as Project | undefined,
  draft: undefined as Camera | undefined,
  plan: undefined as CameraMotionPlan | undefined,
  clipboard: undefined as Camera | undefined,
  hidden: [] as Guide[],
  progress: -1,
  issue: '' as '' | Key,
  focusMode: false,
  pose: 0
}))
export const setCamera = useCamera.setState
export const state = useCamera.getState
const store = useProjectStore.getState
export function clear() {
  setCamera({
    preview: undefined,
    draft: undefined,
    issue: '',
    focusMode: false,
    plan: undefined,
    progress: -1,
    pose: 0
  })
}
export function settingsFor(c: TimelineClip) {
  return c.camera ?? createCamera(c.id, c.durationFrames)
}
export function propose(v: Camera) {
  const item = current(),
    p = store().project
  if (!item || item.locked || item.offline) return
  const result = camera.safeParse(v)
  if (!result.success) {
    setCamera({ issue: 'cameraInvalid' })
    return
  }
  useLibrary.setState({ source: false })
  setCamera({
    draft: result.data,
    plan: undefined,
    issue: '',
    preview: projectCameras(p, new Map([[item.id, result.data]]))
  })
}
export function proposePlan(plan: CameraMotionPlan) {
  const { project, revision } = store()
  setCamera({
    draft: undefined,
    plan,
    preview: plan.generatedMotions.length ? previewCameraMotionPlan(project, revision, plan) : undefined,
    issue: '',
    progress: -1
  })
}
export function previewClip(c: TimelineClip) {
  useLibrary.setState({ source: false })
  program.seek(c.startFrame)
  program.play()
}
export function applyCamera() {
  const { draft, plan } = state()
  const { project, revision } = store()
  if (!draft && !plan) return
  try {
    const item = current()
    if (!plan && (!item || item.locked || item.offline)) return
    const next = plan
      ? applyCameraMotionPlan(project, revision, plan)
      : projectCameras(project, new Map([[item!.id, draft]]))
    if (
      !publish(
        { ...next, updatedAt: new Date().toISOString() },
        {
          type: 'transform',
          label: plan ? 'cameraBatch' : 'cameraMotion',
          count: plan?.generatedMotions.length ?? 1
        }
      )
    )
      throw Error()
    clear()
  } catch {
    setCamera({ issue: 'cameraInvalid' })
  }
}
export function choose(c: TimelineClip, index: number, intensity: Camera['intensity']) {
  const p = store().project,
    frame = sequenceSettings(p)
  const settings = state().draft ?? settingsFor(c)
  const result = preset(
    index,
    c.durationFrames,
    frame,
    frame.frameRate.num / frame.frameRate.den,
    c.id,
    intensity
  )
  result.layers = settings.layers
  result.locked = settings.locked
  result.excluded = settings.excluded
  propose(result)
  setCamera({ pose: 0 })
}
export function now() {
  const v = current()
  return v ? program.get().frame - v.clip.startFrame : 0
}
let cancel: (() => void) | undefined
export function session(fn?: () => void) {
  cancel = fn
}
export function escapeCamera() {
  if (cancel) {
    cancel()
    cancel = undefined
    return true
  }
  if (state().preview || state().progress >= 0 || state().plan) {
    clear()
    return true
  }
  return false
}
useWorkspaceStore.subscribe((s, b) => {
  if (s.space !== b.space) {
    clear()
    setCamera({ editing: s.space === 'motion' })
    if (s.space === 'motion') useLibrary.setState({ source: false })
  }
})
useSelectionStore.subscribe((s, b) => {
  if (s.clipId !== b.clipId && !state().plan) clear()
})
useProjectStore.subscribe((s, b) => {
  if (
    s.revision !== b.revision ||
    s.project.id !== b.project.id ||
    s.project.activeSequenceId !== b.project.activeSequenceId
  )
    clear()
})
export function saveSettings(change: Partial<Project>) {
  const p = store().project
  return publish(
    { ...p, ...change, updatedAt: new Date().toISOString() },
    { type: 'transform', label: 'cameraMotion' }
  )
}
export function changeAspect(width: number, height: number) {
  const p = store().project,
    seq = active(p),
    settings = sequenceSettings(p)
  if (
    Number.isInteger(width) &&
    Number.isInteger(height) &&
    Math.min(width, height) >= 16 &&
    Math.max(width, height) <= 8192
  )
    saveSettings({
      sequences: p.sequences.map((s) => (s === seq ? { ...s, settings: { ...settings, width, height } } : s))
    })
  else setCamera({ issue: 'cameraInvalid' })
}
