import { ui55 } from '../i18n/labels'
import { init as startStudio } from '../imageGen/state'
import { openAI } from '../ai/state'
import { useState } from 'react'
import {
  type Config,
  fields,
  detailKeys,
  lengths,
  models,
  variations,
  scopes,
  current
} from '../../../shared/visualPrompt/model'
import { presets } from '../../../shared/visualPrompt/presets'
import { styles } from '../../../shared/visualPrompt/styles'
import { choose } from '../../../shared/visualPrompt/batch'
import { job, storePlan, capabilities } from '../../../shared/visualPrompt/adapter'
import { formats, options, exportFile } from '../../../shared/visualPrompt/files'
import { useLabel } from '../components/engine/state'
import { call, useAI } from '../ai/state'
import { board, configure, load, safe, save, set, plan, models as languages, token, useVisual } from './state'
import { Dual, word, reason, NumberBox, Pick, type Context } from './ui'
import { ApplyLinks } from './Profiles'
export function Target({ c }: { c: Config }) {
  const l = useLabel(),
    p = c.params,
    cap = capabilities[c.target]
  return (
    <>
      <h3>{l(...ui55.visualPrompt.uiImageTargetPlanOnly)}</h3>
      <Pick items={models} value={c.target} on={(target) => configure({ target })} />
      <p>
        {cap.model} · {cap.verified ? cap.format : reason('unsupported')}
      </p>
      <div className="vp-bar">
        {(['count', 'width', 'height', 'steps', 'seed', 'guidance'] as const).map((key, i) =>
          i > 2 && !cap.params.includes(key) ? null : (
            <NumberBox
              key={key}
              title={word(key)}
              value={p[key]}
              min={[1, 64, 64, 1, -1, 0][i]}
              max={[100, 16384, 16384, 250, 4294967295, 50][i]}
              on={(n) => configure({ params: { ...p, [key]: n } })}
            />
          )
        )}
        {cap.params.includes('quality') && (
          <>
            <Pick
              items={['low', 'medium', 'high', 'auto'] as const}
              value={p.quality}
              on={(quality) => configure({ params: { ...p, quality } })}
            />
            <Pick
              items={['png', 'jpeg', 'webp'] as const}
              value={p.format}
              on={(format) => configure({ params: { ...p, format } })}
            />
          </>
        )}
      </div>
    </>
  )
}
export function Style({ c }: { c: Config }) {
  const l = useLabel(),
    s = styles[c.style]
  return (
    <>
      <div className="vp-bar">
        <select
          disabled={c.styleLock}
          value={c.style}
          aria-label={word('Style')}
          onChange={(e) =>
            safe(() => {
              const style = +e.target.value
              configure({ style, global: { ...c.global, style: undefined } })
            })
          }
        >
          {styles.map(({ name }, i) => (
            <option value={i} key={i}>
              {l(...name)}
            </option>
          ))}
        </select>
        <button aria-pressed={c.styleLock} onClick={() => safe(() => configure({ styleLock: !c.styleLock }))}>
          {c.styleLock ? l(...ui55.visualPrompt.uiUnlockStyle) : l(...ui55.visualPrompt.uiLockStyle)}
        </button>
        <Pick items={lengths} value={c.length} on={(length) => configure({ length })} />
        {c.length === 'Custom' && (
          <NumberBox
            title={l(...ui55.visualPrompt.uiCharacters)}
            max={32000}
            value={c.limit}
            on={(limit) => configure({ limit })}
          />
        )}
      </div>
      <p>{[s.description, s.lighting, s.palette, s.composition, s.use].map((p) => l(...p)).join(' · ')}</p>
      <small>
        {word('exclude')} · {l(...s.avoid)}
      </small>
      <button
        disabled={c.styleLock}
        onClick={() =>
          safe(() =>
            configure({
              palette: s.palette,
              global: { ...c.global, light: s.lighting, composition: s.composition }
            })
          )
        }
      >
        {l(...ui55.visualPrompt.uiApplyPresetColorsLightAndLayout)}
      </button>
      <Dual
        title={word('palette')}
        value={c.palette}
        on={(palette) => configure({ palette }, 'palette')}
        presets={presets.palette}
        disabled={c.styleLock}
      />
      <h3>{l(...ui55.visualPrompt.uiProjectOverrides)}</h3>
      {fields
        .filter((k) => k !== 'palette')
        .map((k) => (
          <Dual
            key={k}
            title={word(k)}
            value={c.global[k]}
            disabled={c.styleLock && k === 'style'}
            on={(p) => {
              const global = { ...c.global }
              if (p.some(Boolean)) global[k] = p
              else delete global[k]
              configure({ global }, 'global' + k)
            }}
            presets={presets[k]}
          />
        ))}
      <h3>{l(...ui55.visualPrompt.uiTextureLightCameraAndTechnicalNotes)}</h3>
      {detailKeys.map((k, i) =>
        i < 9 && !s.oil ? null : (
          <Dual
            key={k}
            title={word(k)}
            value={c.details[k]}
            disabled={c.styleLock && i < 9}
            on={(p) => configure({ details: { ...c.details, [k]: p } }, 'detail' + k)}
          />
        )
      )}
      <Target c={c} />
    </>
  )
}
export function Model() {
  const l = useLabel(),
    model = useVisual((s) => s.model)
  useAI((s) => s.info)
  return (
    <select
      aria-label={l(...ui55.visualPrompt.uiLanguageModel)}
      value={model}
      onChange={(e) => set({ model: e.target.value })}
    >
      <option value="">{l(...ui55.visualPrompt.uiLocalTemplate)}</option>
      {languages().map((m) => (
        <option key={token(m)} value={token(m)}>
          {token(m)}
        </option>
      ))}
    </select>
  )
}
export function Batch(props: Context) {
  const { data, v, rows, issues } = props,
    l = useLabel(),
    u = useVisual(),
    list = choose(data, rows, issues, { ...u, shot: v.h.id })
  return (
    <>
      <h3>{l(...ui55.visualPrompt.uiBatchScope)}</h3>
      <div className="vp-bar">
        <Pick value={u.scope} items={scopes} on={(scope) => set({ scope })} />
        <NumberBox
          title={l(...ui55.visualPrompt.uiLimit0ForAll)}
          min={0}
          max={6000}
          value={u.limit}
          on={(limit) => set({ limit })}
        />
        <select value={u.profile} onChange={(e) => set({ profile: e.target.value })}>
          <option value="">{l(...ui55.visualPrompt.uiLinkedProfile)}</option>
          {data.profiles.map((p) => (
            <option key={p.id} value={p.id}>
              {l(...p.name)}
            </option>
          ))}
        </select>
        <label>
          <input
            type="checkbox"
            checked={u.alternative}
            onChange={() => set({ alternative: !u.alternative })}
          />
          {l(...ui55.visualPrompt.uiIncludeAlternativesExceptRequiredFootage)}
        </label>
      </div>
      <h3>{l(...ui55.visualPrompt.uiVersionsPerShot)}</h3>
      <div className="vp-bar">
        <Model />
        <NumberBox title={word('count')} value={u.count} max={12} on={(count) => set({ count })} />
        <Pick value={u.variation} items={variations} on={(variation) => set({ variation })} />
        <button className="vp-primary" onClick={() => safe(() => plan(list))}>
          {l(...ui55.visualPrompt.uiReviewBatch)} · {list.length}
        </button>
        <button
          disabled={!data.pending.length}
          onClick={() => safe(() => plan(rows.filter((v) => data.pending.includes(v.h.id))))}
        >
          {l(...ui55.common.uiResume)} · {data.pending.length}
        </button>
        <button
          disabled={!data.failed.length}
          onClick={() =>
            safe(() =>
              plan(
                rows.filter((v) => data.failed.includes(v.h.id)),
                true
              )
            )
          }
        >
          {l(...ui55.common.uiRetry)} · {data.failed.length}
        </button>
      </div>
      <p>
        {list
          .slice(0, 200)
          .map((x) => x.index + 1 + '.' + (x.shotIndex + 1))
          .join(' · ')}
        {list.length > 200 ? ' …' : ''}
      </p>
      <ApplyLinks {...props} />
    </>
  )
}
export function Export({ data, rows, v }: Context) {
  const l = useLabel(),
    u = useVisual(),
    [scope, select] = useState<'All' | 'Chapter' | 'Selection' | 'Scene' | 'Shot'>('All'),
    [o, update] = useState(options)
  const list = rows.filter(
    (x) =>
      scope === 'All' ||
      (scope === 'Chapter'
        ? x.s.chapter === v.s.chapter
        : scope === 'Scene'
          ? x.s === v.s
          : scope === 'Shot'
            ? x === v
            : u.ids.includes(x.h.id))
  )
  return (
    <>
      <div className="vp-bar">
        <Pick items={['All', 'Chapter', 'Selection', 'Scene', 'Shot'] as const} value={scope} on={select} />
        <Pick items={formats} value={o.format} on={(format) => update({ ...o, format, originals: false })} />
        <Pick items={['Both', 'EN', 'KO'] as const} value={o.lang} on={(lang) => update({ ...o, lang })} />
      </div>
      {(['negative', 'cast', 'references', 'params', 'converted', 'approved', 'originals'] as const).map(
        (k) =>
          k === 'originals' && o.format !== 'ZIP' ? null : (
            <p key={k}>
              <label>
                <input type="checkbox" checked={o[k]} onChange={() => update({ ...o, [k]: !o[k] })} />
                {word(k)}
              </label>
            </p>
          )
      )}
      <p>{l(...ui55.visualPrompt.uiFullJSONIncludesProfilesAndVersion)}</p>
      <button
        className="vp-primary"
        onClick={() =>
          safe(async () => {
            const r = await call(exportFile(data, board(), list, o))
            if (r.error) throw Error(r.error)
          })
        }
      >
        {word('Export')}
      </button>
      <button onClick={() => safe(() => load())}>{l(...ui55.visualPrompt.uiMergeNewRecordsFromJSON)}</button>
    </>
  )
}
export function Plan({ issues, data, rows, v }: Context) {
  const l = useLabel(),
    cfg = useAI((s) => s.info.settings),
    docs = new Map(data.docs.map((d) => [d.shot, d])),
    local = cfg.mode === 'localOnly' || cfg.privacy === 'localOnly'
  const jobs = rows
    .flatMap((v, i) => {
      const d = docs.get(v.h.id)
      return d && current(d) ? [job(data, d, v, issues, local, i)] : []
    })
    .sort((a, b) => a.priority - b.priority)
  const enabled = jobs.filter((j) => j.enabled)
  function persist(approve = false) {
    save(
      storePlan(
        data,
        jobs.map((x, i) => ({ ...x, priority: i })),
        approve
      )
    )
  }
  return (
    <>
      <button
        className="vp-primary"
        onClick={() => {
          startStudio(v.h.id)
          openAI('imageGen')
        }}
      >
        {l(...ui55.visualPrompt.uiOpenImageGeneration)}
      </button>
      <Target c={data.config} />
      <p>
        {l(...ui55.visualPrompt.uiWaitingForImageEngineCostUnknown)} ·{' '}
        {local ? reason('privacy') : l(...ui55.visualPrompt.uiSeparateConsentRequired)}
      </p>
      <div className="vp-bar">
        <b>
          {enabled.length} / {jobs.length} · {enabled.reduce((n, v) => n + v.imageCount, 0)}{' '}
          {l(...ui55.visualPrompt.uiImagesPlanned)}
        </b>
        <button disabled={!jobs.length} onClick={() => safe(() => persist())}>
          {l(...ui55.visualPrompt.uiSavePlan)}
        </button>
        <button
          disabled={!enabled.some((j) => j.approvalStatus === 'Ready')}
          onClick={() => safe(() => persist(true))}
        >
          {l(...ui55.visualPrompt.uiApproveReadyJobs)}
        </button>
        <button
          disabled={!jobs.length}
          onClick={() =>
            safe(() =>
              call({
                op: 'storyboardFile',
                visual: true,
                format: 'JSON',
                text: JSON.stringify(jobs, null, 2)
              })
            )
          }
        >
          JSON
        </button>
      </div>
      {jobs.map((x, i) => (
        <div key={x.id} className="vp-bar">
          <input
            type="checkbox"
            checked={x.enabled}
            onChange={() =>
              safe(() => {
                x.enabled = !x.enabled
                persist()
              })
            }
          />
          <b>
            #{i + 1} · {word(x.approvalStatus)}
          </b>
          <NumberBox
            title={word('count')}
            value={x.imageCount}
            on={(n) => {
              x.imageCount = n
              persist()
            }}
          />
          {[-1, 1].map((n) => (
            <button
              key={n}
              disabled={!jobs[i + n]}
              onClick={() =>
                safe(() => {
                  jobs.splice(i, 1)
                  jobs.splice(i + n, 0, x)
                  persist()
                })
              }
            >
              {n < 0 ? '↑' : '↓'}
            </button>
          ))}
          <button onClick={() => set({ shot: x.shotId, tab: 'Edit' })}>{word('Edit')}</button>
          <details>
            <summary>{l(...ui55.visualPrompt.uiDetails)}</summary>
            <pre>{JSON.stringify(x, null, 2)}</pre>
          </details>
        </div>
      ))}
    </>
  )
}
