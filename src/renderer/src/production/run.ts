import { create } from 'zustand'
import { publish, useProjectStore, useWorkspaceStore, seek } from '../stores/editor'
import { save } from '../features/projects'
import { call, useAI, openAI, config } from '../ai/state'
import { ko } from '../components/engine/state'
import { cancel as cancelVoice } from '../tts/jobs'
import { openSpeech, cancelJob } from '../speech/jobs'
import { produce } from '../script/produce'
import { stop, models } from '../script/session'
import { bridge, commit } from '../storyboard/bridge'
import { configure, prepare } from '../../../shared/production/prepare'
import { production, type Config, type Plan } from '../../../shared/production/model'
import { assess, snapshot, rebuild } from '../../../shared/production/pipeline'
import type { Request, Response } from '../../../shared/production/ipc'
import { active, type Project } from '../../../shared/project'
import { groups } from '../../../shared/production/ipc'
import { budget } from '../../../shared/production/reports'
import type { Space } from '../stores/preferences'
export const store = useProjectStore.getState
const initial = () => ({
  busy: false,
  autoSave: false,
  msg: '',
  step: 1,
  paused: false,
  running: 0,
  writing: false,
  delivery: undefined as Response | undefined,
  include: groups.filter((x) => x !== 'Media') as Request['include']
})
export const ui = create(initial),
  set = ui.setState
