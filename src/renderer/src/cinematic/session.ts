import { useState, useEffect, useRef, useMemo } from 'react'
import { useProjectStore, useSelectionStore, publish } from '../stores/editor'
import { useLabel } from '../components/engine/state'
import { cloneSequence } from '../timeline/commands'
import { analyzeSequence, type Scene } from '../../../shared/cinematic/analyze'
import { camera, type Camera, type Pose } from '../../../shared/camera/model'
import { projectCameras } from '../../../shared/camera/plan'
import { compileCameraDirection } from '../../../shared/director/compiler'
import { generate, batch, type CinematicCameraPlan as Plan } from '../../../shared/cinematic/planner'
import { safety } from '../../../shared/cinematic/safety'
import { base, type Preferences, type Depth } from '../../../shared/cinematic/schema'
import { Analyzer, track } from './media'
import type { Size } from '../../../shared/geometry'
type Drafts = Map<string, Plan>
type Job = { progress: number; eta: number; state: string }
export function useSession(initial?: string, version?: import('../../../shared/director/model').Version) {
  const { project, offline } = useProjectStore(),
    l = useLabel(),
    a = useMemo(() => analyzeSequence(project, offline, version), [project, offline, version])
  const [correct, correctAt] = useState('')
  const [reader] = useState(() => new Analyzer()),
    [index, pick] = useState(() =>
      Math.max(
        0,
        a.rows.findIndex((x) => x.c.id === initial)
      )
    ),
    [n, seek] = useState(0),
    [playing, play] = useState(false)
  const [options, config] = useState<Preferences>(base),
    [plans, set] = useState<Drafts>(new Map()),
    [size, resize] = useState<Size>({ width: a.format.width, height: a.format.height }),
    [message, tell] = useState(''),
    [job, report] = useState<Job>(),
    [key, keyAt] = useState(0),
    [clipboard, copy] = useState<Pose[]>([]),
    [filter, filterBy] = useState('All'),
    [quality, qualityAt] = useState(1),
    [view, viewAs] = useState('Camera'),
    [entries, log] = useState<Record<string, string>>({})
  const cancel = useRef<AbortController | null>(null),
    past = useRef<Drafts[]>([]),
    future = useRef<Drafts[]>([]),
    drag = useRef<Drafts | null>(null)
  const r = a.rows[index],
    id = r?.c.id,
    q = plans.get(id),
    cam = q?.camera,
    dir = cam?.direction,
    k = dir?.settings ?? options,
    subjects = dir?.subjects ?? [],
    locked = !!(
      r?.locked ||
      cam?.locked ||
      r?.missing ||
      job ||
      (r?.protected && (!r?.c.camera?.direction || !q))
    ),
    last = (r?.c.durationFrames ?? 1) - 1
  const selected = useSelectionStore((s) => s.clipIds)
  const changed = size.width !== a.format.width || size.height !== a.format.height
  useEffect(() => () => cancel.current?.abort(), [])
  useEffect(() => {
    if (!playing || !r) return
    const start = performance.now(),
      frame = n >= last ? 0 : n
    let raf = 0
    function tick(t: number) {
      const f = Math.min(last, Math.max(0, frame + Math.floor(((t - start) * a.fps) / 1000)))
      seek(f)
      if (f < last) raf = requestAnimationFrame(tick)
      else play(false)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, index, last, a.fps])
  function error(e: unknown) {
    const msg = e instanceof Error ? e.message : ''
    tell(
      msg === 'stale'
        ? l('Project changed. Analyze again.', '프로젝트 변경됨. 다시 분석하세요.')
        : msg === 'locked'
          ? l('Locked or protected edit', '잠금 또는 수동 편집 보호')
          : msg === 'collision'
            ? l('Keyframe collision', '키프레임 충돌')
            : msg === 'depth'
              ? l('Check depth map', '깊이맵 확인')
              : msg === 'history'
                ? l('Could not record edit', '편집 기록 실패')
                : l('Check media, format and values', '미디어, 형식 및 값 확인')
    )
  }
  function safe(fn: () => unknown) {
    try {
      Promise.resolve(fn()).catch(error)
    } catch (e) {
      error(e)
    }
  }
  function record(next: Drafts) {
    if (!drag.current) {
      past.current = [...past.current.slice(-29), plans]
      future.current = []
    }
    set(next)
    tell('')
  }
  function end() {
    if (drag.current) {
      past.current = [...past.current.slice(-29), drag.current]
      future.current = []
      drag.current = null
    }
  }
  function undo(redo = false) {
    const [from, to] = redo ? [future, past] : [past, future],
      target = from.current.pop()
    if (target) {
      to.current.push(plans)
      set(target)
      resize(target.values().next().value?.format ?? { width: a.format.width, height: a.format.height })
    }
  }
  function select(i: number) {
    correctAt('')
    pick(i)
    seek(0)
    play(false)
    keyAt(0)
    tell('')
  }
  function put(plan: Plan) {
    record(new Map(plans).set(id, plan))
  }
  function edit(fn: (c: Camera) => void, force = false) {
    if (!cam || !dir || (locked && !force)) return
    safe(() => {
      const next = structuredClone(cam)
      fn(next)
      if (JSON.stringify(cam.poses) !== JSON.stringify(next.poses)) next.direction!.customPath = true
      next.direction!.manual = true
      next.direction!.updatedAt = Date.now()
      put({
        ...q!,
        camera: camera.parse(next),
        warnings: safety(r, next, q!.format, a.fps),
        status: 'Pending'
      })
    })
  }
  function change(
    patch: Partial<Preferences> = {},
    list = subjects,
    route = dir?.route,
    fmt = size,
    depth: Depth | undefined = dir?.depth
  ) {
    if (locked) return
    const keepPath = arguments.length < 3
    const updated = { ...k, ...patch }
    if (!q && route === undefined && !list.length) {
      config(updated)
      return
    }
    if (cam?.poses.some((x) => x.locked)) {
      error(Error('locked'))
      return
    }
    safe(() => {
      const next = generate(
        a,
        r,
        updated,
        list,
        route,
        plans.get(a.rows[index - 1]?.c.id)?.camera,
        fmt,
        depth
      )
      if (cam && dir?.customPath && keepPath) {
        next.camera.poses = structuredClone(cam.poses)
        next.camera.direction!.customPath = true
        next.warnings = safety(r, next.camera, fmt, a.fps)
      }
      config(updated)
      put(next)
      keyAt(0)
    })
  }
  async function run(
    fn: (signal: AbortSignal, progress: (v: number, state: string) => void) => Promise<void>
  ) {
    cancel.current?.abort()
    play(false)
    const c = new AbortController()
    cancel.current = c
    const start = performance.now()
    const progress = (v: number, state: string) =>
      report({
        progress: v,
        eta: v > 0 ? Math.round(((1 - v) * (performance.now() - start)) / v / 1000) : 0,
        state
      })
    progress(0, 'Analyzing')
    tell('')
    try {
      await fn(c.signal, progress)
    } catch (e) {
      if (!c.signal.aborted) error(e)
    } finally {
      if (c.signal.aborted) tell(l('Cancelled · completed scenes retained', '취소됨 · 완료한 장면 유지'))
      c.abort()
      if (cancel.current === c) {
        cancel.current = null
        report(undefined)
      }
    }
  }
  function accept(list: Plan[], auto = false) {
    safe(() => {
      const current = useProjectStore.getState()
      if (current.project !== project) throw Error('stale')
      const p = compileCameraDirection(
        project,
        list.map((v) => (auto ? v : { ...v, status: 'Approved' })),
        current.offline,
        changed ? cloneSequence : undefined,
        version
      )
      if (
        new TextEncoder().encode(JSON.stringify(p)).length > 16500000 ||
        !publish(p, {
          type: 'transform',
          label: list.length > 1 ? 'cameraBatch' : 'cameraMotion',
          count: list.length
        })
      )
        throw Error('history')
      const applied = new Set(list.map((v) => v.camera.direction!.clipId)),
        pending = new Map(plans)
      for (const id of applied) pending.delete(id)
      const kept = new Map<string, Plan>()
      if (pending.size) {
        const after = analyzeSequence(p, current.offline, version)
        for (const [id, plan] of pending) {
          const before = a.rows.find((r) => r.c.id === id)
          if (!before) continue
          const row = changed ? after.rows[before.index] : after.rows.find((y) => y.c.id === id)
          if (!row || row.sourceKey !== before.sourceKey || row.locked || row.missing) continue
          const draft = structuredClone(plan),
            d = draft.camera.direction!
          d.sequenceId = after.x.s.id
          d.sourceRevision = after.revision
          d.clipId = row.c.id
          d.shotId = row.shotId
          d.sceneId = row.sceneId
          draft.warnings = safety(row, draft.camera, draft.format, after.fps)
          if (changed && draft.status === 'Approved') draft.status = 'Pending'
          kept.set(row.c.id, draft)
        }
      }
      set(kept)
      past.current = []
      future.current = []
      log(Object.fromEntries(list.map((x) => [x.camera.direction!.clipId, 'Applied'])))
      tell(l('Applied', '적용됨') + ' · ' + list.length)
    })
  }
  function all(resume = false, selectedOnly = false) {
    if (
      k.mode === 'Manual' ||
      (k.mode === 'Full Automatic' &&
        !window.confirm(
          l('Apply only validated safe motions automatically?', '안전 검증을 통과한 연출만 자동 적용할까요?')
        ))
    )
      return
    const next = new Map(plans),
      skip = new Set(
        a.rows
          .filter(
            (y) =>
              (selectedOnly && !selected.includes(y.c.id)) ||
              plans.get(y.c.id)?.camera.locked ||
              plans.get(y.c.id)?.camera.direction?.manual ||
              plans.get(y.c.id)?.status === 'Rejected'
          )
          .map((y) => y.c.id)
      )
    void run(async (signal, progress) => {
      const results = await batch(
        a,
        k,
        (y) => reader.read(y, a.fps, signal),
        signal,
        (y, p, state) => {
          log((prev) => ({ ...prev, [y.c.id]: state }))
          progress((y.index + (state === 'Ready' ? 1 : 0)) / a.rows.length, state)
          if (p) {
            next.set(y.c.id, p)
            set(new Map(next))
          }
        },
        size,
        skip,
        resume ? plans : undefined
      )
      record(next)
      if (signal.aborted) return
      const valid = [...results.values()].filter((b) => b.status === 'Approved')
      if (k.mode === 'Full Automatic' && valid.length) accept(valid, true)
      else tell(l('Ready for review', '검토 대기') + ' · ' + results.size)
    })
  }
  function analyze() {
    void run(async (signal) => {
      const list = await reader.read(r, a.fps, signal)
      signal.throwIfAborted()
      if (
        cam?.direction?.customPath &&
        !window.confirm(l('Regenerate this edited draft?', '직접 편집한 초안을 다시 생성할까요?'))
      )
        return
      const keep = subjects.filter((s) => s.selected || s.locked)
      if (cam?.poses.some((p) => p.locked)) throw Error('locked')
      put(
        generate(
          a,
          r,
          k,
          [...keep, ...list.filter((s) => !keep.some((b) => b.id === s.id))].slice(0, 12),
          undefined,
          plans.get(a.rows[index - 1]?.c.id)?.camera,
          size,
          dir?.depth
        )
      )
      keyAt(0)
    })
  }
  function follow(direction: 'Both' | 'Forward' | 'Backward') {
    void run(async (signal, progress) => {
      const list = await track(r, a.fps, n, subjects, k.tracking, direction, signal, (f) =>
        progress(f, 'Tracking')
      )
      signal.throwIfAborted()
      change({}, list, dir?.route ?? 36)
    })
  }
  function reframe(format: Size, mode: Preferences['reframe']) {
    if (locked) return
    if (
      format.width < 2 ||
      format.height < 2 ||
      format.width > 8192 ||
      format.height > 8192 ||
      format.width * format.height > 33554432 ||
      format.width % 2 ||
      format.height % 2
    ) {
      tell(l('Use even dimensions up to 8192', '8192 이하 짝수 해상도 사용'))
      return
    }
    if (cam?.poses.some((p) => p.locked)) return error(Error('locked'))
    if (
      (size.width !== format.width || size.height !== format.height) &&
      plans.size > 1 &&
      !window.confirm(
        l('Clear other drafts and reframe this scene?', '다른 초안을 지우고 이 장면을 재구성할까요?')
      )
    )
      return
    safe(() => {
      const p = generate(
        a,
        r,
        { ...k, reframe: mode },
        subjects,
        dir?.route ?? 36,
        undefined,
        format,
        dir?.depth
      )
      if (cam && dir?.customPath) {
        p.camera.poses = cam.poses.map((k) => ({
          ...k,
          x: (k.x * format.width) / size.width,
          y: (k.y * format.height) / size.height
        }))
        p.camera.direction!.customPath = true
        p.warnings = safety(r, p.camera, format, a.fps)
      }
      resize(format)
      record(new Map([[id, p]]))
      viewAs('Camera')
      keyAt(0)
    })
  }
  function load(y: Scene) {
    if (changed)
      return tell(
        l(
          'Return to the source size before opening the saved path.',
          '원래 해상도로 돌아간 후 저장된 경로를 여세요.'
        )
      )
    const c = y.c.camera
    if (!c?.direction) return
    const updated = structuredClone(c)
    updated.direction!.sourceRevision = a.revision
    updated.direction!.manual = true
    put({
      camera: updated,
      format: a.format,
      status: 'Pending',
      warnings: safety(y, updated, a.format, a.fps)
    })
  }
  function unlock() {
    if (r.protectedScene || !r.c.camera?.locked || !r.c.camera.direction || r.missing) return
    if (window.confirm(l('Unlock the saved camera path?', '저장된 카메라 경로 잠금을 해제할까요?'))) {
      const next = projectCameras(project, new Map([[id, { ...r.c.camera, locked: false }]]))
      if (publish(next, { type: 'transform', label: 'cameraMotion' })) {
        set(new Map())
        past.current = []
        future.current = []
      }
    }
  }
  function reset() {
    if (
      !q &&
      r.c.camera?.direction &&
      !r.locked &&
      !r.c.camera.poses.some((x) => x.locked) &&
      !r.c.camera.direction.subjects.some((x) => x.locked)
    ) {
      if (window.confirm(l('Remove the applied camera?', '적용한 카메라를 지울까요?')))
        publish(projectCameras(project, new Map([[id, undefined]])), {
          type: 'transform',
          label: 'cameraMotion'
        })
    } else if (q && !q.camera.locked) {
      const next = new Map(plans)
      next.delete(id)
      record(next)
    }
  }
  return {
    unlock,
    correct,
    correctAt,
    a,
    r,
    id,
    q,
    k,
    cam,
    dir,
    locked,
    subjects,
    index,
    n,
    seek,
    play,
    playing,
    last,
    plans,
    put,
    change,
    edit,
    job,
    message,
    analyze,
    all,
    accept,
    select,
    follow,
    reframe,
    size,
    changed,
    reset,
    load,
    key,
    keyAt,
    copy,
    clipboard,
    undo,
    past,
    future,
    drag,
    end,
    view,
    viewAs,
    quality,
    qualityAt,
    entries,
    filter,
    filterBy,
    selected,
    report,
    tell,
    error,
    safe,
    cancel,
    l,
    record
  }
}
export type Session = ReturnType<typeof useSession>
