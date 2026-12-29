import { content, primary } from '../../../shared/i18n/model'
import { useState, useRef, useEffect, useMemo } from 'react'
import { active, type Project } from '../../../shared/project'
import { settings, uid, type Options, type Candidate } from '../../../shared/shorts/schema'
import { context, request, revision, type Analysis } from '../../../shared/shorts/context'
import { find, hook, ending, rankingSeries } from '../../../shared/shorts/select'
import { addSequences, build } from '../../../shared/shorts/compile'
import { quality } from '../../../shared/shorts/report'
import { preset } from '../../../shared/shorts/templates'
import type { ShortState, Reply } from '../../../shared/oneclick/ipc'
import { restore } from '../../../shared/oneclick/queue'
import type { Voice } from '../../../shared/tts/model'
import { useProjectStore, publish, useWorkspaceStore } from '../stores/editor'
import { ko, useLabel } from '../components/engine/state'
import { pickMedia, startImport, useQueue, defaultScan } from '../features/media'
import { send, project } from '../tts/jobs'
import { call, type Control } from '../oneclick/runner'
import { analyze, create, exportOne } from './pipeline'
let writing = Promise.resolve()
function save(value: ShortState) {
  const next = writing.then(async () => {
    await call({ op: 'shortSave', value })
  })
  writing = next.catch(() => {})
  return next
}
const code = (e: unknown) => (e instanceof Error ? e.message.slice(0, 130) : 'verify')
function initial(p: Project): ShortState {
  const r = request(p, { language: primary(content(p).scriptLanguage) })
  return { version: 1, request: r, options: r.options, selected: 0, candidates: [], jobs: [] }
}
export function useShorts(close: () => void) {
  const l = useLabel(),
    p = useProjectStore((x) => x.project),
    offline = useProjectStore((x) => x.offline)
  const [v, set] = useState(() => initial(p)),
    ref = useRef(v)
  const [busy, work] = useState('load'),
    [err, error] = useState(''),
    [report, show] = useState(''),
    [progress, tick] = useState(0)
  const [reviewed, review] = useState<Record<string, string>>({})
  const [styles, style] = useState<NonNullable<Reply['shortStyles']>>([]),
    [voices, speakers] = useState<Voice[]>([])
  const [stt, listen] = useState(false),
    [stats, measure] = useState<Analysis>(),
    [single, individual] = useState(false)
  const before = useRef<ShortState[]>([]),
    after = useRef<ShortState[]>([]),
    ctl = useRef<Control>({ paused: false, cancel: false, all: false }),
    abort = useRef(new AbortController())
  const o = v.options,
    c = v.candidates[v.selected],
    look = (single && c?.options) || o
  const changed = useMemo(() => v.request.sourceRevision !== revision(p), [p, v.request])
  const origin = v.request.options
  const stale =
    changed ||
    (!!v.candidates.length &&
      (origin.asset !== o.asset ||
        origin.mode !== o.mode ||
        origin.script !== o.script ||
        origin.data !== o.data ||
        origin.from !== o.from ||
        origin.to !== o.to ||
        JSON.stringify(origin.quiz) !== JSON.stringify(o.quiz)))
  const a = useMemo(
    () =>
      context(
        p,
        { ...v.request, options: o },
        v.tracking
          ? {
              focus: v.focus,
              tracking: v.tracking,
              boundaries: [],
              energy: [],
              beats: [],
              hits: 0,
              blocks: 0,
              elapsed: 0
            }
          : undefined
      ),
    [p, v.request, o, v.tracking, v.focus]
  )
  const preview = useMemo(() => {
    if (!c || c.status === 'Rejected' || stale) return
    try {
      const q = build(a, c, '', offline)
      return { q, quality: quality(q) }
    } catch (e) {
      return { error: code(e) }
    }
  }, [a, c, offline, stale])
  useEffect(() => {
    let live = true
    void writing
      .then(() => call({ op: 'shortLoad', source: p.id + '|' + active(p).id }))
      .then((x) => {
        if (!live) return
        style(x.shortStyles ?? [])
        if (x.shortState) {
          const state = {
            ...x.shortState,
            jobs: x.shortState.jobs.map((j) => ({ ...j, value: restore(j.value) }))
          }
          set(state)
          ref.current = state
        }
      })
      .catch(() => error('load'))
      .finally(() => {
        if (live) work('')
      })
    void send({ op: 'localVoices', ko: ko() })
      .then((x) => {
        if (live) speakers(x.voices?.filter((v) => v.provider !== 'azure') ?? [])
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [p.id, p.activeSequenceId])
  function commit(patch: Partial<ShortState>, remember = true, persist = true) {
    if (remember) {
      review({})
      before.current = [...before.current.slice(-29), ref.current]
      after.current = []
      error('')
      show('')
    }
    const next = { ...ref.current, ...patch }
    ref.current = next
    set(next)
    if (!settings.safeParse(next.options).success) {
      error('settings')
      return Promise.resolve()
    }
    return persist
      ? save(next).catch((e) => {
          error('save')
          throw e
        })
      : Promise.resolve()
  }
  function change(patch: Partial<ShortState>, remember = true) {
    void commit(patch, remember).catch(() => {})
  }
  function undo(redo = false) {
    const from = redo ? after : before,
      to = redo ? before : after,
      old = from.current.pop()
    if (!old || busy) return
    to.current.push(ref.current)
    change(old, false)
  }
  function edit(x: Candidate, patch: Partial<Candidate>, reset = true) {
    if (patch.locked === true) patch = { ...patch, options: x.options ?? o }
    if (x.locked && reset) return
    change({
      candidates: v.candidates.map((y) =>
        x.id === y.id ? { ...y, ...patch, ...(reset ? { status: 'Pending' as const } : {}) } : y
      ),
      jobs: reset ? v.jobs.filter((j) => j.candidateId !== x.id) : v.jobs
    })
  }
  function configure(patch: Partial<Options>, specific = false) {
    const next = { ...(specific ? look : o), ...patch }
    const update = (x: Candidate) => ({
      ...x,
      hook: patch.hook !== undefined ? hook(x.title, next) : x.hook,
      closing: patch.end !== undefined ? ending(next) : x.closing,
      status: 'Pending' as const
    })
    if (specific && single && c) {
      edit(c, { ...update(c), options: next })
      return
    }
    if (!specific) {
      if (
        patch.template !== undefined ||
        patch.duration !== undefined ||
        patch.sample !== undefined ||
        patch.source !== undefined
      ) {
        const candidates = v.candidates.map((x) =>
          x.locked
            ? x
            : {
                ...x,
                status: 'Pending' as const,
                hook: patch.hook === undefined ? x.hook : hook(x.title, next),
                closing: patch.end === undefined ? x.closing : ending(next),
                options: x.options ? { ...x.options, ...patch } : undefined
              }
        )
        change({
          options: next,
          candidates,
          jobs: v.jobs.filter((j) => v.candidates.some((x) => x.locked && x.id === j.candidateId))
        })
        return
      }
      change({ options: next })
      return
    }
    const keep = (x: Candidate) => x.locked
    change({
      options: next,
      candidates: v.candidates.map((x) =>
        keep(x) ? x : { ...update(x), options: x.options ? { ...x.options, ...patch } : undefined }
      ),
      jobs: v.jobs.filter((j) => v.candidates.some((x) => x.id === j.candidateId && keep(x)))
    })
  }
  const visual = (patch: Partial<Options>) => configure(patch, true)
  async function task(stage: string, fn: () => Promise<void>) {
    if (busy) return
    ctl.current = { paused: false, cancel: false, all: false }
    abort.current = new AbortController()
    work(stage)
    error('')
    tick(0)
    try {
      await fn()
    } catch (e) {
      error(abort.current.signal.aborted ? 'cancelled' : code(e))
    } finally {
      work('')
    }
  }
  async function search(deep: boolean, patch: Partial<Options> = {}, series = false) {
    await task('analyze', async () => {
      const options = settings.parse({ ...o, ...patch })
      if (
        v.candidates.length &&
        !confirm(
          l(
            'Replace unlocked candidates? Existing output files are kept.',
            '잠금 해제된 후보를 교체할까요? 기존 출력 파일은 유지됩니다.'
          )
        )
      )
        return
      const r = request(p, options),
        fps = r.sourceRate.num / r.sourceRate.den
      if (options.asset && offline.includes(options.asset)) throw Error('missing')
      const scan = deep ? await analyze(p, options, fps, abort.current.signal, stt, tick) : undefined
      abort.current.signal.throwIfAborted()
      if (project() !== p) throw Error('stale')
      const locked = v.candidates.filter((x) => x.locked)
      if (locked.length && (changed || options.asset !== v.request.options.asset)) throw Error('locked')
      const ctx = context(p, r, scan)
      const list = (series ? rankingSeries(ctx) : find(ctx)).map((x) => ({ ...x, selected: true }))
      const candidates = [
        ...locked.map((x) => ({ ...x, options: x.options ?? v.request.options })),
        ...list.filter(
          (x) => !locked.some((y) => y.title === x.title && y.segments[0].from === x.segments[0].from)
        )
      ].slice(0, 60)
      measure(scan)
      individual(false)
      await commit({
        request: r,
        options,
        candidates,
        focus: scan?.focus,
        tracking: scan?.tracking.slice(0, 50000),
        selected: 0,
        jobs: v.jobs.filter((j) => locked.some((x) => x.id === j.candidateId))
      })
      if (!candidates.length) error('none')
    })
  }
  async function media() {
    await task('import', async () => {
      await pickMedia(false, undefined, (ids) => {
        const m = project().mediaAssets.find((x) => ids.includes(x.id) && x.type !== 'subtitle')
        if (m) configure({ asset: m.id, rights: false })
      })
      if (useQueue.getState().files.length)
        await startImport({ ...defaultScan, types: ['video', 'image', 'audio'] })
    })
  }
  async function documentFile() {
    await task('import', async () => {
      const x = await call({ op: 'document', data: true, ko: ko() })
      if (x.file) configure({ mode: 'Table', data: x.file.body })
    })
  }
  async function saveStyle(name: string) {
    const updated = [
      { name: name.trim().slice(0, 100), options: preset(look) },
      ...styles.filter((x) => x.name !== name.trim())
    ].slice(0, 80)
    await task('save', async () => {
      await call({ op: 'shortStyles', value: updated })
      style(updated)
    })
  }
  async function validate() {
    await task('check', async () => {
      const results: Record<string, string> = {}
      for (const [i, x] of v.candidates.entries()) {
        if (!x.selected || x.status === 'Rejected') continue
        try {
          const q = build(a, x, '', offline),
            g = quality(q)
          results[x.id] = g.errors[0] || g.warnings[0] || 'ok'
        } catch (e) {
          results[x.id] = code(e)
        }
        tick((i + 1) / v.candidates.length)
        await new Promise((resolve) => setTimeout(resolve, 0))
      }
      review(results)
    })
  }
  async function batch(insert = false) {
    await task(insert ? 'insert' : 'export', async () => {
      if (stale) throw Error('stale')
      const ct = ctl.current
      const chosen = v.candidates.filter((x) => x.selected && x.status !== 'Rejected')
      if (!chosen.length) throw Error('choose')
      if (
        !confirm(
          insert
            ? l(
                'Add editable sequences to this project? The source sequence is kept.',
                '이 프로젝트에 편집 가능한 시퀀스를 추가할까요? 원본 시퀀스는 유지됩니다.'
              )
            : l(
                'Approve and export selected shorts? Check rights, facts and framing first. Completed jobs are skipped.',
                '자료 권한, 사실 관계와 화면 구도를 확인했나요? 선택한 쇼츠를 승인하고 완료한 작업은 건너뜁니다.'
              )
        )
      )
        return
      const candidates = v.candidates.map((x) =>
        chosen.includes(x) ? { ...x, status: 'Approved' as const } : x
      )
      await commit({ candidates }, false)
      const out: Project[] = [],
        failures: string[] = []
      for (const [i, x] of candidates.entries()) {
        if (!x.selected || x.status === 'Rejected' || ct.all || ct.paused) continue
        const old = v.jobs.find((j) => j.candidateId === x.id)?.value
        if (!insert && old?.state === 'Completed') continue
        ct.cancel = false
        const prepare = async () => {
          const draft = await create(a, x, i, offline, voices, ct)
          if (ct.paused || ct.cancel) throw Error('cancelled')
          return draft
        }
        if (insert) {
          out.push(await prepare())
          if (ct.all) throw Error('cancelled')
          continue
        }
        try {
          await exportOne(p, x, old, ct, prepare, async (item, persist) => {
            const jobs = [...ref.current.jobs.filter((j) => j.candidateId !== x.id), item]
            await commit({ jobs }, false, persist)
          })
        } catch (e) {
          failures.push(x.title.slice(0, 30) + ' · ' + code(e))
        }
      }
      if (insert) {
        if (project() !== p || !publish(addSequences(p, out), { type: 'edit', label: 'edit' }))
          throw Error('stale')
        useWorkspaceStore.setState({ space: 'edit' })
        close()
        return
      }
      const ids = ref.current.jobs
        .filter((j) => chosen.some((x) => x.id === j.candidateId) && j.value.state === 'Completed')
        .map((j) => j.value.id)
      if (ids.length) show((await call({ op: 'shortReport', ids })).outputs?.[0] ?? '')
      if (failures.length) error(failures.join(' / '))
    })
  }
  const stop = (all = true, pause = false) => {
    ctl.current.paused = pause
    ctl.current.all = all
    ctl.current.cancel = !pause
    abort.current.abort()
  }
  return {
    l,
    p,
    offline,
    close,
    err,
    error,
    busy,
    v,
    c,
    o,
    look,
    stale,
    single,
    individual,
    change,
    configure,
    visual,
    edit,
    undo,
    canUndo: !!before.current.length,
    canRedo: !!after.current.length,
    preview,
    a,
    styles,
    saveStyle,
    voices,
    stats,
    reviewed,
    validate,
    progress,
    stt,
    listen,
    media,
    documentFile,
    search,
    batch,
    stop,
    report,
    clone: () => {
      if (c && v.candidates.length < 60)
        change({
          selected: v.candidates.length,
          candidates: [
            ...v.candidates,
            { ...c, id: uid(), selected: false, status: 'Pending', locked: false }
          ]
        })
    },
    reveal: (id: string) => void call({ op: 'reveal', id }).catch((e) => error(code(e)))
  }
}
export type Studio = ReturnType<typeof useShorts>
