import { ui55 } from '../i18n/labels'
import { useState, useEffect, useRef } from 'react'
import {
  active,
  sequenceSettings,
  contentLength,
  type Project,
  type MediaAsset
} from '../../../shared/project'
import { clock } from '../../../shared/shorts/schema'
import { PreviewEngine } from '../preview/engine'
import { Transport } from '../preview/transport'
import { CanvasRenderer } from '../preview/render'
import { SequenceProvider, SourceProvider } from '../preview/provider'
import type { Studio } from './session'
function Film({
  p,
  m,
  t,
  s,
  safe = false
}: {
  p: Project
  m?: MediaAsset
  t: Transport
  s: Studio
  safe?: boolean
}) {
  const { l, offline } = s,
    fmt = sequenceSettings(p),
    r = fmt.frameRate,
    n = m ? Math.round(((m.metadata.duration || s.o.duration) * r.num) / r.den) : contentLength(active(p))
  const canvas = useRef<HTMLCanvasElement>(null),
    host = useRef<HTMLDivElement>(null)
  const w = m?.metadata.width || fmt.width,
    h = m?.metadata.height || fmt.height,
    plan = active(p).shorts
  const frame = t.use((v) => v.frame),
    playing = t.use((v) => v.playing),
    warn = t.use((v) => v.phase === 'error'),
    loop = t.use((v) => v.loop)
  const o = plan?.request.options ?? s.look,
    [left, top, right, bottom] = o.safe
  const original = t.id === 'source'
  useEffect(() => {
    if (!n) return
    t.configure(m ?? null, n, r, w, h, true)
    const engine = new PreviewEngine(
      t,
      m ? new SourceProvider(m) : new SequenceProvider(p),
      new CanvasRenderer(canvas.current!),
      host.current!,
      new Set(offline),
      fmt
    )
    return () => {
      t.pause()
      engine.dispose()
    }
  }, [t, p, m, offline, n, r, w, h, fmt])
  return (
    <div className="ss-film">
      <div className="ss-canvas">
        {n > 0 ? (
          <div style={{ aspectRatio: w + '/' + h, width: 'min(100cqw, ' + (100 * w) / h + 'cqh)' }}>
            <canvas ref={canvas} data-testid={original ? 'ss-before' : 'ss-player'} />
            {safe && (
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                aria-hidden
                strokeWidth=".35"
                fill="none"
                stroke="#50e5d8"
              >
                {!original && (
                  <rect
                    x={left * 100}
                    y={top * 100}
                    width={Math.max(0, 1 - left - right) * 100}
                    height={Math.max(0, 1 - top - bottom) * 100}
                    strokeDasharray="1"
                  />
                )}
                {original &&
                  o.regions.map((b, i) => (
                    <rect
                      key={i}
                      x={(b.x - b.w / 2) * 100}
                      y={(b.y - b.h / 2) * 100}
                      width={b.w * 100}
                      height={b.h * 100}
                    />
                  ))}
              </svg>
            )}
          </div>
        ) : (
          <span>{l(...ui55.shorts.uiNoSourceFrames)}</span>
        )}
        <div hidden ref={host} />
      </div>
      {n > 0 && (
        <>
          <input
            aria-label={l(...ui55.common.uiFrame)}
            type="range"
            min={0}
            max={Math.max(0, n - 1)}
            value={frame}
            onChange={(e) => t.seek(+e.target.value)}
          />
          <div className="ss-row">
            <button onClick={() => t.toggle()}>
              {playing ? l(...ui55.shorts.uiPause) : l(...ui55.shorts.uiPlay)}
            </button>
            <button aria-pressed={loop !== 'off'} onClick={() => t.loop(loop === 'off' ? 'entire' : 'off')}>
              {l(...ui55.common.uiLoop)}
            </button>
            <small>{warn ? l(...ui55.common.uiPreviewError) : frame + 1 + ' / ' + n}</small>
          </div>
        </>
      )}
    </div>
  )
}
export function Monitor({ s }: { s: Studio }) {
  const { l, p, preview, c, a } = s,
    q = preview?.q
  const [after] = useState(() => new Transport('program')),
    [before] = useState(() => new Transport('source'))
  const [compare, show] = useState(false),
    [safe, guide] = useState(true),
    [full, expand] = useState(false)
  const start = c?.segments[0].from ?? 0
  const source = p.mediaAssets.find((m) => m.id === s.o.asset)
  const plan = q && active(q).shorts
  const frame = after.use((v) => v.frame),
    orig = plan ? clock(plan, frame) : null
  const n = q ? contentLength(active(q)) : 0
  useEffect(() => {
    if (compare || !q) before.seek(start)
  }, [start, before, q, compare, source])
  useEffect(() => {
    if (q) after.seek(Math.min(n - 1, Math.round(n * 0.032)))
  }, [after, q, n])
  return (
    <section className={'ss-center' + (full ? ' ss-max' : '')}>
      <div className="ss-row">
        <strong>{q ? q.settings.width + ' × ' + q.settings.height : l(...ui55.common.uiOriginal)}</strong>
        {q && (
          <button aria-pressed={compare} onClick={() => show(!compare)}>
            {l(...ui55.shorts.uiCompare)}
          </button>
        )}
        <button aria-pressed={safe} onClick={() => guide(!safe)}>
          {l(...ui55.shorts.uiGuides)}
        </button>
        <button onClick={() => expand(!full)}>
          {full ? l(...ui55.common.uiRestore) : l(...ui55.common.uiFullScreen)}
        </button>
      </div>
      <div className="ss-films">
        {(compare || !q) && <Film t={before} s={s} p={p} m={source} safe={safe} />}
        {q && <Film t={after} s={s} p={q} safe={safe} />}
      </div>
      {q && plan ? (
        <>
          <div className="ss-row">
            <button
              disabled={orig === null}
              onClick={() => {
                show(true)
                before.seek(orig!)
              }}
            >
              {l(...ui55.shorts.uiSourceFrame)} · {orig ?? '—'}
            </button>
            <small>
              {a.fps.toFixed(2)} fps → {plan.request.options.fps} fps
            </small>
          </div>
          <div className="ss-rail">
            {plan.mapping.map((x) => (
              <button
                key={x.start}
                title={x.start + ' → ' + x.end}
                style={{ flex: x.end - x.start }}
                aria-pressed={x.start <= frame && x.end > frame}
                onClick={() => after.seek(x.start)}
              >
                {x.from ?? '+'}
              </button>
            ))}
          </div>
          {active(q)
            .tracks.filter((v) => v.clips.length)
            .map((t) => (
              <div className="ss-lane" key={t.id}>
                {t.id}
                {t.clips.map((x) => (
                  <i
                    key={x.id}
                    style={{
                      left: (100 * x.startFrame) / n + '%',
                      width: (100 * x.durationFrames) / n + '%'
                    }}
                  />
                ))}
              </div>
            ))}
          {active(q).captions?.tracks.map((t) => (
            <div key={t.id} className="ss-lane ss-cue">
              {t.id}
              {t.cues.map((x) => (
                <i
                  key={x.id}
                  style={{
                    left: (x.startFrame * 100) / n + '%',
                    width: ((x.endFrame - x.startFrame) * 100) / n + '%'
                  }}
                />
              ))}
            </div>
          ))}
        </>
      ) : (
        <p>{l(...ui55.shorts.uiAnalyzeTheSourceOrFindCandidates)}</p>
      )}
    </section>
  )
}
