import { format as format55 } from '../i18n/runtime'
import { ui55 } from '../i18n/labels'
import { useRef, useState } from 'react'
import { current, fields, type Field } from '../../../shared/visualPrompt/model'
import { approve, measure, revise } from '../../../shared/visualPrompt/compiler'
import { upsert } from '../../../shared/visualPrompt/batch'
import { direction } from '../../../shared/visualPrompt/direction'
import { presets } from '../../../shared/visualPrompt/presets'
import { adapt } from '../../../shared/visualPrompt/adapter'
import { useLabel } from '../components/engine/state'
import {
  change,
  board,
  book,
  doc,
  safe,
  set,
  write,
  accept,
  stop,
  sync,
  selectVersion,
  newShot,
  optimize,
  toggle,
  useVisual,
  save
} from './state'
import { type Context, type Item, word, reason, Dual, copyText } from './ui'
const textKeys = ['en', 'ko', 'negative'] as const
type Key = (typeof textKeys)[number]
function Input({ v, d, k }: { k: Key } & Pick<Item, 'v' | 'd'>) {
  const l = useLabel(),
    a = current(d)!,
    x = measure(a[k]),
    locked = d.locks.includes(k),
    manual = d.manual.includes(k),
    editing = useRef('')
  return (
    <section>
      <div className="vp-bar">
        <b>{word(k === 'negative' ? k : k.toUpperCase())}</b>
        <small>
          {x.characters} {l(...ui55.visualPrompt.uiChars)} · {x.words} {l(...ui55.common.uiWords)} · ≈
          {x.tokens} {l(...ui55.common.uiTokens)}
        </small>
        <button onClick={() => safe(() => copyText(a[k]))}>{l(...ui55.common.uiCopy)}</button>
        <button aria-pressed={locked} onClick={() => safe(() => change(v, { locks: toggle(d.locks, k) }))}>
          {locked ? l(...ui55.common.uiUnlock) : l(...ui55.common.uiLock)}
        </button>
        {manual && !locked && (
          <button onClick={() => safe(() => change(v, { manual: toggle(d.manual, k) }))}>
            {l(...ui55.visualPrompt.uiAllowRewrite)}
          </button>
        )}
        {k !== 'negative' && (
          <button disabled={locked} onClick={() => safe(() => sync(v, k))}>
            {l(...ui55.visualPrompt.uiTranslateInto)} {k.toUpperCase()}
          </button>
        )}
      </div>
      <textarea
        data-testid={'vp-' + k}
        readOnly={locked}
        aria-label={k}
        value={a[k]}
        rows={k === 'negative' ? 2 : 6}
        maxLength={16000}
        onBlur={() => (editing.current = '')}
        onChange={(e) =>
          safe(() => {
            const data = book(),
              old = doc(v),
              next = revise(data, old, v, k, e.target.value)
            if (editing.current === old.selected && old.selected !== old.approved) {
              const entry = current(next)!
              entry.parent = current(old)!.parent
              next.versions.splice(-2, 1)
            }
            editing.current = next.selected
            save(upsert(data, next), v.h.id + k + current(next)!.parent)
          })
        }
      />
    </section>
  )
}
export function Editor({ v, d, data, issues }: Context) {
  const l = useLabel(),
    t = useVisual((s) => s.translation),
    a = current(d),
    warnings = issues.filter((i) => i.shot === d.shot && i.level !== 'Suggestion')
  if (!a) return <p>{l(...ui55.visualPrompt.uiLinkProfilesOrSetDetailsThen)}</p>
  const converted = adapt(data, d)
  return (
    <>
      <div className="vp-bar">
        <b>
          v{d.versions.indexOf(a) + 1} · {a.author}
        </b>
        <button
          disabled={!!warnings.length || a.id === d.approved}
          className="vp-primary"
          onClick={() => safe(() => write(approve(data, d, v)))}
        >
          {a.id === d.approved ? l(...ui55.common.uiApproved2) : l(...ui55.visualPrompt.uiApproveText)}
        </button>
        <button onClick={() => safe(() => copyText([a.en, a.ko, a.negative].join('\n\n')))}>
          {l(...ui55.visualPrompt.uiCopyAll)}
        </button>
        {d.manual.includes('sync') && (
          <button onClick={() => safe(() => change(v, { manual: toggle(d.manual, 'sync') }))}>
            {l(...ui55.visualPrompt.uiConfirmENKOMatch)}
          </button>
        )}
        {!!warnings.length && (
          <button className="vp-warn" onClick={() => set({ tab: 'Validate' })}>
            {reason(warnings[0].code)} · {warnings.length}
          </button>
        )}
      </div>
      {t?.id === d.id && (
        <section className="vp-alert">
          <b>
            {l(...ui55.visualPrompt.uiProposed)} {t.to}
          </b>
          <p>{t.text}</p>
          <button onClick={() => safe(() => accept(v))}>{l(...ui55.visualPrompt.uiAccept)}</button>
          <button onClick={stop}>{l(...ui55.common.uiDismiss)}</button>
        </section>
      )}
      {textKeys.map((k) => (
        <Input key={k} k={k} v={v} d={d} />
      ))}
      <div className="vp-bar">
        {['short', 'details', 'restore', 'conflicts'].map((op, i) => (
          <button key={op} onClick={() => safe(() => optimize(v, op))}>
            {l(
              ['Shorten', 'Expand', 'Rebuild unlocked text', 'Remove conflicting negatives'][i],
              ['축약', '확장', '잠금 외 문안 복원', '충돌 제외어 제거'][i]
            )}
          </button>
        ))}
      </div>
      <details>
        <summary>
          {data.config.target} · {l(...ui55.visualPrompt.uiAdaptedPreview)}{' '}
          {converted.remaining !== undefined && l(...ui55.visualPrompt.uiRemaining) + converted.remaining}
        </summary>
        <pre>{JSON.stringify(converted, null, 2)}</pre>
        <button onClick={() => safe(() => copyText(converted.positivePrompt))}>
          {l(...ui55.visualPrompt.uiCopyAdaptedText)}
        </button>
      </details>
    </>
  )
}
export function Structured({ d, v, data }: Item) {
  const l = useLabel(),
    field = useVisual((s) => s.field),
    values = direction(board(), data, d, v)
  return (
    <>
      <p>{l(...ui55.visualPrompt.uiEditingOverridesAutomaticDirectionGenerateTo)}</p>
      {fields.map((k) => {
        const locked = d.locks.includes(k),
          global = k === 'style' && data.config.styleLock
        return (
          <section
            className={field === k ? 'vp-active' : ''}
            key={k}
            id={'vp-' + k}
            onFocus={() => set({ field: k })}
          >
            <Dual
              title={word(k)}
              value={d.intent[k] ?? values[k]}
              presets={presets[k]}
              on={(a) =>
                change(v, { intent: { ...d.intent, [k]: a }, manual: [...new Set([...d.manual, k])] }, k)
              }
              disabled={locked || global}
              lock={global ? undefined : () => lockField(v, k, data)}
            />
            {d.manual.includes(k) && !locked && (
              <button
                onClick={() =>
                  safe(() =>
                    change(v, {
                      intent: Object.fromEntries(Object.entries(d.intent).filter(([key]) => key !== k)),
                      manual: toggle(d.manual, k)
                    })
                  )
                }
              >
                {l(...ui55.visualPrompt.uiUseAutomaticValue)}
              </button>
            )}
          </section>
        )
      })}
    </>
  )
}
export function lockField(v: Item['v'], k: Field, data = book()) {
  const d = doc(v)
  change(v, {
    intent: { ...d.intent, [k]: d.intent[k] ?? direction(board(), data, d, v)[k] },
    locks: toggle(d.locks, k)
  })
}
export function Compare({ d, v }: Item) {
  const [id, select] = useState(''),
    l = useLabel(),
    a = current(d),
    prev = d.versions.find((x) => x.id === (id || a?.parent)) ?? a
  if (!a || !prev) return <p>{reason('missing')}</p>
  return (
    <>
      <div className="vp-bar">
        <select value={prev.id} onChange={(e) => select(e.target.value)}>
          {d.versions.map((r, i) => (
            <option key={r.id} value={r.id}>
              {r.star ? '★ ' : ''}v{i + 1} · {r.author} · {word(r.change)} · {format55().dateTime(r.at)}
            </option>
          ))}
        </select>
        <button
          onClick={() =>
            safe(() =>
              change(v, { versions: d.versions.map((x) => (x === prev ? { ...x, star: !x.star } : x)) })
            )
          }
        >
          {prev.star ? '★' : '☆'}
        </button>
        <button onClick={() => safe(() => selectVersion(v, prev.id))}>
          {l(...ui55.visualPrompt.uiUseAsCurrent)}
        </button>
        <button onClick={() => safe(() => newShot(v, prev.id))}>{l(...ui55.visualPrompt.uiAddAsShot)}</button>
      </div>
      <p>
        {prev.target} · {prev.profiles.join(' · ')}
      </p>
      {textKeys.map((k) => (
        <section key={k}>
          <button onClick={() => safe(() => selectVersion(v, prev.id, k))}>
            {l(...ui55.common.uiRestore2)} {word(k)}
          </button>
          <div className="vp-cols">
            {[prev, a].map((x, i) => (
              <p key={i}>
                <b>{i ? l(...ui55.common.uiCurrent) : l(...ui55.common.uiSelected)}</b>
                <br />
                {x[k]
                  .split(/(\s+)/)
                  .map((w, j) => ((i ? prev : a)[k].includes(w) ? w : <mark key={j}>{w}</mark>))}
              </p>
            ))}
          </div>
        </section>
      ))}
    </>
  )
}
