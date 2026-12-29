import { create } from 'zustand'
import { active, sequenceSettings, type Project } from '../../../shared/project'
import {
  empty,
  all,
  initial,
  projectItem,
  stamp,
  type Analysis,
  type Item,
  type Note
} from '../../../shared/library/model'
import type { Progress, Request, Response } from '../../../shared/library/ipc'
import {
  createAudioPlacementPlan,
  previewAudioPlacementPlan,
  initialPlan,
  validateAudioPlacementPlan,
  cancelAudioPlacementPlan,
  type Options
} from '../../../shared/library/plan'
import { useDesk, focused } from '../audio/state'
import { bounds } from '../../../shared/audio/clock'
import { program } from '../preview/transport'
import { publish, useProjectStore as projects, useSelectionStore } from '../stores/editor'
import { ko } from '../components/engine/state'
import { usePanel } from './panel'
import { choose, listen, stop, usePlayer } from './player'
export const useSounds = create(() => ({
  db: empty,
  filter: all,
  options: initial,
  cfg: initialPlan,
  tab: 'Info',
  view: 'Wave',
  category: 'all',
  selected: [] as string[],
  current: '',
  message: '',
  busy: false,
  cache: 0,
  progress: null as Progress | null,
  analysis: undefined as Analysis | undefined,
  detail: undefined as Item | undefined
}))
export const patch = useSounds.setState,
  get = useSounds.getState
