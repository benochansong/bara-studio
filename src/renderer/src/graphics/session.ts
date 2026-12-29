import { fitPanel, overflow } from '../../../shared/graphics/typography'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useProjectStore, useSelectionStore, publish } from '../stores/editor'
import { useLabel } from '../components/engine/state'
import { analyze, batch, defaults, seed, suggest, bind } from '../../../shared/graphics/director'
import { arrange, check, reflow } from '../../../shared/graphics/layout'
import { brands, compose, library, applyBrand } from '../../../shared/graphics/catalog'
import { compileGraphics } from '../../../shared/director/compiler'
import {
  documentSchema,
  uid,
  element,
  type GraphicDocument as Doc,
  type MotionGraphicPlan as Plan,
  type Layer
} from '../../../shared/graphics/model'
import type { Request } from '../../../shared/graphics/files'
import { active } from '../../../shared/project'
import { commit } from '../titles/state'
export function useComposer(initial?: string) {
  const l = useLabel(),
    ko = l('', 'K') === 'K',
    { project, offline } = useProjectStore()
  const a = useMemo(() => analyze(project, offline), [project, offline])
  const [id, pick] = useState(() => initial ?? useSelectionStore.getState().clipId)
  const prev = a.x.s.tracks.flatMap((t) => t.clips).find((c) => c.id === id)
  const saved = prev?.type === 'text' ? prev.text.motionGraphic : undefined
  const [row, choose] = useState(() => saved?.clipId ?? id)
  const r = a.rows.find((r) => r.c.id === row) ?? a.rows[0]
  const [rules, config] = useState({ ...defaults, ko })
  const [mode, modeAs] = useState('Semi Automatic')
  function fresh(key: string, brand = rules.style) {
    const t = library.find((v) => v.id === key) ?? library[0]
    const start = r?.c.startFrame ?? 0,
      len = Math.min(r?.c.durationFrames ?? Infinity, Math.round(t.seconds * a.fps))
    return compose(
      seed(a, r, start, start + len),
      key,
      brand,
      l(t.name, t.ko),
      l('Edit this description', '설명을 입력하세요'),
      ko
    )
  }
  const [d, set] = useState<Doc>(() =>
    saved && prev
      ? reflow(
          {
            ...saved,
            sequenceId: a.x.s.id,
            startFrame: prev.startFrame,
            endFrame: prev.startFrame + prev.durationFrames,
            sourceRevision: a.revision
          },
          a.format
        )
      : fresh('g1')
  )
  const [selected, select] = useState<string[]>(() => [
    d.layers.find((l) => l.role === 'title')?.id ?? d.layers.at(-1)!.id
  ])
  const [n, seek] = useState(Math.min(35, d.endFrame - d.startFrame - 1)),
    [playing, play] = useState(false)
  const [message, tell] = useState(''),
    [dirty, mark] = useState(false),
    [copy, buffer] = useState<Layer[]>([])
  const [plans, list] = useState<Plan[]>([]),
    [review, reviewAs] = useState(false),
    [busy, setBusy] = useState(false),
    [count, countTo] = useState(0),
    [link, linkTo] = useState('')
  const past = useRef<Doc[]>([]),
    future = useRef<Doc[]>([]),
    drag = useRef<Doc | undefined>(undefined)
  const checkpoint = useRef(new Map<string, Plan | null>()),
    job = useRef<AbortController | null>(null)
  const v = d.layers.find((l) => l.id === selected[0]) ?? d.layers.at(-1)!
  const [measure] = useState(() => document.createElement('canvas').getContext('2d')!)
  const warnings = useMemo(
    () => [...check(a, r, d, saved ? prev?.id : undefined), ...(overflow(measure, d) ? ['wrap'] : [])],
    [a, r, d, saved, prev, measure]
  )
  const locked = !!(
    plans.some((q) => q.document.id === link && q.document.locked) ||
    saved?.locked ||
    (saved && a.x.s.tracks.find((t) => t.id === prev?.trackId)?.locked)
  )
  const length = d.endFrame - d.startFrame
  const stale = d.sourceRevision !== a.revision
  useEffect(() => () => job.current?.abort(), [])
  useEffect(() => {
    checkpoint.current.clear()
    countTo(0)
  }, [rules, a.revision])
  useEffect(() => {
    if (!playing) return
    const timer = setInterval(() => seek((t) => (t + 1) % length), 1000 / d.fps)
    return () => clearInterval(timer)
  }, [playing, d.fps, length])
  function reset(doc: Doc, changed = true) {
    set(doc)
    select([doc.layers.find((l) => l.role === 'title')?.id ?? doc.layers.at(-1)!.id])
    mark(changed)
    past.current = []
    future.current = []
    seek(Math.min(35, doc.endFrame - doc.startFrame - 1))
    play(false)
  }
  function change(next: Doc) {
    if (locked || busy) return
    if (!documentSchema.safeParse(next).success) {
      tell(l('Check values or group links', '값 또는 그룹 연결을 확인하세요'))
      return
    }
    if (!drag.current) {
      past.current = [...past.current.slice(-69), d]
      future.current = []
    }
    set(next)
    mark(true)
    tell('')
    seek((t) => Math.min(t, next.endFrame - next.startFrame - 1))
  }
  function undo(redo = false) {
    const src = redo ? future : past,
      dst = redo ? past : future,
      next = src.current.pop()
    if (!next) return
    dst.current.push(d)
    set(next)
    mark(true)
    seek(Math.min(n, next.endFrame - next.startFrame - 1))
  }
  function begin() {
    drag.current ??= d
  }
  function end() {
    if (drag.current && drag.current !== d) {
      past.current.push(drag.current)
      future.current = []
    }
    drag.current = undefined
  }
  function patch(delta: Partial<Layer>, ids = selected) {
    const next = {
      ...d,
      layers: d.layers.map((item) =>
        ids.includes(item.id) && (!item.locked || delta.locked === false)
          ? {
              ...item,
              ...delta,
              overrides:
                delta.locked !== undefined
                  ? item.overrides
                  : [...new Set([...item.overrides, ...Object.keys(delta)])]
            }
          : item
      )
    }
    change(delta.text !== undefined || delta.fontSize || delta.font ? fitPanel(measure, next) : next)
  }
  function add(items: Layer[]) {
    if (!items.length) return
    change({ ...d, layers: [...d.layers, ...items] })
    select(items.map((l) => l.id))
  }
  function edit(action: string) {
    const items = d.layers.filter((l) => selected.includes(l.id) && !l.locked)
    if (action === 'copy') {
      buffer(structuredClone(items))
      return
    }
    if (action === 'duplicate' || action === 'paste') {
      const ls = action === 'paste' ? copy : items
      const map = new Map(ls.map((l) => [l.id, uid()]))
      add(
        ls.map((x) => ({
          ...x,
          id: map.get(x.id)!,
          x: x.x + 0.025,
          y: x.y + 0.025,
          parent: x.parent ? map.get(x.parent) : undefined
        }))
      )
      return
    }
    if (!items.length) return
    const ids = items.map((l) => l.id)
    if (action === 'remove' || action === 'ungroup') {
      const removed = items.filter((v) => action === 'remove' || v.type === 'group').map((v) => v.id)
      if (d.layers.some((l) => l.parent && removed.includes(l.parent) && l.locked)) return
      const layers = d.layers
        .filter((l) => !removed.includes(l.id))
        .map((l) =>
          (l.parent && removed.includes(l.parent)) || (action === 'ungroup' && ids.includes(l.id))
            ? { ...l, parent: undefined }
            : l
        )
      if (layers.length) {
        change({ ...d, layers })
        select([layers.at(-1)!.id])
      }
      return
    }
    if (action === 'group') {
      const group = element(d.brand, 'group', { w: 1, h: 1, effect: 'None' })
      change({
        ...d,
        layers: [...d.layers.map((l) => (ids.includes(l.id) ? { ...l, parent: group.id } : l)), group]
      })
      select([group.id])
      return
    }
    if (['up', 'down'].includes(action)) {
      const layers = [...d.layers],
        i = layers.indexOf(v),
        j = i + (action === 'up' ? 1 : -1)
      if (layers[j] && !layers[j].locked) {
        layers[i] = layers[j]
        layers[j] = v
        change({ ...d, layers })
      }
      return
    }
    const axis = action.endsWith('Y') ? 'y' : 'x',
      sorted = items.slice().sort((a, b) => a[axis] - b[axis])
    const low = sorted[0][axis],
      high = sorted.at(-1)![axis]
    change({
      ...d,
      layers: d.layers.map((l) =>
        ids.includes(l.id)
          ? {
              ...l,
              [axis]: action.startsWith('align')
                ? items.length === 1
                  ? 0.5
                  : v[axis]
                : low + ((high - low) * sorted.indexOf(l)) / Math.max(1, items.length - 1)
            }
          : l
      )
    })
  }
  function replace(key: string) {
    if (d.layers.some((l) => l.locked) || locked) return
    const text = (role: string) => d.layers.find((l) => l.role === role)?.text
    const t = library.find((l) => l.id === key)!
    const made = compose(
      d,
      key,
      d.brand,
      dirty || saved ? (text('title') ?? l(t.name, t.ko)) : l(t.name, t.ko),
      text('detail') ?? l('Description', '설명'),
      ko
    )
    made.originalDuration = d.originalDuration
    made.offset = d.offset
    made.timeLocked = d.timeLocked
    change(made)
    select([made.layers.find((l) => l.role === 'title')?.id ?? made.layers.at(-1)!.id])
  }
  const auto = (q: Plan) =>
    !q.document.locked &&
    q.confidence >= 0.75 &&
    !q.warnings.length &&
    q.source !== 'Review' &&
    q.status !== 'Rejected'
  function apply(input?: Plan[]) {
    try {
      const pending = input ?? [
        {
          document: d,
          confidence: 1,
          reason: 'manual',
          source: 'Manual',
          warnings,
          status: 'Approved',
          replace: saved ? prev?.id : undefined
        }
      ]
      if (stale || !pending.length) throw Error()
      if (
        !input &&
        warnings.length &&
        !window.confirm(l('Apply with warnings?', '경고를 확인하고 적용할까요?'))
      )
        return
      const out = compileGraphics(project, pending, offline)
      const ids = active(out).tracks.flatMap((t) =>
        t.clips
          .filter((c) => c.type === 'text' && pending.some((q) => q.document.id === c.text.motionGraphic?.id))
          .map((c) => c.id)
      )
      if (!commit(out, undefined, true, ids)) throw Error()
      const updated = analyze(out, offline)
      if (input) {
        list(plans.filter((q) => !pending.some((x) => x.document.id === q.document.id)))
        pick(null)
        choose(updated.rows[0]?.c.id)
        reset(compose(seed(updated, updated.rows[0]), 'g1', rules.style, l('Title', '제목'), '', ko), false)
      } else {
        pick(ids[0])
        reset({ ...d, sourceRevision: updated.revision }, false)
      }
      linkTo('')
      tell(l('Applied', '적용 완료') + ' · ' + pending.length)
    } catch {
      tell(
        l(
          'Check the revision, locks, track space, media and tracking links.',
          '변경 이력, 잠금, 트랙 여유 공간, 미디어와 추적 연결을 확인하세요.'
        )
      )
    }
  }
  async function run(resume = false) {
    if (busy || stale) return
    const ctl = new AbortController()
    job.current = ctl
    setBusy(true)
    tell('')
    try {
      let next: Plan[] = []
      if (mode === 'Suggestion' || mode === 'Assisted') {
        const q = r && suggest(a, r, rules)
        if (q) next.push(q)
      } else {
        if (!resume) checkpoint.current.clear()
        const data = await batch(a, rules, ctl.signal, countTo, checkpoint.current)
        next = Array.from(data.values()).filter((q): q is Plan => !!q)
      }
      next = next.map((q) =>
        overflow(measure, q.document) ? { ...q, warnings: [...q.warnings, 'wrap'] } : q
      )
      list(next)
      reviewAs(true)
      if (ctl.signal.aborted) tell(l('Paused', '일시 중지'))
      else if (!next.length)
        tell(
          l(
            'No eligible script or caption. Add text or use a manual template.',
            '사용 가능한 대본 또는 자막이 없습니다. 텍스트를 추가하거나 수동 템플릿을 사용하세요.'
          )
        )
      else if (
        mode === 'Full Automatic' &&
        next.some(auto) &&
        window.confirm(l('Apply checked suggestions?', '검사를 통과한 추천을 적용할까요?'))
      ) {
        const ok = next.filter(auto).map((q) => ({ ...q, status: 'Approved' as const }))
        apply(ok)
        list(next.filter((q) => !auto(q)))
      }
    } catch {
      tell(l('Analysis failed. Retry.', '분석 실패. 다시 시도하세요.'))
    } finally {
      job.current = null
      setBusy(false)
    }
  }
  function focus(q: Plan) {
    if (
      dirty &&
      !window.confirm(l('Discard current unsaved edits?', '현재 저장하지 않은 편집을 취소할까요?'))
    )
      return
    choose(q.document.clipId)
    pick(null)
    reset(q.document, false)
    linkTo(q.document.id)
    reviewAs(false)
  }
  function update(q: Plan, delta: Partial<Plan>) {
    list(plans.map((p) => (p === q ? { ...q, ...delta } : p)))
  }
  async function file(q: Request) {
    try {
      const result = await window.studio!.graphicFile(q)
      if (typeof result === 'string') {
        tell(
          {
            saved: l('Saved', '저장 완료'),
            failed: l('File error', '파일 오류'),
            exists: l('Choose a new filename', '새 파일명을 선택하세요'),
            unsupported: l(
              'Use screen layers without a lens, check duration and codec.',
              '확대경 없는 화면 레이어, 길이, 코덱을 확인하세요.'
            ),
            cancelled: ''
          }[result]
        )
        return
      }
      if ('brand' in result) change(applyBrand(d, result.brand))
      if ('doc' in result && !d.layers.some((l) => l.locked)) {
        const doc = result.doc
        const imported = reflow(doc, a.format)
        change({ ...imported, ...seed(a, r, d.startFrame, d.endFrame), id: uid(), offset: 0, locked: false })
        select([doc.layers.find((l) => l.role === 'title')?.id ?? doc.layers.at(-1)!.id])
      }
      if ('paths' in result)
        add(
          result.paths.map(({ color, ...p }) =>
            element(d.brand, 'shape', {
              name: 'SVG',
              shape: 'Custom Path',
              ...p,
              stroke: color,
              fill: color,
              strokeWidth: p.outline ? 4 : 0,
              w: 0.16,
              h: (0.16 * d.width) / d.height
            })
          )
        )
    } catch {
      tell(l('File error', '파일 오류'))
    }
  }
  function unlock() {
    if (
      !saved ||
      !prev ||
      a.x.s.tracks.find((t) => t.id === prev.trackId)?.locked ||
      !window.confirm(l('Unlock this graphic?', '그래픽 잠금을 해제할까요?'))
    )
      return
    const p = structuredClone(project),
      c = active(p)
        .tracks.flatMap((t) => t.clips)
        .find((c) => c.id === prev.id)
    if (c?.type === 'text' && c.text.motionGraphic) {
      c.text.motionGraphic.locked = false
      if (publish(p, { type: 'transform', label: 'titleEdit' }))
        reset({ ...d, locked: false, sourceRevision: analyze(p, offline).revision }, false)
    }
  }
  return {
    a,
    r,
    id,
    prev,
    saved,
    d,
    v,
    selected,
    select,
    ko,
    l,
    locked,
    unlock,
    dirty,
    change,
    patch,
    edit,
    add,
    begin,
    end,
    undo,
    n,
    seek,
    playing,
    play,
    length,
    warnings,
    message,
    tell,
    apply,
    replace,
    rules,
    config,
    mode,
    modeAs,
    busy,
    run,
    pause: () => job.current?.abort(),
    count,
    plans,
    list,
    review,
    reviewAs,
    update,
    focus,
    link,
    auto,
    file,
    stale,
    cancel: () => {
      checkpoint.current.clear()
      countTo(0)
      list([])
    },
    switchRow: (key: string) => {
      const next = a.rows.find((r) => r.c.id === key)
      choose(key)
      pick(null)
      linkTo('')
      reset(compose(seed(a, next), 'g1', d.brand, l('Title', '제목'), ' ', ko), false)
    },
    recheck: () => {
      const current = { ...d, sourceRevision: a.revision }
      change(current)
    },
    padding: (value: number) => change(fitPanel(measure, { ...d, padding: value })),
    position: () => change(arrange(a, r, d, prev?.id).doc),
    attach: (space: Layer['space'], subject?: string) => change(bind(d, r, space, subject)),
    brand: (i: number) => {
      config({ ...rules, style: brands[i] })
      change(applyBrand(d, brands[i]))
    }
  }
}
export type Session = ReturnType<typeof useComposer>
