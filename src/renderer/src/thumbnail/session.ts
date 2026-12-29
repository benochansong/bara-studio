import { useState, useRef, useEffect } from 'react'
import { active, sequenceSettings } from '../../../shared/project'
import {
  type Asset,
  type Book,
  type Doc,
  type Source,
  type L,
  type Stroke,
  type Quality,
  make,
  create,
  current,
  empty,
  source,
  uid
} from '../../../shared/thumbnail/model'
import {
  scan,
  settings,
  type Request,
  type Response,
  type Video,
  type Option
} from '../../../shared/thumbnail/ipc'
import { compose, place } from '../../../shared/thumbnail/compose'
import { history, record, travel, edit, subtree, clone, locked } from '../../../shared/thumbnail/editing'
import { context } from '../../../shared/thumbnail/context'
import { useProjectStore } from '../stores/editor'
import { useLabel } from '../components/engine/state'
import { program } from '../preview/transport'
import { message } from './words'
export function launchThumbnail(ids: string[] = []) {
  window.dispatchEvent(new CustomEvent('bara-thumbnail', { detail: ids }))
}
let pending = Promise.resolve()
export function call(q: Request): Promise<Response> {
  const go = async () => {
    const out = await window.studio?.thumbnail(q)
    if (!out || out.error) throw Error(out?.error || 'failed')
    return out
  }
  if (q.op === 'stop') return go()
  const next = pending.then(go)
  pending = next.then(
    () => {},
    () => {}
  )
  return next
}
export function useStudio(ids: string[], close: () => void) {
  const l = useLabel(),
    p = useProjectStore((s) => s.project)
  const [b, set] = useState(() => create(empty(context(p)))),
    d = current(b),
    src = d.source
  const h = useRef(history()),
    [sel, select] = useState<string[]>([]),
    layer = d.layers.find((x) => x.id === sel[0])
  const [busy, work] = useState(''),
    [status, info] = useState(''),
    [notice, tell] = useState(''),
    [fonts, families] = useState<string[]>([])
  const [quality, review] = useState<Quality>(),
    [preview, show] = useState(''),
    [videos, list] = useState<Video[]>([]),
    [vid, pick] = useState(''),
    video = videos.find((v) => v.id === vid),
    [options, results] = useState<Option[]>([]),
    [sampling, sample] = useState(scan.parse({})),
    [selected, choose] = useState(''),
    asset = b.assets.find((a) => a.id === selected)
  const [count, number] = useState(3),
    [query, search] = useState(''),
    [tool, draw] = useState<Stroke['tool']>(),
    [size, brush] = useState(0.07),
    [tolerance, limit] = useState(0.12),
    [remove, erase] = useState(false),
    [mode, view] = useState('Canvas'),
    [zoom, scale] = useState(1),
    [mobile, resize] = useState(320),
    [tab, go] = useState('Source'),
    [prefs, pref] = useState(settings.parse({})),
    [layout, position] = useState(-1),
    [bind, brand] = useState(false)
  const [compare, present] = useState<{ id: string; image: string; quality: Quality }[]>([]),
    [sources, queue] = useState<Source[]>([]),
    [titles, write] = useState('')
  const clipboard = useRef<L[]>([]),
    stop = useRef(false),
    dirty = useRef(false),
    once = useRef(false)
  const error = (e: unknown) => {
    const k = e instanceof Error ? e.message : 'failed'
    if (k !== 'cancel') tell(message(l, k))
  }
  function change(next: Book, key = '') {
    if (
      next.documents.length > 120 ||
      next.assets.length > 300 ||
      next.documents.some((d) => d.layers.length > 300)
    )
      return tell(message(l, 'size'))
    record(h.current, b, key)
    dirty.current = true
    set(next)
    present([])
    info('')
    tell('')
  }
  function patch(v: Partial<Doc>, key = '') {
    try {
      change(edit(b, { ...d, ...v }), key)
    } catch (e) {
      error(e)
    }
  }
  function field(v: Partial<Source>) {
    patch({ source: { ...src, ...v } }, Object.keys(v)[0])
  }
  function modify(v: Partial<L>, key = '', id = layer?.id) {
    patch(
      {
        layers: d.layers.map((x) =>
          x.id === id && (!locked(x, d.layers) || 'locked' in v) ? { ...x, ...v, modified: true } : x
        )
      },
      key && id + key
    )
  }
  function add(x: L) {
    patch({ layers: [...d.layers, { ...x, modified: true }] })
    select([x.id])
    draw(undefined)
  }
  function raster(merge: boolean) {
    const rows = subtree(d.layers, sel)
    if (rows.some((x) => (x.parent && !rows.some((v) => v.id === x.parent)) || locked(x, d.layers)))
      return tell(message(l, 'group'))
    if (!rows.length) return
    run('Import', async () => {
      const a = (await call({ op: 'raster', doc: { ...d, layers: rows } })).assets![0]
      const copy = make('image', { ...place(a), role: 'Raster', modified: true })
      const layers = d.layers.map((x) => (merge && rows.includes(x) ? { ...x, visible: false } : x))
      change({ ...edit(b, { ...d, layers: [...layers, copy] }), assets: [...b.assets, a] })
      select([copy.id])
    })
  }
  function action(op: string) {
    const rows = subtree(d.layers, sel).filter((x) => !locked(x, d.layers))
    if (op === 'copy') {
      clipboard.current = rows
      return
    }
    if (op === 'paste' || op === 'duplicate') {
      const a = clone(op === 'paste' ? clipboard.current : rows)
      patch({ layers: [...d.layers, ...a] })
      select(a.map((x) => x.id))
      return
    }
    if (op === 'delete' && rows.length) {
      patch({ layers: d.layers.filter((l) => !rows.includes(l)) })
      select([])
    }
    if (op === 'undo' || op === 'redo') {
      dirty.current = true
      set(travel(h.current, b, op === 'undo'))
      present([])
    }
  }
  function activate(id: string) {
    set({ ...b, active: id })
    select([])
    draw(undefined)
    view('Canvas')
    scale(1)
  }
  function run(name: string, task: () => Promise<void>) {
    if (busy) return
    stop.current = false
    work(name)
    tell('')
    info('')
    void task()
      .catch(error)
      .finally(() => work(''))
  }
  async function getFrame(v: Video, t: number) {
    const r = await call({ op: 'frame', id: v.id, seconds: t })
    return r.assets![0]
  }
  function integrate(r: Response, insert = false) {
    const a = r.assets?.[0],
      v = r.videos?.[0]
    if (v) {
      list([...videos, ...r.videos!])
      pick(v.id)
      results([])
    }

    if (a) choose(a.id)
    const x = a && insert ? make('image', { ...place(a), role: 'Media', modified: false }) : undefined
    const newDoc = {
      ...d,
      layers: x ? [...d.layers, x] : d.layers,
      source: v ? { ...src, video: v.name, duration: v.duration } : src,
      sourceMediaId: a?.id || d.sourceMediaId,
      sourceFrame: a?.frame ?? d.sourceFrame
    }
    if (x) select([x.id])
    if (v || a)
      change({
        ...edit(b, newDoc),
        assets: [...b.assets, ...(r.assets || []).filter((a) => !b.assets.some((v) => v.id === a.id))]
      })
    if (r.errors?.length) tell(r.errors.join(' · '))
  }
  function load(q: Request) {
    run('Import', async () => {
      const r = await call(q)
      if (r.value) {
        set(r.value)
        h.current = history()
        dirty.current = false
        select([])
        choose(r.value.assets[0]?.id || '')
        list([])
        results([])
        pick('')
        view('Canvas')
        draw(undefined)
        present([])
        queue([])
        info(r.path || '')
        const ctx = context(p)
        if (
          r.value.documents.some(
            (x) =>
              x.source.projectId === p.id &&
              (x.source.revision !== ctx.revision ||
                x.source.script !== ctx.script ||
                x.source.title !== ctx.title)
          )
        )
          tell(message(l, 'changed'))
      } else if (r.brand) {
        patchBrand(r.brand)
      } else if (r.sources) queue(r.sources)
      else if (r.options) results(r.options)
      else if (r.path) info(r.path)
      else integrate(r, q.op === 'capture' || q.op === 'frame' || !d.layers.length)
    })
  }
  function patchBrand(value: Doc['brand']) {
    change({ ...edit(b, { ...d, brand: value }), brands: [...b.brands, value].slice(-60) })
    brand(true)
  }
  function timeline(raw = false) {
    const frame = program.get().frame
    if (!raw) {
      const c = document.querySelector<HTMLCanvasElement>('[data-testid="canvas"] canvas')
      if (!c) return tell(message(l, 'video'))
      load({ op: 'capture', data: c.toDataURL('image/png'), frame, revision: context(p).revision })
      return
    }
    const clip = active(p)
      .tracks.flatMap((v) => v.clips)
      .find((c) => c.type === 'video' && frame >= c.startFrame && frame < c.startFrame + c.durationFrames)
    if (!clip?.assetId) return tell(message(l, 'video'))
    run('Frame', async () => {
      const r = await call({ op: 'asset', id: clip.assetId!, job: false }),
        v = r.videos?.[0]
      if (!v) throw Error('video')
      const rate = sequenceSettings(p).frameRate
      const a = await getFrame(v, ((frame - clip.startFrame + clip.sourceInFrame) * rate.den) / rate.num)
      integrate({ ...r, assets: [a] }, true)
    })
  }
  function variations(n = count, replace = false, copy?: string) {
    try {
      const images = asset
        ? [asset, ...b.assets.filter((a) => a !== asset && a.source === asset.source)]
        : b.assets.slice(0, 1)
      if (d.brand.logo) {
        const logo = b.assets.find((a) => a.id === d.brand.logo)
        if (logo && !images.includes(logo)) images.push(logo)
      }
      const vs = Array.from({ length: n }, (_, i) =>
        compose(d, images, i, d.templateId || undefined, bind, layout < 0 ? undefined : layout, copy)
      )
      const rest = replace ? b.documents.filter((x) => x.id !== d.id) : b.documents
      change({ ...b, documents: [...rest, ...vs], active: vs[0].id, selected: vs.map((x) => x.id) })
      select([vs[0].layers.find((l) => l.role === 'Headline')?.id || ''])
      draw(undefined)
      view('Canvas')
    } catch (e) {
      error(e)
    }
  }
  async function generate(jobs: string[] = [], inputs: Source[] = [], clips: Video[] = [], auto = false) {
    const docs: Doc[] = [],
      assets: Asset[] = [],
      errors: string[] = []
    const rows = [
      ...jobs.map((job) => ({ job })),
      ...inputs.map((s) => ({ s })),
      ...clips.map((v) => ({ v }))
    ] as { job?: string; s?: Source; v?: Video }[]
    for (const [i, row] of rows.entries()) {
      if (stop.current) break
      if (docs.length + count > 120) {
        errors.push(message(l, 'size'))
        break
      }
      info(i + 1 + ' / ' + rows.length)
      try {
        let { v, s } = row
        if (row.job) {
          const r = await call({ op: 'asset', id: row.job, job: true })
          v = r.videos?.[0]
          s = r.sources?.[0]
          if (!v) throw Error('receipt')
        }
        const origin = source.parse(
          s ?? {
            ...src,
            title: v!.name.replace(/\.[^.]+$/, ''),
            short: v!.height > v!.width,
            video: v!.name,
            rights: false
          }
        )
        let a = asset
        if (v) {
          const best = (
            await call({
              op: 'scan',
              id: v.id,
              scan: { ...sampling, count: Math.min(3, sampling.count), start: 0, end: undefined, marks: [] }
            })
          ).options?.[0]
          if (!best) throw Error('frame')
          a = await getFrame(v, best.seconds)
          a.score = best.score
          if (!b.assets.some((x) => x.id === a!.id) && !assets.some((x) => x.id === a!.id)) assets.push(a)
          origin.video = v.name
          origin.duration = v.duration
        }
        const base = empty(origin, d.brand)
        for (let j = 0; j < count; j++) {
          const result = compose(
            base,
            a ? [a] : [],
            j,
            d.templateId || undefined,
            bind,
            layout < 0 ? undefined : layout
          )
          docs.push(result)
        }
      } catch (e) {
        errors.push(i + 1 + ' ' + message(l, e instanceof Error ? e.message : 'failed'))
      }
    }
    if (docs.length) {
      const next = {
        ...b,
        documents: [...b.documents.filter((v) => v.layers.length || v.protected), ...docs],
        active: docs[0].id,
        assets: [...b.assets, ...assets],
        selected: docs.map((x) => x.id)
      }
      if (next.documents.length > 120) throw Error('size')
      change(next)
      choose(assets[0]?.id || '')
      select([])
      view('Canvas')
      if (auto) {
        const r = await call({
          op: 'export',
          value: next,
          settings: { ...prefs, auto: true },
          ids: next.selected
        })
        info(r.path || '')
        errors.push(...(r.errors || []))
      }
    }
    if (errors.length) tell(errors.join(' · '))
  }
  function save(draft = false, after?: () => void) {
    run('Save', async () => {
      const r = await call({ op: 'save', value: b, draft })
      info(r.path || '')
      dirty.current = false
      after?.()
    })
  }
  function exportFiles(ids: string[], only?: string) {
    run('Export', async () => {
      const r = await call({ op: 'export', value: b, settings: prefs, ids, only })
      info((r.files?.length || 0) + ' · ' + r.path)
      if (r.errors?.length) tell(r.errors.join(' · '))
    })
  }
  function compareAll(all = false) {
    run('Review', async () => {
      const rows = []
      for (const v of b.documents.filter((x) => all || b.selected.includes(x.id))) {
        if (stop.current) break
        const r = await call({ op: 'render', doc: v, width: v.height > v.width ? 170 : 340 })
        rows.push({ id: v.id, image: r.data!, quality: r.quality! })
      }
      present(rows)
      view('Compare')
    })
  }
  function exit() {
    if (busy) return
    if (dirty.current) {
      if (
        !confirm(
          l(
            'Close and keep a recovery copy? Unapproved originals are excluded.',
            '복구본을 남기고 닫을까요? 권한 미확인 원본은 제외됩니다.'
          )
        )
      )
        return
      save(true, close)
    } else close()
  }
  useEffect(() => {
    if (once.current) return
    once.current = true
    void call({ op: 'fonts' })
      .then((r) => families(r.fonts || []))
      .catch(error)
    if (ids.length) run('Batch', () => generate(ids))
  }, [])
  useEffect(() => {
    if (!dirty.current || busy) return
    const timer = setTimeout(() => void call({ op: 'save', value: b, draft: true }).catch(error), 1800)
    return () => clearTimeout(timer)
  }, [b, busy])
  useEffect(() => {
    if (busy) return
    let alive = true
    const timer = setTimeout(() => {
      const original =
        mode === 'Original'
          ? { ...d, layers: d.layers.map((l) => ({ ...l, alpha: { ...l.alpha, steps: [], invert: false } })) }
          : d
      void call({
        op: 'render',
        doc: original,
        width: Math.max(
          64,
          Math.min(d.width, Math.round(Math.min(d.width / d.height, 1) * 1080 * Math.max(1, zoom)), 1920)
        ),
        only: mode === 'Mask' ? layer?.id : undefined,
        mask: mode === 'Mask'
      })
        .then((r) => {
          if (alive) {
            show(r.data!)
            review(r.quality)
          }
        })
        .catch((e) => {
          if (alive) error(e)
        })
    }, 85)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [d, mode, busy, zoom, layer?.id])
  return {
    l,
    p,
    b,
    d,
    layer,
    sel,
    select,
    change,
    patch,
    modify,
    add,
    field,
    action,
    raster,
    go,
    tab,
    preview,
    quality,
    notice,
    status,
    busy,
    run,
    load,
    videos,
    vid,
    pick,
    video,
    options,
    results,
    sampling,
    sample,
    asset,
    choose,
    layout,
    position,
    bind,
    brand,
    count,
    number,
    query,
    search,
    mode,
    view,
    zoom,
    scale,
    mobile,
    resize,
    prefs,
    pref,
    save,
    exit,
    compare,
    compareAll,
    exportFiles,
    toCanvas: (launch: boolean) =>
      run('Export', async () => {
        const { data } = await call({ op: 'render', doc: d, width: d.width })
        if (!data) throw Error('failed')
        const bytes = Uint8Array.from(atob(data.split(',')[1]), (v) => v.charCodeAt(0))
        const result = await window.studio!.exchange({
          op: 'frame',
          bytes,
          projectId: p.id,
          sequenceId: p.activeSequenceId,
          frame: 0,
          revision: useProjectStore.getState().revision,
          timecode: '00:00:00:00',
          monitor: 'thumbnail',
          launch
        })
        if (result.sheet) info(result.sheet.source)
        if (result.error)
          tell(
            l(
              'Check BARA Applications and the export folder.',
              'BARA 프로그램 연동과 내보내기 폴더를 확인하세요.'
            )
          )
      }),
    generate,
    variations,
    sources,
    queue,
    titles,
    write,
    activate,
    fonts,
    timeline,
    tool,
    draw,
    size,
    brush,
    tolerance,
    limit,
    remove,
    erase,
    error,
    stop: () => {
      stop.current = true
      void call({ op: 'stop' })
    },
    duplicate: () => {
      const copy = { ...d, id: uid(), variant: d.variant + '+' }
      change({ ...b, documents: [...b.documents, copy], active: copy.id })
    }
  }
}
export type Studio = ReturnType<typeof useStudio>