useProjectStore.subscribe((s, old) => {
  if (s.history.sessionId !== old.history.sessionId) set(initial())
})
export const t = (a: string, b: string) => (ko() ? b : a)
export function message(e: unknown) {
  const k = e instanceof Error ? e.message : ''
  const errors: Record<string, string[]> = {
    stale: ['Inputs changed. Review again.', '입력이 변경됐습니다. 다시 검토하세요.'],
    history: ['Could not record this edit.', '편집 기록을 저장할 수 없습니다.'],
    empty: ['No eligible items.', '대상 자료가 없습니다.'],
    locked: ['Locked items were preserved.', '잠긴 항목을 보호했습니다.'],
    structure: [
      'Script structure changed. Review the storyboard before rebuilding.',
      '문장 구성이 바뀌었습니다. 스토리보드를 검토한 후 재구성하세요.'
    ],
    pronunciation: ['Review pronunciation conflicts first.', '발음 충돌을 먼저 확인하세요.'],
    language: [
      'Install a Windows speech voice for the script language.',
      '대본 언어에 맞는 Windows 음성을 설치하세요.'
    ],
    model: [
      'Check the selected local model and its installation.',
      '선택한 로컬 모델과 설치 상태를 확인하세요.'
    ],
    network: ['Check the provider connection and request history.', '서비스 연결과 요청 기록을 확인하세요.'],
    auth: ['Check provider credentials in settings.', '설정에서 서비스 인증 정보를 확인하세요.'],
    privacy: [
      'External access is disabled. Choose a local provider.',
      '외부 연결이 차단됐습니다. 로컬 서비스를 선택하세요.'
    ],
    memory: ['Free memory or reduce the workload.', '여유 메모리를 확보하거나 처리량을 줄이세요.'],
    audio: ['Check the source audio and mute settings.', '원본 오디오와 음소거 설정을 확인하세요.'],
    silence: [
      'No speech detected. Check narration levels.',
      '음성이 감지되지 않았습니다. 나레이션 음량을 확인하세요.'
    ],
    worker: ['Verify the local speech worker and model.', '로컬 음성 인식 프로그램과 모델을 확인하세요.'],
    timing: ['Review scene boundaries and locked shots.', '장면 경계와 잠긴 샷을 확인하세요.'],
    copy: [
      'Copy incomplete. Check disk space and permissions.',
      '일부 복사가 끝나지 않았습니다. 여유 공간과 권한을 확인하세요.'
    ],
    cancelled: ['Stopped. Check saved results.', '중단했습니다. 저장된 결과를 확인하세요.'],
    budget: ['Check budget settings.', '예산 설정을 확인하세요.'],
    disk: ['Check free disk space.', '남은 디스크 공간을 확인하세요.'],
    size: ['Project is too large to save.', '프로젝트 저장 크기 제한을 초과했습니다.'],
    ffmpeg: ['Wait for FFmpeg detection and retry.', 'FFmpeg 감지 완료 후 다시 시도하세요.'],
    voice: [
      'Review the narration log and retry missing sentences.',
      '나레이션 기록을 확인하고 누락 문장을 다시 시도하세요.'
    ],
    offline: ['Relink media and try again.', '자료를 다시 연결하고 재시도하세요.'],
    busy: ['Wait for the active render or AI job.', '현재 렌더링 또는 AI 작업이 끝나면 다시 시도하세요.'],
    review: ['Review the current stage first.', '현재 단계를 먼저 검토하세요.']
  }
  return (
    errors[k]?.[Number(ko())] ??
    t('Operation failed. Review inputs and the job log.', '실행 실패. 입력과 작업 기록을 확인하세요.') +
      (/^[a-zA-Z]+$/.test(k) ? ' · ' + k : '')
  )
}
export async function attempt(fn: () => unknown) {
  if (ui.getState().busy) return
  const id = store().history.sessionId
  set({ busy: true, msg: '', paused: false })
  try {
    await fn()
  } catch (e) {
    if (store().history.sessionId === id) set({ msg: message(e) })
  } finally {
    if (store().history.sessionId === id) set({ busy: false, running: 0, writing: false })
  }
}
export function write(p: Project) {
  production.parse(p.ai!.production)
  if (new TextEncoder().encode(JSON.stringify(p)).length > 16500000) throw Error('size')
  if (!publish(p, { type: 'ai', label: 'aiScript' })) throw Error('history')
}
export async function setup(k: Config, saved: Plan['saved']) {
  const p = store().project,
    ai = useAI.getState().info.settings
  const plan = configure(p, k)
  plan.ai.production!.saved = saved
  const model = models().find((m) => m.provider + '/' + m.model === k.model && (!k.local || m.local))
  if (model && plan.ai.writer && !plan.ai.writer.draft.chapters.length) {
    const w = plan.ai.writer
    plan.ai.writer = {
      ...w,
      draft: {
        ...w.draft,
        settings: { ...w.draft.settings, model: { provider: model.provider, model: model.model } }
      }
    }
  }
  const patch = {
    ...(k.local ? { privacy: 'localOnly' as const } : {}),
    ...(k.budget === null ? {} : { project: Math.min(ai.project, k.budget) })
  }
  if (
    ((patch.privacy && ai.privacy !== patch.privacy) ||
      (patch.project !== undefined && patch.project !== ai.project)) &&
    !(await config(patch))
  )
    throw Error('budget')
  if (store().project !== p) throw Error('stale')
  write(snapshot(plan, store().offline, 'configure'))
  set({ step: k.research === 'None' ? 5 : 2 })
}
export function go(n: number, at?: number) {
  set({ step: n })
  if (at !== undefined) seek(at)
  const ai: Record<number, Parameters<typeof openAI>[0]> = {
    1: 'models',
    2: 'research',
    3: 'research',
    4: 'research',
    5: 'writer',
    6: 'writer',
    9: 'storyboard',
    10: 'storyboard',
    11: 'visualPrompts',
    12: 'imageGen',
    13: 'stock',
    14: 'stock'
  }
  if (ai[n]) return openAI(ai[n])
  if (n === 8) return openSpeech()
  if (n === 15) return openSpeech('sync')
  const spaces: Record<number, Space> = {
    7: 'script',
    16: 'captions',
    17: 'motion',
    18: 'audio',
    20: 'export'
  }
  if (spaces[n]) useWorkspaceStore.setState({ space: spaces[n] })
}
export async function deliver(action: Request['action'] = 'inspect') {
  const p = store().project
  const r = await call({ op: 'production', action, project: p, include: ui.getState().include, ko: ko() })
  if (!r.production) throw Error(r.error || 'offline')
  if (p !== store().project) throw Error('stale')
  set({ delivery: r.production })
  return r.production
}
export function pause() {
  if (ui.getState().writing) stop()
  if (ui.getState().running === 7) cancelVoice()
  if (ui.getState().running === 8) cancelJob()
  set({ paused: true })
}
export type Scope = Parameters<typeof rebuild>[1]
export async function execute(scope?: Scope, id = '', generate = false) {
  const session = store().history.sessionId,
    start = Date.now()
  const cancelled = () => store().history.sessionId !== session || ui.getState().paused
  let p = store().project,
    steps: number[] = []
  const k = p.ai!.production!.config
  const custom = k.mode === 'Custom',
    manual = k.mode === 'Manual' || k.mode === 'Assisted'
  const previous = store().offline
  if (p.ai!.production!.sequence !== p.activeSequenceId) throw Error('stale')
  if (
    k.local &&
    useAI.getState().info.settings.privacy !== 'localOnly' &&
    !(await config({ privacy: 'localOnly' }))
  )
    throw Error('review')
  const state = await deliver()
  if ((state.free ?? Infinity) < 100 * 1024 * 1024) throw Error('disk')
  const minimum = {
    'Low Memory': 256,
    Auto: 512,
    Balanced: 768,
    Performance: 1024,
    'Maximum Quality': 2048,
    Custom: 512
  }
  if (state.ram < minimum[k.profile] * 1024 * 1024) throw Error('memory')
  const allow = scope ? rebuild(p, scope, id, previous) : undefined
  try {
    if (generate) {
      const d = p.ai?.writer?.draft
      if (!d || d.status === 'approved' || d.chapters.length || d.settings.topic !== k.topic)
        throw Error('locked')
      const m = d.settings.model
      const available = () =>
        models().some((x) => x.local && (!m || (m.model === x.model && m.provider === x.provider)))
      if (!available()) {
        // Main shares the in-flight discovery task with the workspace.
        await call({ op: 'refresh' })
        if (cancelled()) return
        if (store().project !== p) throw Error('stale')
        if (!available()) throw Error('model')
      }
      steps = [5]
      set({ running: 5, writing: true })
      await produce('quick', t)
      if (store().history.sessionId !== session) return
      p = store().project
      set({ writing: false })
    }
    const tasks = scope
      ? [11, 13]
      : manual
        ? generate
          ? []
          : [ui.getState().step]
        : custom
          ? k.auto
          : [9, 10, 11, 13]
    steps.push(...tasks.filter((i) => [9, 10, 11, 13].includes(i)))
    set({ running: steps[0] ?? 19 })
    const next = await prepare(p, steps, previous, allow?.scenes, cancelled, scope === 'changed')
    if (p !== store().project || store().offline !== previous) throw Error('stale')
    const cost = budget(useAI.getState().info.cloud?.charges ?? [], p.id, k.budget)
    const result = {
      ...next,
      ai: { ...next.ai, production: { ...next.ai.production!, exported: state.output } }
    }
    const saved = snapshot(
      result,
      previous,
      cancelled() ? 'pause' : 'validate',
      !cost.items.length || cost.unknown ? null : cost.estimate,
      { steps, start },
      cancelled() ? 'Paused' : undefined
    )
    write(saved)
    const target = saved.ai.production.stages.find((s) =>
      ['Waiting for Approval', 'Ready', 'Needs Rebuild', 'Failed', 'Partially Completed'].includes(s.status)
    )
    set({ step: target?.id ?? 19 })
    if (ui.getState().autoSave && store().path && (await save()))
      set({ msg: t('Checkpoint saved', '체크포인트 저장됨') })
    else set({ msg: t('Save project to keep progress', '진행 상태를 보관하려면 프로젝트를 저장하세요') })
  } catch (e) {
    if (
      store().history.sessionId === session &&
      steps.length &&
      !(e instanceof Error && e.message === 'stale')
    ) {
      const error = e instanceof Error && /^[a-z]+$/i.test(e.message) ? e.message : 'failed'
      write(
        snapshot(
          store().project,
          store().offline,
          cancelled() ? 'pause' : 'failed',
          null,
          { steps, start, error },
          cancelled() ? 'Paused' : 'Review'
        )
      )
    }
    throw e
  }
}
export function assemble(
  mode: 'New Sequence' | 'Add Selection' | 'Update Linked',
  chapter = '',
  missing = false
) {
  const { project: p, offline } = store(),
    b = p.ai?.storyboard
  if (!b || p.ai?.production?.sequence !== p.activeSequenceId) throw Error('stale')
  const valid = assess(p, offline).q.valid
  const linked = new Set(active(p).tracks.flatMap((t) => t.clips.map((c) => c.metadata?.shot)))
  const scenes = b.scenes.filter((s) => !chapter || s.chapter === chapter)
  const shots = scenes.flatMap((s) =>
    s.shots.filter((h) => valid.has(h.id) && (!missing || !linked.has(h.id))).map((h) => h.id)
  )
  if (!shots.length) throw Error('empty')
  const selected = new Set(shots)
  const draft = bridge(p, b, {
    mode,
    ids: scenes.filter((s) => s.shots.some((h) => selected.has(h.id))).map((s) => s.id),
    shots,
    exclude: true,
    graphics: true,
    offline
  })
  if (
    !draft.plan.ops.some((x) => x.type === 'image' || x.type === 'video') ||
    draft.plan.issues.some((x) => x.level === 'critical')
  )
    throw Error('locked')
  if (
    !window.confirm(
      t(
        'Apply reviewed edits? Operations / removals / warnings',
        '검토한 편집을 적용할까요? 작업 / 제거 / 경고'
      ) +
        '  ' +
        [draft.plan.ops.length, draft.removed, draft.plan.issues.length].join(' / ')
    )
  )
    return
  if (p !== store().project) throw Error('stale')
  const next = commit(p, draft, offline)
  const result = {
    ...next,
    ai: { ...next.ai!, production: { ...p.ai.production, sequence: next.activeSequenceId } }
  }
  write(snapshot(result, offline, 'assemble'))
}
