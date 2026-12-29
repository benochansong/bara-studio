import { content, primary } from '../../../shared/i18n/model'
import { useEffect, useRef, useState } from 'react'
import { buildRequest, request, type Request } from '../../../shared/oneclick/model'
import { type Library, type ProductionJob, type Reply } from '../../../shared/oneclick/ipc'
import { createJob, identity, pending, restore } from '../../../shared/oneclick/queue'
import { settingsOnly } from '../../../shared/oneclick/templates'
import { type Project, active } from '../../../shared/project'
import { outputKey } from '../../../shared/production/pipeline'
import { ready, outline } from '../../../shared/oneclick/plan'
import { useProjectStore, publish, useWorkspaceStore } from '../stores/editor'
import { project, send } from '../tts/jobs'
import type { Voice } from '../../../shared/tts/model'
import { call, run, saveLibrary, type Control } from './runner'
import { ko, useLabel } from '../components/engine/state'
import { pickMedia, startImport, useQueue, defaultScan } from '../features/media'
export type Tab = 'Create' | 'Review' | 'Queue' | 'Templates' | 'Profiles'
export function useCreator(initial: Tab, close: () => void) {
  const [covers, autoCovers] = useState(false)
  const l = useLabel(),
    p = useProjectStore((s) => s.project),
    offline = useProjectStore((s) => s.offline)
  const restored = p.ai?.production?.creator
  const [r, set] = useState<Request>(() =>
    restored
      ? { ...restored.request, sourceId: p.id, approved: false, rights: false }
      : {
          ...buildRequest({ topic: 'BARA', language: primary(content(p).scriptLanguage) }),
          topic: '',
          sourceId: p.id
        }
  )
  const [tab, go] = useState<Tab>(initial),
    [err, error] = useState(''),
    [caps, scan] = useState<Reply['caps']>(),
    [voices, speakers] = useState<Voice[]>([]),
    [providers, models] = useState<string[]>([])
  const [lib, library] = useState<Library>({ v: 1, jobs: [], profiles: [] }),
    ref = useRef(lib)
  const [draft, show] = useState<Project | undefined>(restored ? p : undefined),
    [selected, select] = useState(''),
    [busy, setBusy] = useState(false),
    [paused, hold] = useState(false),
    [index, jump] = useState(0)
  const [previous, before] = useState<Request[]>([]),
    control = useRef<Control>({ paused: false, cancel: false, all: false }),
    running = useRef(false)
  const current = lib.jobs.find((j) => j.id === selected)
  function fail(e: unknown) {
    error(e instanceof Error ? e.message : 'invalid')
  }
  function store(next: Library, persist = true) {
    ref.current = next
    library(next)
    return persist ? saveLibrary(next) : Promise.resolve()
  }
  function update(j: ProductionJob, change: Partial<ProductionJob>, save = true) {
    return store(
      { ...ref.current, jobs: ref.current.jobs.map((x) => (x.id === j.id ? { ...x, ...change } : x)) },
      save
    )
  }
  function settings(value: Partial<Request>, remember = false) {
    if (remember) before((old) => [...old.slice(-9), r])
    set((old) => ({ ...old, ...value }))
    error('')
    select('')
    show(undefined)
  }
  async function load() {
    const data = await call({ op: 'load' })
    if (!data.library) return
    const saved = data.library
    scan(data.caps)
    await store({ ...saved, jobs: saved.jobs.map(restore) }, false)
    const last = saved.last
    if (!restored && last)
      set((cur) => (cur.topic || cur.script ? cur : { ...last, sourceId: p.id, topic: '' }))
    const local = await send({ op: 'localVoices', ko: ko() }).catch(() => undefined)
    speakers(local?.voices?.filter((v) => v.provider !== 'azure') ?? [])
    const info = await window.studio?.ai({ op: 'inspect' })
    models(
      info?.info?.providers.filter((v) => v.kind === 'local').map((v) => v.name + ' · ' + v.status) ?? []
    )
  }
  useEffect(() => {
    void load().catch(fail)
  }, [])
  async function attach(data = false) {
    const f = (await call({ op: 'document', ko: ko(), data })).file
    if (!f) return
    let value = f.body
    const source: string[] = []
    if (f.type === 'pdf' || f.type === 'docx' || f.type === 'pptx') {
      const { extract } = await import('../script/readDocument')
      if (f.type === 'pptx') {
        const pages = JSON.parse(value) as string[][]
        value = (
          await Promise.all(
            pages.map(async ([slide, note], i) => {
              const body = await extract('docx', slide),
                notes = note ? await extract('docx', note) : ''
              source[i] = 'S' + (i + 1)
              return [body, notes].filter(Boolean).join('\n')
            })
          )
        ).join('\n')
      } else
        value = await extract(f.type, value, (i, text) =>
          source.push('p' + i + (text.trim() ? '' : ' (OCR)'))
        )
    }
    if (!value.trim() || value.includes('\0')) throw Error('document')
    if (value.length > (data ? 1000000 : 160000)) throw Error('limit')
    const common = {
      topic: r.topic || f.name.replace(/\.[^.]+$/, ''),
      source: [f.name, ...source].join(' ').slice(0, 4000)
    }
    settings(
      data
        ? { ...common, data: value, inputType: r.inputType === 'Ranking' ? 'Ranking' : 'Data' }
        : {
            ...common,
            original: value,
            script: value,
            overrides: [],
            inputType: f.type === 'pptx' ? 'Presentation' : 'Document'
          },
      true
    )
  }
  async function media(type: string) {
    await pickMedia(false, undefined, (ids) => {
      const all = project().mediaAssets.filter((m) => ids.includes(m.id))
      const images = all.filter((a) => a.type === 'image' || a.type === 'video').map((m) => m.id)
      const a = all.find((a) => a.type === 'audio')
      if (type === 'audio' && a) settings({ recording: a.id, narration: 'Recorded', rights: false })
      else if (images.length) settings({ assets: [...new Set([...r.assets, ...images])], rights: false })
      else error('media')
    })
    if (useQueue.getState().files.length)
      await startImport({
        ...defaultScan,
        types: type === 'audio' ? ['audio'] : type === 'image' ? ['image'] : ['video']
      })
  }
  async function add(approve: boolean, duplicate = false, source = r, previewOnly = false) {
    const input = request.parse({ ...source, sourceId: project().id, approved: approve })
    const all = ref.current.jobs
    if (all.length >= 40) throw Error('limit')
    if (
      !duplicate &&
      all.some(
        (j) =>
          !['Cancelled', 'Completed', 'Failed'].includes(j.state) && identity(j.request) === identity(input)
      )
    )
      throw Error('duplicate')
    const job = { ...createJob(input, outputKey(project())), previewOnly }
    await store({ ...ref.current, last: settingsOnly(input), jobs: [...all, job] })
    select(job.id)
    set(job.request)
    return job
  }
  async function execute(
    mode: 'start' | 'preview' | 'approve' | 'queue' | 'all' | 'retry' | 'plan',
    item?: ProductionJob
  ) {
    if (running.current) return
    running.current = true
    setBusy(true)
    error('')
    hold(false)
    const ctl = (control.current = { paused: false, cancel: false, all: false } as Control)
    try {
      if (
        mode === 'plan' ||
        (mode === 'start' &&
          (r.productionMode === 'Planning' || (r.inputType === 'Topic' && !r.script.trim())))
      ) {
        if (!r.topic.trim()) throw Error('topic')
        if (!r.script && !['Ranking', 'Existing', 'Image', 'Data'].includes(r.inputType))
          settings({ script: outline(r) }, true)
        jump(0)
        go('Review')
        return
      }
      const all = mode === 'all',
        approved =
          r.productionMode === 'Full' ||
          r.productionMode === 'Batch' ||
          mode === 'approve' ||
          mode === 'preview'
      if (!item && !all) {
        if (!r.topic.trim()) throw Error('topic')
        const failures = ready(r, p, offline)
        if (failures.length && mode !== 'queue') throw Error(failures[0])
      }
      if (
        (mode === 'approve' || (!item && !all && approved)) &&
        !confirm(
          l(
            'Approve these sources, settings and local rendering? A new folder will be created.',
            '이 자료와 설정으로 로컬 출력을 승인할까요? 새 폴더가 만들어집니다.'
          )
        )
      )
        return
      const j = item ?? (all ? undefined : await add(approved, false, r, mode === 'preview'))
      if (mode === 'queue') {
        go('Queue')
        return
      }
      const list = all ? pending(ref.current.jobs) : j ? [j] : []
      const done: string[] = []
      for (const prev of list) {
        if (ctl.all) break
        ctl.cancel = false
        ctl.paused = false
        hold(false)
        const job =
          mode === 'approve'
            ? { ...prev, previewOnly: false, request: { ...prev.request, approved: true } }
            : prev
        if (mode === 'approve') await update(job, { request: job.request, previewOnly: false })
        select(job.id)
        set(job.request)
        if (mode !== 'approve') show(undefined)
        jump(0)
        go(all ? 'Queue' : 'Review')
        try {
          await run(
            job,
            ctl,
            (patch, save) => {
              if (patch.state === 'Completed') done.push(job.id)
              return update(job, patch, save)
            },
            show,
            mode === 'approve' ? draft : undefined,
            job.previewOnly === true
          )
        } catch (e) {
          const msg = e instanceof Error && e.message.length < 120 ? e.message : 'invalid'
          await update(job, { state: ctl.cancel || msg === 'cancelled' ? 'Cancelled' : 'Failed', error: msg })
          if (!all) error(msg)
        }
      }
      if (covers && done.length) {
        close()
        window.dispatchEvent(new CustomEvent('bara-thumbnail', { detail: done }))
      }
    } catch (e) {
      fail(e)
    } finally {
      running.current = false
      setBusy(false)
      hold(false)
    }
  }
  async function view(j: ProductionJob) {
    error('')
    select(j.id)
    set(j.request)
    jump(0)
    show(undefined)
    go('Review')
    if (['Review', 'Completed', 'Paused'].includes(j.state)) {
      const value = await call({ op: 'recover', id: j.id })
      show(value.project)
      if (value.outputs) await update(j, { state: 'Completed', outputs: value.outputs, progress: 1 })
    }
  }
  function pause(all = false) {
    const ctl = control.current
    ctl.paused = !ctl.paused
    ctl.all = all && ctl.paused
    hold(ctl.paused)
  }
  function cancel() {
    control.current.cancel = true
    control.current.paused = false
    hold(false)
  }
  function editor() {
    if (
      !draft ||
      !current ||
      outputKey(p) !== current.revision ||
      draft.id === p.id ||
      !confirm(
        l(
          'Add this draft as an editable sequence? Undo restores the previous edit.',
          '초안을 편집 가능한 시퀀스로 추가할까요? 실행 취소로 되돌릴 수 있습니다.'
        )
      )
    )
      return
    const s = active(draft)
    if (p.sequences.some((v) => v.id === s.id) || r.inputType === 'Existing') return error('stale')
    const mediaAssets = [
      ...p.mediaAssets,
      ...draft.mediaAssets.filter((m) => !p.mediaAssets.some((v) => v.id === m.id))
    ]
    const seq = { ...s, settings: s.settings ?? draft.settings }
    if (seq.ranking) seq.ranking = { ...seq.ranking, projectId: p.id }
    if (
      !publish(
        { ...p, mediaAssets, sequences: [...p.sequences, seq], activeSequenceId: s.id },
        { type: 'edit', label: 'edit' }
      )
    )
      return error('stale')
    useWorkspaceStore.setState({ space: 'edit' })
    close()
  }
  return {
    l,
    p,
    offline,
    close,
    covers,
    autoCovers,
    r,
    settings,
    tab,
    go,
    err,
    error,
    fail,
    caps,
    voices,
    providers,
    lib,
    store,
    update,
    draft,
    current,
    busy,
    paused,
    index,
    jump,
    previous,
    undo: () => {
      if (previous.length) {
        settings(previous.at(-1)!)
        before(previous.slice(0, -1))
      }
    },
    attach,
    media,
    add,
    execute,
    view,
    pause,
    cancel,
    editor
  }
}
export type Studio = ReturnType<typeof useCreator>