export function message(en: string, kr: string) {
  patch({ message: ko() ? kr : en })
}
const errors: Record<string, string> = {
  unknown: '알 수 없음',
  invalid: '입력 확인',
  missing: '음원 없음',
  busy: '처리 중',
  stale: '변경된 프로젝트 · 다시 계산하세요',
  changedSource: '원본 변경',
  rightsConflict: '라이선스 정보 충돌',
  cancelled: '취소됨',
  failed: '작업 실패',
  engine: 'FFmpeg 확인',
  offline: '원본 파일 확인',
  range: '시작과 끝 확인',
  collision: '기존 클립과 겹침',
  locked: '잠금 또는 연결 보호',
  limit: '배치 한도 초과',
  handles: '겹침 길이를 줄여 주세요',
  speed: '허용 속도 초과',
  BPM: '박자 정보 필요',
  protected: '기존 속도 또는 출력 경로 보호',
  exists: '같은 이름의 파일이 있습니다'
}
export function fail(e: unknown) {
  const s = e instanceof Error ? e.message : String(e)
  message(s, errors[s] ?? s)
}
export function cancel() {
  const { plan, draft } = usePanel.getState()
  if (plan) cancelAudioPlacementPlan(plan)
  if (draft) program.pause()
  usePanel.setState({ plan: undefined, draft: undefined })
}
export function commit(next: Project) {
  program.pause()
  if (!publish({ ...next, updatedAt: new Date().toISOString() }, { type: 'edit', label: 'audio' }))
    throw Error('invalid')
}
export async function ipc(q: Request) {
  if (!window.studio) throw Error('engine')
  const r = await window.studio.library(q)
  if (r.error) throw Error(r.error)
  return r
}
export async function call(q: Request): Promise<Response> {
  const action = q.op !== 'cancel' && q.op !== 'load'
  if (action && get().busy) return { error: 'busy' }
  if (q.op === 'import' && q.options.copy && !projects.getState().path) {
    message('Save project first', '먼저 프로젝트를 저장하세요')
    return { error: 'missing' }
  }
  if (q.op === 'cancel') stop()
  if (action) patch({ busy: true, message: '' })
  try {
    const r = await ipc(q)
    if (r.catalog) patch({ db: r.catalog, cache: r.cache ?? 0 })
    if (r.cancelled) return r
    if (q.op === 'analyze' && get().current === q.ids[0]) patch({ analysis: r.analysis })
    if (q.op === 'item' && q.action === 'remove' && get().current === q.id) {
      choose()
      patch({ current: '', selected: [], detail: undefined, analysis: undefined })
    }
    if (r.selected?.length && r.catalog) {
      const a = r.catalog.items.find((v) => v.id === r.selected![0])
      if (a) {
        patch({ category: 'all', filter: all })
        select(a, false, false)
      }
      if (q.op === 'import' && q.options.copy) await collect(r.selected, true)
    }
    if (r.added !== undefined || r.duplicates !== undefined)
      message(
        'Added ' + (r.added ?? 0) + ' · duplicates ' + (r.duplicates ?? 0),
        '추가 ' + (r.added ?? 0) + ' · 중복 ' + (r.duplicates ?? 0)
      )
    else if (r.unmatched !== undefined) message('Unmatched ' + r.unmatched, '일치하지 않음 ' + r.unmatched)
    else if (action && q.op !== 'used') message('Saved', '저장됨')
    if (r.issues?.length) patch({ message: get().message + ' · ⚠ ' + r.issues.length + ' ' + r.issues[0] })
    return r
  } catch (e) {
    fail(e)
    return { error: String(e) }
  } finally {
    if (action) patch({ busy: false, progress: null })
  }
}
let request = 0
export function select(a: Item, multi = false, auto = true) {
  const s = get(),
    id = ++request,
    selected = multi
      ? s.selected.includes(a.id)
        ? s.selected.filter((x) => x !== a.id)
        : [...s.selected, a.id]
      : [a.id]
  if (a.id !== s.current) {
    choose(a)
    patch({ analysis: undefined, detail: undefined })
  }
  patch({ current: a.id, selected })
  if (a.offline) return
  if (auto && s.db.prefs.auto) void listen(a, s.db.prefs.policy)
  void ipc({ op: 'detail', id: a.id })
    .then((r) => {
      if (id === request && a.id === get().current)
        patch({ analysis: r.analysis ?? get().analysis, detail: r.item })
    })
    .catch((e) => {
      if (id === request) fail(e)
    })
}
export function setNote(a: Item, value: Note) {
  if (a.provider === 'Project') {
    const p = projects.getState().project
    try {
      commit({
        ...p,
        mediaAssets: p.mediaAssets.map((v) =>
          v.id === a.asset.id
            ? { ...v, audioLibrary: { ...(v.audioLibrary ?? stamp(a)), projectOverride: true, note: value } }
            : v
        )
      })
      message('Saved in project', '프로젝트에 저장됨')
    } catch (e) {
      fail(e)
    }
  } else void call({ op: 'info', id: a.id, value })
}
export function star(a: Item) {
  setNote(a, { ...a.note, favorite: !a.note.favorite })
}
export async function collect(ids: string[], copy = false) {
  const { project: p, revision, path } = projects.getState()
  if (copy && !path) throw Error(ko() ? '먼저 프로젝트를 저장하세요' : 'Save project first')
  const r = await ipc({ op: 'link', ids, copy })
  if (p !== projects.getState().project || revision !== projects.getState().revision) throw Error('stale')
  const assets = new Map(p.mediaAssets.map((a) => [a.id, a]))
  for (const row of r.assets ?? []) assets.set(row.asset.id, row.asset)
  commit({ ...p, mediaAssets: [...assets.values()] })
  message('Linked ' + ids.length, '프로젝트에 연결 ' + ids.length)
}
export function projectAudio(p: Project, offline: string[]) {
  const missing = new Set(offline)
  return p.mediaAssets.filter((a) => a.type === 'audio').map((a) => projectItem(a, missing.has(a.id)))
}
export function options(v: Partial<Options>) {
  patch({ cfg: { ...get().cfg, ...v } })
}
export async function stage(
  items: Item[],
  operation: Options['operation'],
  drop?: { track: string; frame: number }
) {
  if (get().busy) return
  cancel()
  stop()
  const { project: p, revision } = projects.getState(),
    k = sequenceSettings(p),
    cfg = get().cfg,
    a = items[0],
    player = usePlayer.getState()
  const auto = ['All', 'Ambient', 'Effects', 'Music'].includes(operation)
  const o: Options = {
    ...cfg,
    operation,
    selection: useSelectionStore.getState().clipIds,
    track: drop?.track ?? (operation === 'New track' ? '' : cfg.track),
    at: ((drop?.frame ?? program.get().frame) * k.frameRate.den) / k.frameRate.num,
    from: auto || drop || player.id !== a?.id ? 0 : player.from,
    to: auto || drop || player.id !== a?.id ? 0 : player.to,
    repeat: operation === 'Fit' ? cfg.repeat : 0
  }
  if (o.target === 'Audio') {
    const { clip } = focused(p, o.selection, useSelectionStore.getState().clipId)
    const [lo, hi] = useDesk.getState().range
    if (clip && o.selection.length === 1 && hi > lo) {
      const b = bounds(clip, k)
      if (lo >= 0 && hi <= b.length) o.region = [(b.start + lo) / k.sampleRate, (b.start + hi) / k.sampleRate]
    }
  }
  if (!auto && !a) return fail('missing')
  if (!auto && a.note.kind === 'Sound Effects' && cfg.gain === initialPlan.gain) o.gain = cfg.effects
  patch({ busy: true, message: '' })
  try {
    let pool = items
    let plan = createAudioPlacementPlan(p, revision, pool, o)
    // Recompute collisions after measuring only the effects chosen by this seed.
    while (plan.unmeasured.length) {
      const result = await ipc({ op: 'peaks', ids: plan.unmeasured })
      if (result.catalog) patch({ db: result.catalog, cache: result.cache ?? 0 })
      if (p !== projects.getState().project || !usePanel.getState().open) throw Error('stale')
      const peaks = new Map(result.peaks?.map((v) => [v.id, v.peakTime]))
      if (plan.unmeasured.some((id) => !peaks.has(id))) throw Error('missing')
      pool = pool.map((item) =>
        peaks.has(item.id) ? { ...item, thumbnail: { wave: [], peakTime: peaks.get(item.id)! } } : item
      )
      plan = createAudioPlacementPlan(p, revision, pool, o)
    }
    if (!plan.validationResult) throw Error('missing')
    const { assets } = await ipc({ op: 'link', ids: plan.selectedAssets, copy: false })
    if (
      p !== projects.getState().project ||
      revision !== projects.getState().revision ||
      !usePanel.getState().open
    )
      throw Error('stale')
    const draft = previewAudioPlacementPlan(plan, p, revision, assets ?? [])
    usePanel.setState({ draft, plan })
    patch({ tab: 'Plan' })
  } catch (e) {
    fail(e)
  } finally {
    patch({ busy: false, progress: null })
  }
}
export async function apply() {
  const { draft, plan } = usePanel.getState(),
    { project: p, revision } = projects.getState()
  if (!draft || !plan) return
  try {
    if (!validateAudioPlacementPlan(plan, p, revision)) throw Error('stale')
    const ids = plan.selectedAssets.filter((id) => !id.startsWith('p/'))
    const check = await ipc({ op: 'link', ids: plan.selectedAssets, copy: false })
    if (usePanel.getState().plan !== plan || projects.getState().project !== p || !check.assets)
      throw Error('stale')
    for (const { id, asset } of check.assets) {
      const before = draft.mediaAssets.find((v) => v.id === asset.id)
      if (
        !before ||
        before.modifiedAt !== asset.modifiedAt ||
        (!before.audioLibrary?.projectOverride &&
          !id.startsWith('p/') &&
          JSON.stringify(before.audioLibrary) !== JSON.stringify(asset.audioLibrary))
      )
        throw Error('stale')
    }
    cancel()
    commit(draft)
    if (ids.length) void call({ op: 'used', ids })
    message('Placed ' + plan.clips.length, '배치 완료 ' + plan.clips.length)
  } catch (e) {
    fail(e)
  }
}
export function watch() {
  const off = window.studio?.onLibrary((progress) => {
    patch({ progress })
    if (!progress) void call({ op: 'load' })
  })
  const undo = projects.subscribe((s, prev) => {
    if (s.project !== prev.project || s.revision !== prev.revision) {
      if (usePanel.getState().draft) cancel()
      if (s.project.id !== prev.project.id || active(s.project).id !== active(prev.project).id) {
        choose()
        patch({ current: '', analysis: undefined, detail: undefined, selected: [], cfg: initialPlan })
      }
    }
  })
  void call({ op: 'load' })
  return () => {
    request++
    off?.()
    undo()
    cancel()
  }
}
