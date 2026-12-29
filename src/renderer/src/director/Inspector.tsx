import { useT as useLocaleText } from '../i18n'
import { format as format55 } from '../i18n/runtime'
import { ui55 } from '../i18n/labels'
import { names } from '../../../shared/camera/presets'
import { labels as transitions } from '../../../shared/transitions/registry'
import { useState } from 'react'
import { moods, priorities, gates, type Decision } from '../../../shared/director/model'
import { quality, tune, note } from '../../../shared/director/review'
import { plan, uid } from '../../../shared/director/plan'
import { useLabel } from '../components/engine/state'
import { openAI } from '../ai/state'
import { useText } from './labels'
import type { Session } from './session'
type Props = { s: Session; i: number; select: (i: number) => void }
export function Inspector({ s, i, select }: Props) {
  const { x, d, v, available, change, safe, review, stale } = s,
    r = x.rows[i],
    row = d.scenes[i],
    a = row?.analysis,
    c = v.config,
    patch = c.tune[r?.id] ?? {},
    l = useLabel(),
    word = useText(),
    [model, m] = useState(''),
    [text, edit] = useState(c.notes),
    chosen =
      model || (s.providers.find((m) => m.local && m.model.includes('qwen3:4b'))?.model && 'local') || '',
    provider =
      s.providers.find((p) =>
        chosen === 'local' ? p.local && p.model.includes('qwen3:4b') : p.provider + '/' + p.model === chosen
      ) ?? s.providers.find((p) => p.local)
  if (!r) return <p>{l(...ui55.director.uiPlaceMediaOnTheTimelineOr)}</p>
  function card(q: Decision) {
    const [num, speed] = q.after.split(' '),
      camera = names[Number(num)],
      fx = transitions[Number(num) - 1],
      value =
        q.kind === 'AdjustCamera' && camera
          ? l(camera[0], camera[1]) + ' · ' + word(speed)
          : q.kind === 'ChangeTransition' && fx
            ? l(fx[0], fx[1]) + ' · ' + q.after.split(' · ')[1]
            : q.kind === 'AdjustAudio'
              ? q.after + ' dB'
              : word(q.after)
    const ok = available.includes(q),
      same = available.filter((h) => h.kind === q.kind)
    return (
      <div key={q.id} className="dir-card" data-method={q.method}>
        <div className="dir-row">
          <strong>{word(q.kind)}</strong>
          <small>
            {word(q.priority)} · {word(q.status)}
          </small>
        </div>
        <p>
          {word(q.before)} → <b>{value}</b>
        </p>
        <p title={q.evidence}>
          {word(q.reason)} · {word(a.role)} · {r.seconds.toFixed(1)}s
        </p>
        {q.method === 'review' && <em>{l(...ui55.director.uiReviewOnly)}</em>}
        <div className="dir-row">
          {ok && (
            <>
              <button onClick={() => safe(() => s.show([q]))}>{l(...ui55.common.uiPreview)}</button>
              <button
                disabled={stale}
                aria-pressed={q.status === 'Approved'}
                onClick={() => safe(() => review([q], q.status === 'Approved' ? 'Pending' : 'Approved'))}
              >
                {l(...ui55.common.uiApprove)}
              </button>
              {c.mode !== 'Assisted' && (
                <button onClick={() => safe(() => review(same, 'Approved'))}>
                  {l(...ui55.director.uiSimilar)} {same.length}
                </button>
              )}
            </>
          )}
          <button onClick={() => safe(() => review([q], q.status === 'Rejected' ? 'Pending' : 'Rejected'))}>
            {q.status === 'Rejected' ? l(...ui55.common.uiReset) : l(...ui55.director.uiIgnore)}
          </button>
        </div>
      </div>
    )
  }
  return (
    <>
      <div className="dir-row">
        <b>
          #{i + 1} · {word(a.role)}
        </b>
        <small>{word(a.importance)}</small>
        <button
          disabled={r.protect}
          aria-pressed={row.locked}
          onClick={() => change(tune(c, r.id, { lock: !patch.lock }))}
        >
          {row.locked ? l(...ui55.common.uiLocked2) : l(...ui55.director.uiLock)}
        </button>
      </div>
      <p>{r.script || r.scene?.title}</p>
      <small>
        {row.model ? row.provider + ' / ' + row.model : l(...ui55.director.uiLocalRules)} · {word(a.emotion)}{' '}
        {a.intensity}
      </small>
      <div className="dir-stats">
        <span>
          {l(...ui55.common.uiHold)}{' '}
          <b>
            {r.seconds.toFixed(1)} → {a.target}s
          </b>
        </span>
        <span>
          {l(...ui55.common.uiReading)} <b>{a.cps.toFixed(1)} CPS</b>
        </span>
        <span>
          {word('density')} <b>{a.density}</b>
        </span>
        <span>
          {l(...ui55.director.uiGap)} <b>{a.gap.toFixed(2)}s</b>
        </span>
      </div>
      {row.warnings.map((k) => (
        <em key={k}>{word(k)} </em>
      ))}
      <details>
        <summary>{l(...ui55.director.uiVisualAudioDirection)}</summary>
        <p>
          {word(a.direction.visual)} · {word(a.direction.lighting)} · {word(a.direction.sound)}
        </p>
        <p>
          {r.chapterName} · {r.start}–{r.end} f
        </p>
        {r.media.map(({ c }) => (
          <p key={c.id}>
            {c.name} · {x.assets.get(c.assetId ?? '')?.license || l(...ui55.director.uiCheckRights)}
          </p>
        ))}
        {row.cameras.map((cam) => (
          <p key={cam.shot}>
            {cam.position} · {cam.angle} · {cam.focus.join(', ')} · {cam.duration} f · {word(cam.speed)} ·{' '}
            {cam.resolution.join('×')} {cam.manual ? l(...ui55.director.uiExistingMotionPreserved) : ''}
          </p>
        ))}
        {a.sources.map((id) => (
          <small key={id}>{id} </small>
        ))}
        <p>
          {x.music?.clips.length
            ? l(...ui55.director.uiNarrationFirstPreserveDucking)
            : l(...ui55.director.uiNoMusicTrackInUse)}
        </p>
        {row.cameras
          .flatMap((h) => h.candidates)
          .map((id, j) => (
            <p key={j}>
              {l(...ui55.common.uiCandidate)} · {x.assets.get(id)?.name} · {x.assets.get(id)?.metadata.width}{' '}
              × {x.assets.get(id)?.metadata.height}
            </p>
          ))}
        <label>
          <input
            type="checkbox"
            checked={!!patch.continuity}
            onChange={() => change(tune(c, r.id, { continuity: !patch.continuity }))}
          />
          {l(...ui55.director.uiIntentionalChangeOrRepetition)}
        </label>
        {c.enabled.sfx && (
          <label>
            {l(...ui55.director.uiLicensedAccent3s)}
            <select
              value={patch.accent ?? ''}
              onChange={(e) => change(tune(c, r.id, { accent: e.target.value || undefined }))}
            >
              <option value="">—</option>
              {x.p.mediaAssets
                .filter(
                  (a) =>
                    a.type === 'audio' &&
                    a.license &&
                    a.source.type === 'local' &&
                    a.metadata.duration &&
                    a.metadata.duration <= 3
                )
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
            </select>
          </label>
        )}
        {c.enabled.replace && (
          <label>
            {l(...ui55.director.uiLicensedLocalStill)}
            <select
              value={patch.media ?? ''}
              onChange={(e) => change(tune(c, r.id, { media: e.target.value || undefined }))}
            >
              <option value="">—</option>
              {x.p.mediaAssets
                .filter((a) => a.type === 'image' && a.license && a.source.type === 'local')
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
            </select>
          </label>
        )}
        <div className="dir-row">
          <button onClick={() => openAI('writer')}>{l(...ui55.common.uiScript)}</button>
          <button onClick={() => openAI('storyboard')}>{l(...ui55.common.uiStoryboard)}</button>
          <button onClick={() => openAI('stock')}>{l(...ui55.director.uiFindMedia)}</button>
          <button onClick={() => openAI('imageGen')}>{l(...ui55.common.uiImages)}</button>
        </div>
      </details>
      <details>
        <summary>{l(...ui55.director.uiAdjustSceneNotes)}</summary>
        <select
          disabled={row.locked}
          value={a.emotion}
          onChange={(e) =>
            change(
              tune(c, r.id, {
                emotion: e.target.value as typeof a.emotion,
                model: undefined,
                provider: undefined
              })
            )
          }
        >
          {moods.map((k) => (
            <option key={k} value={k}>
              {word(k)}
            </option>
          ))}
        </select>
        {(['strength', 'level'] as const).map((k) => (
          <label key={k}>
            {k === 'strength' ? word('emotion') : word('overall')}
            <input
              type="range"
              disabled={row.locked}
              min={0}
              max={100}
              value={k === 'strength' ? a.intensity : row.level}
              onChange={(e) =>
                change(tune(c, r.id, { [k]: +e.target.value, model: undefined, provider: undefined }))
              }
            />
          </label>
        ))}
        <button
          onClick={() =>
            change(
              tune(c, r.id, {
                emotion: undefined,
                strength: undefined,
                level: undefined,
                model: undefined,
                provider: undefined,
                important: undefined
              })
            )
          }
        >
          {l(...ui55.director.uiResetEmotionIntensity)}
        </button>
        <textarea
          maxLength={2000}
          placeholder={l(...ui55.director.uiReduceCameraMotion)}
          value={text}
          onChange={(e) => edit(e.target.value)}
        />
        <button
          onClick={() =>
            safe(() => {
              const n = note(x, c, text, r)
              change(n.config)
              select(x.rows.findIndex((r) => r.id === n.scope[0]))
              s.notify(l(...ui55.common.uiScope) + ' · ' + n.scope.length)
            })
          }
        >
          {l(...ui55.director.uiInterpretNote)}
        </button>
      </details>
      <details data-testid="dir-model">
        <summary>{l(...ui55.director.uiAnalyzeExcerptWithAI)}</summary>
        <small>{l(...ui55.director.uiUpTo1200CharactersCloud)}</small>
        <select
          value={provider ? provider.provider + '/' + provider.model : ''}
          onChange={(e) => m(e.target.value)}
        >
          {!provider && <option>—</option>}
          {s.providers.map((p) => (
            <option key={p.provider + '/' + p.model} value={p.provider + '/' + p.model}>
              {p.local ? l(...ui55.director.uiLocal) : p.provider} · {p.model}
            </option>
          ))}
        </select>
        <button
          data-testid="dir-analyze"
          disabled={!provider || s.busy || !r.script || row.locked}
          onClick={() => void s.analyze(i, provider!.provider + '/' + provider!.model)}
        >
          {l(...ui55.common.uiAnalyzeScene)}
        </button>
      </details>
      {row.actions.map(card)}
      <button onClick={() => safe(() => s.rebuild([r.id]))}>{l(...ui55.director.uiRebuildScene)}</button>
    </>
  )
}

export function Review({ s, i, select }: Props) {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    word = useText(),
    [filter, f] = useState(''),
    [status, t] = useState(''),
    [gate, g] = useState(''),
    [page, p] = useState(0),
    list = s.d.actions.filter(
      (q) =>
        (!filter || q.priority === filter) && (!gate || q.gate === gate) && (!status || q.status === status)
    )
  const ok = list.filter((q) => s.available.includes(q))
  return (
    <>
      <div className="dir-row">
        {(
          [
            [filter, f, priorities],
            [status, t, ['Approved', 'Pending', 'Rejected']],
            [gate, g, gates]
          ] as const
        ).map(([v, change, opts], j) => (
          <select
            key={j}
            value={v}
            onChange={(e) => {
              change(e.target.value)
              p(0)
            }}
          >
            <option value="">{word('All')}</option>
            {opts.map((k) => (
              <option value={k} key={k}>
                {word(k)}
              </option>
            ))}
          </select>
        ))}
        <button
          disabled={!ok.length || s.v.config.mode === 'Assisted'}
          onClick={() => s.safe(() => s.review(ok, 'Approved'))}
        >
          {l(...ui55.director.uiApproveFiltered)} {ok.length}
        </button>
        <button disabled={!ok.length} onClick={() => s.safe(() => s.show(ok))}>
          {l(...ui55.common.uiPreview)}
        </button>
      </div>
      {list.slice(page * 40, page * 40 + 40).map((q) => (
        <button
          key={q.id}
          className="dir-item"
          aria-pressed={q.scene === s.x.rows[i]?.id}
          onClick={() => select(s.x.rows.findIndex((r) => r.id === q.scene))}
        >
          {word(q.kind)} · {word(q.priority)}
          <small>
            {word(q.reason)} · {word(q.status)}
          </small>
        </button>
      ))}
      <button aria-label={uiText55('aPrevious')} disabled={!page} onClick={() => p(page - 1)}>
        ←
      </button>{' '}
      {page + 1} / {Math.ceil(list.length / 40)}{' '}
      <button
        aria-label={uiText55('aNext')}
        disabled={(page + 1) * 40 >= list.length}
        onClick={() => p(page + 1)}
      >
        →
      </button>
    </>
  )
}

export function History({ s, i }: Props) {
  const l = useLabel(),
    word = useText(),
    r = s.x.rows[i],
    c = s.v.config
  return (
    <>
      <label>
        {l(...ui55.common.uiVersion)}
        <input
          data-testid="dir-name"
          key={s.v.name}
          maxLength={80}
          defaultValue={s.v.name}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
          onBlur={(e) => {
            const name = e.target.value.trim()
            if (!name) e.target.value = s.v.name
            else if (name !== s.v.name) s.update({ ...s.v, name })
          }}
        />
      </label>
      <button disabled={s.stale || !s.v.name.trim()} onClick={() => s.safe(s.store)}>
        {l(...ui55.director.uiSaveAlternative)}
      </button>
      <button disabled={s.stale} onClick={() => void s.download()}>
        {l(...ui55.common.uiExportJSON)}
      </button>
      {s.history.map((v, j) => {
        const same =
          v.id === uid([v.revision, v.config]) && v.revision === s.x.revision && v.sequence === s.x.s.id
        const row = same && r ? plan(s.x, v).scenes[i] : null
        return (
          <div key={j} className="dir-card">
            <strong>
              {v.name} · {word(v.config.style)}
            </strong>
            <p>
              {format55().dateTime(v.applied ?? v.created)} · {word(v.config.tempo)} ·{' '}
              {v.config.levels.overall}
            </p>
            <small>
              {word('Approved')} {v.approved.length} · {word('Rejected')} {v.rejected.length} ·{' '}
              {word('Applied')} {v.receipt?.length ?? 0}
            </small>
            {row && (
              <p>
                #{i + 1} · {word(row.analysis.emotion)} · {row.actions.map((q) => word(q.kind)).join(' · ')}
              </p>
            )}
            {v.receipt
              ?.filter((q) => q.scene === r?.id)
              .map((q) => (
                <p key={q.id}>
                  {word(q.kind)} · {q.before} → {q.after}
                </p>
              ))}
            <div className="dir-row">
              <button
                disabled={v.sequence !== s.x.s.id}
                onClick={() => s.safe(() => (same && !v.applied ? s.update(v) : s.change(v.config, v.name)))}
              >
                {same ? l(...ui55.director.uiRestorePlan) : l(...ui55.director.uiRebaseSettings)}
              </button>
              <button
                disabled={!same || !r || r.protect || c.tune[r.id]?.lock}
                onClick={() =>
                  s.change(
                    tune(c, r.id, {
                      style: v.config.style,
                      styleSettings: v.config.levels,
                      level: v.config.levels.overall,
                      ...v.config.tune[r.id]
                    })
                  )
                }
              >
                {l(...ui55.director.uiTakeScene)}
              </button>
              {v.input && v.output === s.x.timeline && v.sequence === s.x.s.id && (
                <button onClick={() => s.safe(() => s.recover(v))}>
                  {l(...ui55.director.uiRecoverOriginalAsNewSequence)}
                </button>
              )}
              <button onClick={() => s.safe(() => s.drop(v))}>{l(...ui55.common.uiRemove)}</button>
            </div>
          </div>
        )
      })}
    </>
  )
}
export function Quality({ s, select }: Props) {
  const l = useLabel(),
    word = useText()
  return (
    <>
      <p>{l(...ui55.director.uiMeasurementsUseFramesAndCharactersPer)}</p>
      {quality(s.x, s.d).map((q) => (
        <button
          key={q.key}
          className="dir-item"
          disabled={!q.hits.length}
          onClick={() => select(q.hits[0].index)}
        >
          {word(q.key)} · {q.hits.length}
          <small>
            {word(q.status)} {q.subjective ? l(...ui55.director.uiSubjective) : ''}
          </small>
        </button>
      ))}
    </>
  )
}
