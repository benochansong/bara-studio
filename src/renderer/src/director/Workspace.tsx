import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { GraphicLink } from '../graphics/Workspace'
import { CameraLink } from '../cinematic/Workspace'
import { useState } from 'react'
import { PanelLeft, PanelRight, Clapperboard } from 'lucide-react'
import { useLabel } from '../components/engine/state'
import { styles } from '../../../shared/director/model'
import { setStyle } from '../../../shared/director/presets'
import { useSession } from './session'
import { useText } from './labels'
import { SettingsForm } from './Profiles'
import { Monitor, Graph } from './Monitor'
import { History, Quality, Review, Inspector } from './Inspector'
import { Transport } from '../preview/transport'
import './director.css'
export function Director() {
  const uiText55 = useLocaleText()

  const s = useSession(),
    { p, x, d, v, offline, stale, message, live, available, safe, busy } = s,
    c = v.config,
    l = useLabel(),
    word = useText(),
    [index, set] = useState(0),
    [left, a] = useState('Scenes'),
    [right, b] = useState('Advice'),
    [scope, filter] = useState('All'),
    [width, w] = useState(23),
    [side, h] = useState(27),
    [clock] = useState(() => new Transport('program')),
    i = Math.max(0, Math.min(index, x.rows.length - 1)),
    r = x.rows[i],
    list = available.filter(
      (q) =>
        scope === 'All' ||
        scope === q.gate ||
        (scope === 'Scene' && q.scene === r?.id) ||
        (scope === 'Chapter' && x.rows.find((o) => o.id === q.scene)?.chapter === r?.chapter) ||
        (scope === 'Approved' && v.approved.includes(q.id))
    ),
    approved = available.filter((q) => v.approved.includes(q.id)),
    canApply =
      live &&
      c.mode !== 'Advisor' &&
      (c.mode === 'Automatic' || live.ids.every((id) => v.approved.includes(id))),
    chapters = Array.from(new Map(x.rows.map((o) => [o.chapter, o.chapterName]))),
    [page, seek] = useState(0),
    offset = Math.min(page * 50, Math.floor(Math.max(0, x.rows.length - 1) / 50) * 50)
  function select(n: number, frame?: number) {
    if (n >= 0) {
      set(n)
      seek(Math.floor(n / 50))
    }
    clock.loop('off')
    clock.seek(frame ?? x.rows[n]?.start ?? 0)
  }
  const props = { s, i, select },
    mode = c.mode === 'Assisted',
    tools = ['Advice', 'Review', 'Quality', 'History']
  return (
    <div
      className="dir"
      data-testid="director"
      style={{ gridTemplateColumns: (left ? width : 0) + '% minmax(300px,1fr) ' + (right ? side : 0) + '%' }}
    >
      <div className="dir-head dir-row">
        <CameraLink id={r?.media[0]?.c.id} version={v} />
        <GraphicLink id={r?.media[0]?.c.id} />
        <button title={l(...ui55.common.uiScenes)} onClick={() => a(left ? '' : 'Scenes')}>
          <PanelLeft />
        </button>
        <button
          data-testid="dir-refresh"
          onClick={() => safe(() => s.rebuild(stale ? s.impact : x.rows.map((r) => r.id)))}
        >
          {stale ? l(...ui55.director.uiRebuildChanged) : l(...ui55.common.uiAnalyze)}
        </button>
        <select data-testid="dir-scope" value={scope} onChange={(e) => filter(e.target.value)}>
          {[
            'All',
            'Scene',
            'Chapter',
            'camera',
            'transition',
            'graphics',
            'subtitle',
            'music',
            'replace',
            'Approved'
          ].map((k) => (
            <option key={k} value={k}>
              {word(k)}
            </option>
          ))}
        </select>
        <button
          disabled={stale || !list.length || busy}
          data-testid="dir-preview"
          onClick={() => safe(() => s.show(list))}
        >
          {l(...ui55.common.uiPreview)} · {list.length}
        </button>
        {!mode && c.mode !== 'Advisor' && (
          <button
            data-testid="dir-approve"
            disabled={stale || !list.length}
            onClick={() => safe(() => s.review(list, 'Approved'))}
          >
            {l(...ui55.common.uiApproveSelection)}
          </button>
        )}
        <button
          data-testid="dir-approved"
          disabled={stale || !approved.length}
          onClick={() => safe(() => s.show(approved))}
        >
          {l(...ui55.director.uiPreviewApproved)} · {approved.length}
        </button>
        <button
          className="primary"
          data-testid="dir-apply"
          disabled={!canApply || busy}
          onClick={() => safe(() => s.apply())}
        >
          {l(...ui55.director.uiApplyPreview)} {live?.ids.length}
        </button>
        <button disabled={!canApply || busy} onClick={() => safe(() => s.apply(true))}>
          {l(...ui55.common.uiNewSequence)}
        </button>
        <button data-testid="dir-save" disabled={stale || !v.name.trim()} onClick={() => safe(s.store)}>
          {l(...ui55.director.uiSavePlan)}
        </button>
        <button title={l(...ui55.common.uiInspector)} onClick={() => b(right ? '' : 'Advice')}>
          <PanelRight />
        </button>
      </div>
      {left && (
        <div className="dir-panel dir-left">
          <div className="dir-row">
            {['Scenes', 'Settings'].map((k) => (
              <button key={k} aria-pressed={left === k} onClick={() => a(k)}>
                {word(k)}
              </button>
            ))}
            <input
              title={l(...ui55.common.uiWidth)}
              type="range"
              min={16}
              max={32}
              value={width}
              onChange={(e) => w(+e.target.value)}
            />
          </div>
          <h3>{x.topic}</h3>
          <small>
            {word(d.purpose)} · {word(d.scenes[0]?.analysis.audience || 'General')} · {x.frames} f{' '}
            {x.frames === 0 && l(...ui55.director.uiScriptEstimate)}
          </small>
          <select
            data-testid="dir-style"
            value={c.style}
            onChange={(e) => s.change(setStyle(c, e.target.value as typeof c.style))}
          >
            {styles.map((k) => (
              <option key={k} value={k}>
                {word(k)}
              </option>
            ))}
          </select>
          <div className="dir-row">
            <span>{l(...ui55.director.uiAlternatives)}</span>
            {['B', 'C', 'D'].map((k, j) => (
              <button
                key={k}
                data-testid={'dir-' + k}
                title={word(styles[[0, 1, 9][j]])}
                aria-pressed={v.name === k}
                onClick={() => s.change(setStyle(c, styles[[0, 1, 9][j]]), k)}
              >
                {k}
              </button>
            ))}
          </div>
          {left === 'Settings' ? (
            <SettingsForm c={c} change={s.change} channel={x.w?.settings.profile ?? x.prod?.channel ?? ''} />
          ) : (
            <>
              <details>
                <summary>
                  {l(...ui55.director.uiOpeningOptions)} · {c.opening}s
                </summary>
                {d.opening.map((o, i) => (
                  <button
                    key={o.type}
                    className="dir-item"
                    onClick={() => {
                      select(0)
                      s.change({
                        ...c,
                        tune: {
                          ...c.tune,
                          ...Object.fromEntries(
                            x.rows
                              .filter((r) => r.start < x.fps * c.opening && !r.protect && !c.tune[r.id]?.lock)
                              .map((r) => [
                                r.id,
                                { ...c.tune[r.id], style: styles[[0, 1, 10][i]], important: true }
                              ])
                          )
                        }
                      })
                    }}
                  >
                    {word(o.type)} · {o.subject}
                  </button>
                ))}
              </details>
              <select
                value={r?.chapter ?? ''}
                onChange={(e) => select(x.rows.findIndex((r) => r.chapter === e.target.value))}
              >
                {chapters.map(([id, k], j) => (
                  <option key={id} value={id}>
                    {j + 1} · {k}
                  </option>
                ))}
              </select>
              <div className="dir-row">
                <button
                  disabled={!r}
                  onClick={() =>
                    safe(() => s.rebuild(x.rows.filter((p) => p.chapter === r.chapter).map((p) => p.id)))
                  }
                >
                  {l(...ui55.director.uiRebuildChapter)}
                </button>
                <button aria-label={uiText55('aPrevious')} disabled={!offset} onClick={() => seek(page - 1)}>
                  ←
                </button>
                {offset / 50 + 1}
                <button
                  aria-label={uiText55('aNext')}
                  disabled={offset + 50 >= x.rows.length}
                  onClick={() => seek(page + 1)}
                >
                  →
                </button>
              </div>
              {d.scenes.slice(offset, offset + 50).map((o) => (
                <button
                  key={o.id}
                  data-testid={'dir-scene-' + o.index}
                  className="dir-item"
                  aria-pressed={o.index === i}
                  onClick={() => select(o.index)}
                >
                  <small>
                    {o.locked ? '▣ ' : ''}
                    {o.index + 1} · {word(o.analysis.role)} · {(o.start / x.fps).toFixed(1)}s
                  </small>
                  <span>{x.rows[o.index].script || x.rows[o.index].media[0]?.c.name || '—'}</span>
                </button>
              ))}
            </>
          )}
        </div>
      )}
      <main className="dir-center">
        <div className="dir-row dir-meta">
          <Clapperboard />
          <b>{v.name}</b>
          {d.scenes.length} {word('Scenes')} · Ø {d.mean.toFixed(1)}s · {d.cutRate.toFixed(1)}{' '}
          {l(...ui55.director.uiCutsMin)} · {d.seconds.toFixed(1)}s
        </div>
        <Monitor {...{ p, offline, clock, d, index: i, select, after: live?.after }} />
        <Graph {...{ d, clock, index: i, select }} />
      </main>
      {right && (
        <div className="dir-panel dir-right">
          <div className="dir-row">
            {tools.map((k) => (
              <button key={k} data-testid={'dir-tab-' + k} aria-pressed={right === k} onClick={() => b(k)}>
                {word(k)}
              </button>
            ))}
            <input
              title={l(...ui55.common.uiWidth)}
              type="range"
              min={20}
              max={36}
              value={side}
              onChange={(e) => h(+e.target.value)}
            />
          </div>
          {right === 'Quality' ? (
            <Quality {...props} />
          ) : right === 'History' ? (
            <History {...props} />
          ) : right === 'Review' ? (
            <Review
              {...props}
              select={(i) => {
                select(i)
                b('Advice')
              }}
            />
          ) : (
            <Inspector {...props} key={r?.id} />
          )}
        </div>
      )}
      <div className="dir-foot dir-row">
        <span>
          {word(c.mode)} ·{' '}
          {d.scenes.some((r) => r.model) ? l(...ui55.director.uiRulesModel) : l(...ui55.director.uiRules0)} ·{' '}
          {d.actions.length} {l(...ui55.director.uiDecisions)}
        </span>
        <b role="status" data-testid="dir-status">
          {stale
            ? l(...ui55.director.uiNeedsRebuild) + ' · ' + s.impact.length
            : live
              ? l(...ui55.director.uiPreviewAvailable) + ' · ' + live.ids.length
              : message || l(...ui55.director.uiReadyForReview)}
        </b>
        <span>
          {c.mode === 'Advisor'
            ? l(...ui55.director.uiReviewOnly)
            : c.mode === 'Automatic'
              ? l(...ui55.director.uiPreviewApplyAllowedScope)
              : l(...ui55.director.uiApprovePreviewApply)}
        </span>
      </div>
    </div>
  )
}
