import { useMemo, useRef, useState } from 'react'
import { active } from '../../../shared/project'
import {
  blank,
  type RankingProject as R,
  type Item,
  type Scene,
  rankingSchema,
  changed,
  on
} from '../../../shared/ranking/model'
import { schedule, sourceKey, type Scope } from '../../../shared/ranking/planning'
import { calculate } from '../../../shared/ranking/calculate'
import { audit, editScene } from '../../../shared/ranking/quality'
import { sceneFor, speak } from '../../../shared/ranking/script'
import { useLabel } from '../components/engine/state'
import { useProjectStore } from '../stores/editor'
import { project } from '../tts/jobs'
import { produce, apply, checkpoint, exportLocal, type Control } from './queue'
import { label, describe } from './labels'
export function useRank(close: () => void) {
  const l = useLabel(),
    ko = l('', 'k') === 'k',
    t = (name: string) => label(name, ko)
  const { project: p, offline } = useProjectStore(),
    saved = active(p).ranking
  const [r, set] = useState(() => saved ?? blank(p, ko)),
    [id, select] = useState(''),
    [step, go] = useState(saved ? 9 : 0),
    [at, focus] = useState(''),
    [busy, wait] = useState(false),
    [dirty, mark] = useState(false),
    [msg, tell] = useState(''),
    [info, status] = useState({ n: 0, stage: '', eta: 0 })
  const past = useRef<R[]>([]),
    future = useRef<R[]>([]),
    ctl = useRef<Control>({ paused: false, cancel: false, skip: false })
  const result = useMemo(() => calculate(r), [r])
  const item = r.items.find((i) => i.id === id) ?? r.items[0]
  const chapter =
    r.chapters.find((c) => c.id === id || c.scenes.some((s) => s.id === at)) ??
    r.chapters.find((c) => c.id === item?.id) ??
    r.chapters[0]
  const scene = chapter?.scenes.find((s) => s.id === at) ?? chapter?.scenes[0]
  const pick = (id: string, scene = '') => {
    select(id)
    focus(scene)
  }
  const stale =
    changed(r) || r.status === 'Draft' || (r.status !== 'Applied' && r.sourceRevision !== sourceKey(p))
  const warnings = stale ? result.issues.concat(r.warnings.filter((w) => w.code === 'lock')) : r.warnings
  function replace(q: R) {
    if (busy) return
    past.current = [...past.current.slice(-23), r]
    future.current = []
    set(q)
    mark(true)
    tell('')
  }
  function update(q: Partial<R>) {
    replace({ ...r, ...q, status: 'Draft', warnings: [] })
  }
  function row(q: Partial<Item>) {
    if (item) update({ items: r.items.map((i) => (i === item ? { ...i, ...q } : i)) })
  }
  function edit(patch: Partial<Scene>) {
    const q = structuredClone(r),
      s = q.chapters.find((c) => c.id === chapter.id)!.scenes.find((x) => x.id === scene.id)!
    if (patch.script != null) {
      patch.caption = patch.script
      patch.spoken = speak(patch.script, r.language === 'ko')
    }
    if ((patch.spoken != null || patch.script != null) && s.voiceKey) {
      delete s.voice
      delete s.voiceKey
    }
    editScene(s, patch)
    schedule(q, p.mediaAssets)
    q.status = stale ? 'Draft' : 'Ready'
    q.sourceRevision = sourceKey(p)
    q.warnings = [
      ...result.issues,
      ...q.warnings.filter((w) => w.code === 'duration' || w.code === 'lock'),
      ...audit(q, p, offline)
    ]
    replace(q)
  }
  function arrange(action: number) {
    const q = structuredClone(r),
      c = q.chapters.find((c) => c.id === chapter?.id)
    if (!c || c.locked || !scene || scene.locked) return
    const j = c.scenes.findIndex((x) => x.id === scene.id)
    let dest = j
    if (action === 0) {
      const added = sceneFor(
        q,
        crypto.randomUUID(),
        'Card',
        l('Information', '정보'),
        '',
        '',
        q.snapshot.find((i) => i.id === c.item)
      )
      c.scenes.splice(j + 1, 0, added)
      dest = j + 1
    } else if (action === 2) {
      if (scene.kind === 'Reveal' || c.scenes.length === 1) return
      c.scenes.splice(j, 1)
      dest = Math.max(0, j - 1)
    } else {
      dest = j + action
      const other = c.scenes[dest]
      if (!other || scene.kind === 'Reveal' || other.kind === 'Reveal' || other.locked) return
      c.scenes.splice(dest, 0, ...c.scenes.splice(j, 1))
    }
    c.custom = true
    schedule(q, p.mediaAssets)
    q.warnings = [
      ...result.issues,
      ...q.warnings.filter((w) => w.code === 'duration' || w.code === 'lock'),
      ...audit(q, p, offline)
    ]
    q.status = stale ? 'Draft' : 'Ready'
    pick(c.id, c.scenes[dest].id)
    replace(q)
  }
  function undo(redo = false) {
    const q = (redo ? future : past).current.pop()
    if (q && !busy) {
      ;(redo ? past : future).current.push(r)
      set(q)
      mark(true)
    }
  }
  function fail(e: unknown) {
    tell(describe(e instanceof Error ? e.message : 'error', ko))
  }
  function save() {
    try {
      checkpoint(p, r)
      mark(false)
      tell(l('Draft in project · Ctrl+S to save to disk', '프로젝트에 반영 · Ctrl+S로 파일 저장'))
    } catch (e) {
      fail(e)
    }
  }
  async function run(scope: Scope = 'All', commit = false) {
    if (busy) return
    wait(true)
    tell('')
    go(9)
    const control = (ctl.current = { paused: false, cancel: false, skip: false })
    const start = performance.now()
    const job = { p, r, offline, scope, selected: chapter?.id ?? item?.id ?? '', apply: commit }
    status({ n: 0, stage: commit ? 'Assembly' : 'Planning', eta: 0 })
    try {
      let q = r
      if (!commit) {
        past.current = [...past.current.slice(-23), r]
        future.current = []
        q = await produce(job, control, (q, n, stage) => {
          set(q)
          status({
            n,
            stage,
            eta: n ? Math.round((((performance.now() - start) / 1000) * (q.chapters.length - n)) / n) : 0
          })
        })
        set(q)
        mark(q.status === 'Draft')
        if (q.status !== 'Ready') {
          tell(l('Review issues', '오류를 확인하세요'))
          return
        }
      }
      if (
        commit ||
        (['Full', 'Custom'].includes(q.automation) &&
          on(q, 'Assembly') &&
          !q.warnings.some((w) => w.level !== 'Info') &&
          q.snapshot.every((i) => i.source.status === 'Verified' || i.source.status === 'Sample'))
      ) {
        status({ n: q.chapters.length, stage: 'Assembly', eta: 0 })
        const out = await apply({ ...job, p: project(), r: q }, control)
        set(out)
        mark(false)
        past.current = []
        future.current = []
        tell(l('Applied to a new sequence', '새 시퀀스에 적용됨'))
        if (on(q, 'Export')) {
          await exportLocal(out)
          close()
        }
      } else tell(l('Plan ready for review', '계획 검토 가능'))
    } catch (e) {
      fail(e)
    } finally {
      wait(false)
    }
  }
  function reset() {
    replace(blank(p, ko))
    pick('')
    go(0)
  }
  function paste(q: R) {
    try {
      replace(rankingSchema.parse(q))
      pick('')
    } catch (e) {
      fail(e)
    }
  }
  return {
    l,
    ko,
    t,
    p,
    r,
    item,
    scene,
    chapter,
    arrange,
    pick,
    id,
    step,
    go,
    update,
    replace,
    row,
    edit,
    undo,
    save,
    reset,
    paste,
    run,
    result,
    warnings,
    stale,
    busy,
    ctl,
    info,
    dirty,
    msg,
    tell,
    fail,
    offline
  }
}
export type Session = ReturnType<typeof useRank>
