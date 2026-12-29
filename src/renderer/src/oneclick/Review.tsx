import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useEffect, useMemo, useRef, useState } from 'react'
import { active, sequenceSettings, contentLength, type Project } from '../../../shared/project'
import { type Shot } from '../../../shared/oneclick/model'
import { gate } from '../../../shared/oneclick/gate'
import { planShots } from '../../../shared/oneclick/plan'
import { labels } from '../../../shared/production/model'
import { assetUrl } from '../../../shared/media'
import { PreviewEngine } from '../preview/engine'
import { Transport } from '../preview/transport'
import { CanvasRenderer } from '../preview/render'
import { SequenceProvider } from '../preview/provider'
import { label } from './labels'
import type { Studio } from './session'
function Player({ p, scene, s }: { p: Project; scene: Shot; s: Studio }) {
  const [t] = useState(() => new Transport('program')),
    canvas = useRef<HTMLCanvasElement>(null),
    host = useRef<HTMLDivElement>(null)
  const frame = t.use((v) => v.frame),
    playing = t.use((v) => v.playing),
    warn = t.use((v) => v.phase === 'error')
  const n = contentLength(active(p)),
    fmt = sequenceSettings(p)
  useEffect(() => {
    t.configure(null, n, fmt.frameRate, fmt.width, fmt.height, true)
    // A recovered receipt may belong to another session. Never request unregistered assets.
    const registered = new Set(s.p.mediaAssets.map((a) => a.id))
    const unavailable = p.mediaAssets.filter((a) => !registered.has(a.id)).map((a) => a.id)
    const engine = new PreviewEngine(
      t,
      new SequenceProvider(p),
      new CanvasRenderer(canvas.current!),
      host.current!,
      new Set([...s.offline, ...unavailable]),
      fmt
    )
    return () => {
      t.pause()
      engine.dispose()
    }
  }, [p, s.p.mediaAssets, s.offline, t, n, fmt])
  useEffect(() => t.seek(scene.start + Math.floor(0.45 * scene.frames)), [scene, t])
  return (
    <>
      <div className="oc-film">
        <canvas data-testid="oc-player" ref={canvas} />
        <div hidden ref={host} />
      </div>
      <div className="oc-row">
        <button onClick={() => t.toggle()}>{playing ? s.l('Pause', '일시정지') : s.l('Play', '재생')}</button>
        <input
          aria-label={s.l('Frame', '프레임')}
          className="oc-grow"
          type="range"
          min={0}
          max={n - 1}
          value={frame}
          onChange={(e) => t.seek(+e.target.value)}
        />
        {frame + 1} / {n}
      </div>
      {warn && (
        <p>
          {s.l('Preview unavailable. Check the media.', '미리보기를 불러올 수 없습니다. 자료를 확인하세요.')}
        </p>
      )}
    </>
  )
}
function Scene({ s, shots, x }: { s: Studio; shots: Shot[]; x: Shot }) {
  const uiText55 = useLocaleText()

  const { r, p, l, index: i, settings, jump, busy } = s
  const [text, edit] = useState(x.script),
    [caption, sub] = useState(x.caption),
    [image, replace] = useState(x.media)
  function commit(op: string) {
    const list = shots.map((a) => ({ ...a }))
    const line = list[i]
    if (op === 'lock') line.locked = !line.locked
    else if (line.locked) return
    else if (op === 'up' || op === 'down') {
      const j = i + (op === 'up' ? -1 : 1)
      if (!list[j] || list[j].locked) return
      list[i] = list[j]
      list[j] = line
      jump(j)
    } else if (op === 'add') list.splice(i + 1, 0, { ...line, locked: false })
    else if (op === 'remove') {
      list.splice(i, 1)
      jump(Math.max(0, i - 1))
    } else if (op === 'merge') {
      if (list[i + 1]?.locked || !list[i + 1]) return
      line.script += ' ' + list[i + 1].script
      line.caption = line.script
      list.splice(i + 1, 1)
    } else if (op === 'split') {
      const loc = text.indexOf(' ', Math.floor(text.length / 3))
      if (loc <= 0 || loc === text.length - 1) return s.error('script')
      line.caption = line.script = text.slice(0, loc)
      list.splice(i + 1, 0, { ...line, script: text.slice(loc + 1), caption: text.slice(loc + 1) })
    } else {
      line.script = text
      line.caption = caption === x.script ? text : caption
      line.media = image
    }
    settings(
      {
        script: list.map((a) => a.script).join('\n'),
        original: r.original || r.script,
        overrides: list.map((v, index) => ({ index, caption: v.caption, image: v.media, locked: v.locked }))
      },
      true
    )
  }
  return (
    <fieldset disabled={busy || r.inputType === 'Existing' || r.inputType === 'Ranking'}>
      <label>
        {l(...ui55.common.uiNarrationScript)}
        <textarea
          data-testid="oc-line"
          rows={3}
          disabled={x.locked}
          value={text}
          onChange={(e) => edit(e.target.value)}
        />
      </label>
      <label>
        {l(...ui55.common.uiCaption)}
        <input value={caption} disabled={x.locked} onChange={(e) => sub(e.target.value)} />
      </label>
      {!!x.choices.length && (
        <label>
          {l(...ui55.oneclick.uiVisualSource)}
          <select value={image} disabled={x.locked} onChange={(e) => replace(e.target.value)}>
            {[...new Set([x.media, ...x.choices])].filter(Boolean).map((id) => (
              <option key={id} value={id}>
                {p.mediaAssets.find((m) => m.id === id)?.name ?? id}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="oc-row">
        <button data-testid="oc-change" disabled={x.locked || !text.trim()} onClick={() => commit('edit')}>
          {l(...ui55.oneclick.uiUpdateScene)}
        </button>
        <button onClick={() => commit('lock')}>
          {x.locked ? l(...ui55.common.uiUnlock) : l(...ui55.common.uiLock)}
        </button>
        {!x.locked && (
          <>
            <button aria-label={uiText55('aUp')} disabled={!i} onClick={() => commit('up')}>
              ↑
            </button>
            <button
              aria-label={uiText55('aDown')}
              disabled={i === shots.length - 1}
              onClick={() => commit('down')}
            >
              ↓
            </button>
            <button onClick={() => commit('add')}>{l(...ui55.common.uiDuplicate)}</button>
            <button onClick={() => commit('split')}>{l(...ui55.common.uiSplit)}</button>
            <button disabled={i === shots.length - 1} onClick={() => commit('merge')}>
              {l(...ui55.oneclick.uiMerge)}
            </button>
            <button disabled={shots.length < 2} onClick={() => commit('remove')}>
              {l(...ui55.common.uiDelete)}
            </button>
          </>
        )}
      </div>
    </fieldset>
  )
}
export function Review({ s }: { s: Studio }) {
  const uiText55 = useLocaleText()

  const { draft, r, p, offline, l, index, jump } = s
  const shots = useMemo(() => {
    try {
      return draft?.ai?.production?.creator?.scenes ?? planShots(p, r, offline)
    } catch {
      return []
    }
  }, [draft, p, r, offline])
  const report = useMemo(() => draft && gate(draft, offline), [draft, offline])
  const x = shots[index] ?? shots[0],
    plan = draft?.ai?.production
  const pic = p.mediaAssets.find((a) => a.id === x?.media)
  if (!x) return <p>{l(...ui55.oneclick.uiGenerateADraftToSeeThe)}</p>
  return (
    <>
      <div className="oc-row">
        <b>
          {l(...ui55.common.uiStoryboard)} · {shots.length}
        </b>
        <span className="oc-grow" />
        <button disabled={s.busy || !s.previous.length} onClick={s.undo}>
          {l(...ui55.oneclick.uiRestorePreviousDraft)}
        </button>
      </div>
      {draft ? (
        <Player p={draft} scene={x} s={s} />
      ) : (
        <div className="oc-slate">
          {pic?.type === 'image' && (
            <img alt={uiText55('aPreview')} src={assetUrl(pic.id, pic.thumbnailKey)} />
          )}
          <strong>{x.heading}</strong>
          <small>{l(...ui55.oneclick.uiPlanningPreviewEstimatedTiming)}</small>
        </div>
      )}
      <div className="oc-strip">
        {shots.map((v, i) => (
          <button
            className={i === index ? 'on' : ''}
            key={v.id}
            data-testid="oc-shot"
            onClick={() => jump(i)}
          >
            <small>
              {v.locked ? '🔒 ' : ''}
              {String(i + 1).padStart(2, '0')} / {v.frames} f
            </small>
            {v.script || v.heading}
          </button>
        ))}
      </div>
      <Scene key={x.id} s={s} x={x} shots={shots} />
      {r.inputType === 'Ranking' && <p>{l(...ui55.oneclick.uiEditRankingsAndLockedScenesIn)}</p>}
      {report && (
        <>
          <h3>
            {l(...ui55.oneclick.uiQualityReport)} · {report.actual} f · {report.cues.length}{' '}
            {l(...ui55.oneclick.uiCaptions)}
          </h3>
          {report.findings.map((f) => (
            <button
              key={f.id}
              className="oc-line"
              onClick={() =>
                jump(
                  Math.max(
                    0,
                    shots.findIndex((x) => x.start <= f.at && x.start + x.frames > f.at)
                  )
                )
              }
            >
              {f.level === 'Blocked' ? '⛔' : '△'} {l(f.message[0], f.message[1])} × {f.count}
            </button>
          ))}
          <p>
            {r.source || l(...ui55.oneclick.uiSourceNotSpecified)} ·{' '}
            {l(...ui55.oneclick.uiCheckFactsAndMediaRightsBefore)}
          </p>
        </>
      )}
      {plan && (
        <details>
          <summary>{l(...ui55.oneclick.uiStageHistory)}</summary>
          {plan.stages.map((x) => (
            <div className="oc-row" key={x.id}>
              {l(...(labels[x.id - 1] as readonly [string, string]))}
              <span className="oc-grow" />
              {label(l, plan.creator!.skips.includes(x.id) ? 'Skipped' : x.status)}
            </div>
          ))}
        </details>
      )}
    </>
  )
}
