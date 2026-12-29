import { useT as useLocaleText } from '../i18n'
import { format as format55 } from '../i18n/runtime'
import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { external, type Remote, type Candidate } from '../../../shared/stock/model'
import { coverage, credits, creditText, mixes } from '../../../shared/stock/plan'
import { overlay } from '../../../shared/stock/credits'
import { capabilities } from '../../../shared/stock/policy'
import {
  data,
  project,
  t as l,
  ask,
  keys,
  ui,
  set,
  safe,
  store,
  save,
  write,
  bookmark,
  control,
  pump,
  find,
  select,
  toggle,
  report
} from './state'
import { Pick, word, Num, size, errorText, Page } from './ui'
function Service({ p }: { p: Remote }) {
  const u = ui(),
    [value, input] = useState(''),
    [persist, change] = useState(false),
    c = capabilities(p)
  async function saveKey(secret: string) {
    await ask({ action: 'credentials', provider: p, secret, persist })
    input('')
    await keys()
  }
  return (
    <section>
      <h3>
        {p} · {u.info.keys?.[p] ?? l(...ui55.stock.uiKeyMissing)}
      </h3>
      <div className="st-row">
        <Page provider={p} url={c.source} label={l(...ui55.stock.uiApiDocs)} />
        <span>
          {c.checked} ·{' '}
          {c.videoSearch ? l(...ui55.stock.uiPhotoAndVideo) : l(...ui55.stock.uiOnlinePhotosOnly)}
        </span>
      </div>
      <p>
        {p === 'Unsplash'
          ? l(...ui55.stock.uiUseOnlyTheAccessKeyFor)
          : p === 'Pixabay'
            ? l(...ui55.stock.ui24HCacheSelectFilesIndividually)
            : l(...ui55.stock.uiShowPexelsAndCreatorCreditsNo)}
      </p>
      <input
        type="password"
        autoComplete="off"
        placeholder={p + ' API Key'}
        value={value}
        onChange={(e) => input(e.target.value)}
      />
      <label>
        <input
          type="checkbox"
          checked={persist}
          disabled={!u.info.secure}
          onChange={() => change(!persist)}
        />
        {l(...ui55.stock.uiSaveEncryptedOnThisDevice)}
      </label>
      <button disabled={!value.trim()} onClick={() => safe(() => saveKey(value.trim()))}>
        {l(...ui55.stock.uiRegister)}
      </button>
      <button disabled={!u.info.keys?.[p]} onClick={() => safe(() => saveKey(''))}>
        {l(...ui55.stock.uiRemoveKey)}
      </button>
    </section>
  )
}
export function Services() {
  return (
    <>
      <h3>{l(...ui55.stock.uiLocalFirstNoAutomaticTransfers)}</h3>
      <p>{l(...ui55.stock.uiReviewTheTermsForYourApp)}</p>
      {external.map((p) => (
        <Service key={p} p={p} />
      ))}
      <button
        onClick={() =>
          safe(async () => {
            await ask({ action: 'clear' })
            set({ results: [], chosen: '' })
          })
        }
      >
        {l(...ui55.stock.uiClearSearchCacheOnly)}
      </button>
    </>
  )
}
export function Queue() {
  const uiText55 = useLocaleText()

  const u = ui()
  return (
    <>
      <div className="st-row">
        <Num
          label={l(...ui55.stock.uiConcurrent)}
          min={1}
          max={2}
          n={u.parallel}
          on={(parallel) => {
            set({ parallel })
            pump()
          }}
        />
        <button
          onClick={() => {
            set({ paused: !u.paused })
            for (const x of u.tasks.filter((t) =>
              u.paused ? t.phase === 'Paused' : t.phase === 'Downloading' || t.phase === 'Waiting'
            ))
              control(x.id, u.paused ? 'resume' : 'pause')
            pump()
          }}
        >
          {u.paused ? l(...ui55.stock.uiResumeAll) : l(...ui55.stock.uiPauseAll)}
        </button>
        <button onClick={() => set({ tasks: u.tasks.filter((t) => t.phase !== 'Completed') })}>
          {l(...ui55.stock.uiClearCompleted)}
        </button>
      </div>
      <p>
        {l(...ui55.common.uiFreeDisk)} · {size(u.info.free)}
      </p>
      {u.tasks.map((x) => (
        <section key={x.id}>
          <b>
            {x.item.title || x.item.id} · {word(x.phase)}
          </b>
          <progress value={x.bytes ? x.received : undefined} max={x.bytes || 1} />
          <small>
            {size(x.received)} / {size(x.bytes)} · {size(x.speed)}/s ·{' '}
            {x.speed && x.bytes ? Math.ceil((x.bytes - x.received) / x.speed) + 's' : 'N/A'}
          </small>
          {x.phase === 'Waiting' && (
            <button
              aria-label={uiText55('aUp')}
              onClick={() => set({ tasks: [x, ...u.tasks.filter((y) => y !== x)] })}
            >
              ↑
            </button>
          )}
          {['Downloading', 'Paused'].includes(x.phase) && (
            <button onClick={() => control(x.id, x.phase === 'Paused' ? 'resume' : 'pause')}>
              {x.phase === 'Paused' ? l(...ui55.common.uiResume) : l(...ui55.common.uiPause2)}
            </button>
          )}
          {['Downloading', 'Paused', 'Waiting', 'Checking', 'Validating'].includes(x.phase) && (
            <button onClick={() => control(x.id, 'cancel')}>{l(...ui55.common.uiCancel)}</button>
          )}
          {x.error && <span className="st-warn">{errorText(x.error)}</span>}
          {['Failed', 'Cancelled'].includes(x.phase) && x.item.provider !== 'Unsplash' && (
            <button
              onClick={() => {
                set({
                  tasks: u.tasks.map((a) =>
                    a === x ? { ...a, id: crypto.randomUUID(), phase: 'Waiting', error: '', received: 0 } : a
                  )
                })
                pump()
              }}
            >
              {l(...ui55.common.uiRetry)}
            </button>
          )}
          {x.phase === 'Completed' && (
            <button
              onClick={() => {
                select(x.item)
                set({ tab: 'Search' })
              }}
            >
              {x.item.media ? l(...ui55.stock.uiInspectFile) : l(...ui55.stock.uiOnlineReference)}
            </button>
          )}
        </section>
      ))}
    </>
  )
}
export function Coverage() {
  const p = project(),
    u = ui(),
    r = coverage(p, store().offline),
    [preset, pick] = useState<keyof typeof mixes>('Balanced Information')
  return (
    <>
      <h3>{l(...ui55.stock.uiTargetVideoImagesGraphics)}</h3>
      <div className="st-row">
        <Pick
          items={Object.keys(mixes) as (keyof typeof mixes)[]}
          value={preset}
          on={(k) => {
            pick(k)
            set({ ratio: mixes[k] })
          }}
        />
        {u.ratio.map((n, i) => (
          <Num
            key={i}
            n={n}
            label="%"
            max={100}
            on={(v) => {
              pick('Custom')
              set({ ratio: u.ratio.map((a, j) => (j === i ? v : a)) })
            }}
          />
        ))}
      </div>
      <p>{l(...ui55.stock.uiTargetPerShotRealFootageLocks)}</p>
      {r ? (
        <>
          <progress value={r.frames} max={r.total} />
          <b>
            {((r.frames * 100) / r.total).toFixed(1)}% · {size(r.bytes)}
          </b>
          <div className="st-counters">
            {Object.entries(r)
              .slice(0, -1)
              .map(([k, v], i) => (
                <div key={k}>
                  <b>{String(v)}</b>
                  <small>
                    {l(
                      k,
                      [
                        '장면',
                        '샷',
                        '승인',
                        '확보 프레임',
                        '전체 프레임',
                        '누락 프레임',
                        '영상',
                        '이미지',
                        '오프라인',
                        '검토 필요',
                        'AI',
                        '스톡',
                        '로컬',
                        '반복',
                        '바이트',
                        '배치 프레임'
                      ][i]
                    )}
                  </small>
                </div>
              ))}
          </div>
          {r.chapters.map((c, i) => (
            <section key={c.id}>
              {p.ai!.storyboard!.chapters[i].title} · {c.ready}/{c.total}
              <progress value={c.ready} max={c.total || 1} />
            </section>
          ))}
        </>
      ) : (
        l(...ui55.stock.uiCreateAStoryboard)
      )}
    </>
  )
}
export function Credits() {
  const list = credits(project()),
    [confirm, askUser] = useState(false)
  return (
    <>
      <h3>
        {l(...ui55.stock.uiTimelineSources)} · {list.length}
      </h3>
      <div className="st-row">
        {(['txt', 'csv', 'json'] as const).map((f) => (
          <button key={f} onClick={() => safe(() => report(f))}>
            {f.toUpperCase()}
          </button>
        ))}
      </div>
      {list.map((x, i) => (
        <section key={i}>
          <b>{creditText({ ...x, page: x.source })}</b>
          <p>
            {x.terms} {x.required && l(...ui55.stock.uiCreditRequired2)}
          </p>
          {x.uses.map((u, j) => (
            <small key={j}>
              {u.scene} · {u.start}–{u.start + u.length}f{' '}
            </small>
          ))}
        </section>
      ))}
      <label>
        <input type="checkbox" checked={confirm} onChange={() => askUser(!confirm)} />
        {l(...ui55.stock.uiIReviewedTheSourceListAnd)}
      </label>
      {[false, true].map((end) => (
        <button
          disabled={!confirm}
          key={String(end)}
          onClick={() =>
            safe(() => {
              save(overlay(project(), end))
              askUser(false)
            })
          }
        >
          {end ? l(...ui55.stock.uiAppendClosingCredits) : l(...ui55.stock.uiAddCreditOverlays)}
        </button>
      ))}
    </>
  )
}
export function History() {
  const b = data()
  return (
    <>
      {b.history.map((h, i) => (
        <section key={i}>
          <b>{h.query}</b> · {h.providers.map(word).join(', ')} · {format55().dateTime(h.at)}
          <div className="st-row">
            <button
              onClick={() =>
                safe(() => {
                  set({ providers: h.providers, query: h.query, filter: h.filter, shot: h.shot })
                  return find()
                })
              }
            >
              {l(...ui55.stock.uiSearchAgain)}
            </button>
            <button
              onClick={() =>
                safe(() =>
                  write({ ...b, history: b.history.map((x) => (x === h ? { ...x, pin: !x.pin } : x)) })
                )
              }
            >
              {h.pin ? '★' : '☆'}
            </button>
            <button onClick={() => safe(() => write({ ...b, history: b.history.filter((x) => x !== h) }))}>
              {l(...ui55.common.uiRemove2)}
            </button>
          </div>
        </section>
      ))}
    </>
  )
}
export function Collections({ list }: { list: Candidate[] }) {
  const b = data(),
    u = ui(),
    [name, rename] = useState('')
  function create(ids: string[] = []) {
    if (name.trim()) {
      write({ ...b, collections: [...b.collections, { id: crypto.randomUUID(), name: name.trim(), ids }] })
      rename('')
    }
  }
  return (
    <>
      <input
        placeholder={l(...ui55.stock.uiCollectionName)}
        value={name}
        onChange={(e) => rename(e.target.value)}
      />
      <button onClick={() => safe(() => create())}>{l(...ui55.stock.uiCreate)}</button>
      {[{ id: 'star', name: word('Favorites'), ids: b.favorites }, ...b.collections].map((c) => (
        <section key={c.id}>
          <b>
            {c.name} · {c.ids.length}
          </b>
          {c.id !== 'star' && (
            <div className="st-row">
              <button disabled={!name} onClick={() => safe(() => create(c.ids))}>
                {l(...ui55.common.uiDuplicate)}
              </button>
              <button
                disabled={!name}
                onClick={() =>
                  safe(() =>
                    write({ ...b, collections: b.collections.map((x) => (c === x ? { ...c, name } : x)) })
                  )
                }
              >
                {l(...ui55.common.uiRename)}
              </button>
              <button
                onClick={() => safe(() => write({ ...b, collections: b.collections.filter((x) => x !== c) }))}
              >
                {l(...ui55.stock.uiRemoveCollection)}
              </button>
              <button
                disabled={!u.chosen}
                onClick={() =>
                  safe(() => {
                    const x = list.find((x) => x.id === u.chosen)
                    if (!x) return
                    const next = bookmark(x)
                    write({
                      ...next,
                      collections: next.collections.map((v) =>
                        v === c ? { ...v, ids: toggle(v.ids, u.chosen) } : v
                      )
                    })
                  })
                }
              >
                {l(...ui55.stock.uiToggleCurrentSelection)}
              </button>
            </div>
          )}
          {list
            .filter((x) => c.ids.includes(x.id))
            .map((x) => (
              <button
                key={x.id}
                onClick={() => {
                  select(x)
                  set({ tab: 'Search' })
                }}
              >
                {x.title || x.id}
              </button>
            ))}
        </section>
      ))}
    </>
  )
}
