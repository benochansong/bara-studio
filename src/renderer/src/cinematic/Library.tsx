import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { Star } from 'lucide-react'
import { routes } from '../../../shared/cinematic/catalog'
import { cameraStyle } from '../../../shared/color/files'
import { z } from 'zod'
import type { Session } from './session'
import { Pick } from './Controls'
import { assetUrl } from '../../../shared/media'
type Style = z.infer<typeof cameraStyle>
const local = z.object({
  fav: z.array(z.number().int().min(0).max(49)),
  recent: z.array(z.number().int().min(0).max(49)),
  styles: z.array(cameraStyle).max(60)
})
function read() {
  try {
    return local.parse(JSON.parse(localStorage.getItem('bara.camera42') ?? ''))
  } catch {
    return { fav: [] as number[], recent: [] as number[], styles: [] as Style[] }
  }
}
export function Library({ s }: { s: Session }) {
  const uiText55 = useLocaleText()

  const { l, k, change, dir } = s,
    [lib, save] = useState(read),
    [group, show] = useState(0),
    [name, title] = useState(''),
    [tab, select] = useState(0)
  const state = (p: Partial<typeof lib>) =>
    s.safe(() => {
      const next = local.parse({ ...lib, ...p })
      localStorage.setItem('bara.camera42', JSON.stringify(next))
      save(next)
    })
  const items =
    group === 5
      ? lib.fav.map((i) => routes[i])
      : group === 6
        ? lib.recent.map((i) => routes[i])
        : routes.filter((v) => v.category === group)
  function store(next: Style) {
    state({ styles: [next, ...lib.styles.filter((v) => v.name !== next.name)] })
    title(next.name)
    show(7)
  }
  async function load() {
    const reply = await window.studio?.colorFile({ op: 'openCamera' })
    if (reply?.error) throw Error()
    if (reply?.style) store(reply.style)
  }
  const current = { name: name.trim(), settings: k, route: dir?.route ?? 0 }
  return (
    <aside className="cc-left">
      <div className="cc-bar cc-tabs">
        <button aria-pressed={!tab} onClick={() => select(0)}>
          {l(...ui55.cinematic.uiCameraLibrary)}
        </button>
        <button data-testid="cc-review" aria-pressed={!!tab} onClick={() => select(1)}>
          {l(...ui55.common.uiReview)} · {s.a.rows.length}
        </button>
      </div>
      {tab ? (
        <Review s={s} />
      ) : (
        <>
          <select value={group} onChange={(e) => show(+e.target.value)} data-testid="cc-group">
            {[
              'Basic',
              'Cinematic',
              'Documentary',
              'Dynamic',
              'Emotional',
              'Favorites',
              'Recent',
              'Custom'
            ].map((x, i) => (
              <option value={i} key={i}>
                {l(x, ['기본', '시네마틱', '다큐멘터리', '역동적', '감성', '즐겨찾기', '최근', '사용자'][i])}
              </option>
            ))}
          </select>
          <div className="cc-list">
            {items.map((v) => {
              const fav = lib.fav.includes(v.id)
              return (
                <div className="cc-card" key={v.id}>
                  <button
                    disabled={s.locked}
                    data-testid={'cc-route-' + v.id}
                    aria-pressed={dir?.route === v.id}
                    onClick={() => {
                      change({}, s.subjects, v.id)
                      state({ recent: [v.id, ...lib.recent.filter((i) => i !== v.id)].slice(0, 10) })
                    }}
                  >
                    <svg viewBox="0 0 100 42">
                      <path d="M0 21h100 M50 0v42" stroke="#3c4250" fill="none" />
                      <polyline
                        fill="none"
                        stroke="#8cb8ff"
                        strokeWidth="1.8"
                        points={v.path.map(([t, x, y, z]) => 8 + t * 84 + x + ',' + (33 - z - y)).join(' ')}
                      />
                      <circle r="3" fill="#fff">
                        <animate
                          attributeName="cx"
                          values={v.path.map(([t, x]) => 8 + t * 84 + x).join(';')}
                          keyTimes={v.path.map((a) => a[0]).join(';')}
                          dur="3s"
                          repeatCount="indefinite"
                        />
                        <animate
                          attributeName="cy"
                          values={v.path.map(([, , y, z]) => 33 - z - y).join(';')}
                          keyTimes={v.path.map((a) => a[0]).join(';')}
                          dur="3s"
                          repeatCount="indefinite"
                        />
                      </circle>
                    </svg>
                    <b>{l(v.en, v.ko)}</b>
                    <span>
                      {v.seconds}s · {Math.round(v.range[1] * 100)}%
                    </span>
                  </button>
                  <button
                    title={l(...ui55.common.uiFavorite)}
                    aria-pressed={fav}
                    onClick={() =>
                      state({ fav: fav ? lib.fav.filter((i) => i !== v.id) : [...lib.fav, v.id] })
                    }
                  >
                    <Star />
                  </button>
                </div>
              )
            })}
          </div>
          {group === 7 &&
            lib.styles.map((v) => (
              <div key={v.name} className="cc-bar">
                <button
                  disabled={s.locked}
                  onClick={() => {
                    title(v.name)
                    change(v.settings, s.subjects, v.route)
                  }}
                >
                  {v.name}
                </button>
                <button
                  disabled={!name.trim() || lib.styles.some((y) => y.name === name.trim())}
                  onClick={() =>
                    state({ styles: lib.styles.map((y) => (y === v ? { ...v, name: name.trim() } : y)) })
                  }
                >
                  {l(...ui55.common.uiRename)}
                </button>
                <button
                  aria-label={uiText55('aRemove')}
                  onClick={() => state({ styles: lib.styles.filter((y) => y !== v) })}
                >
                  ×
                </button>
              </div>
            ))}
          <div className="cc-bar">
            <input
              value={name}
              maxLength={64}
              onChange={(e) => title(e.target.value)}
              placeholder={l(...ui55.cinematic.uiStyleName)}
            />
            <button disabled={!name.trim() || !dir} onClick={() => store(current)}>
              {l(...ui55.common.uiSavePreset)}
            </button>
            <button onClick={() => s.safe(load)}>{l(...ui55.common.uiImport)}</button>
            <button
              disabled={!name.trim() || !dir}
              onClick={() =>
                s.safe(async () => {
                  const result = await window.studio?.colorFile({ op: 'saveCamera', style: current })
                  if (result?.error) throw Error()
                  if (result?.saved) s.tell(l(...ui55.cinematic.uiStyleSaved))
                })
              }
            >
              {l(...ui55.common.uiExport)}
            </button>
          </div>
          <p>{l(...ui55.cinematic.ui2dCameraPathsSavedStylesInclude)}</p>
        </>
      )}
    </aside>
  )
}
function Review({ s }: { s: Session }) {
  const { a, plans, l, filter } = s
  return (
    <>
      <Pick
        label=""
        list={['All', 'Approved', 'Rejected', 'Pending', 'Low', 'Warning', 'Locked', 'Missing']}
        ko="전체|승인|거부|대기|낮은 신뢰도|경고|잠금|누락"
        value={filter}
        on={s.filterBy}
      />
      {a.rows.map((r) => {
        const q = plans.get(r.c.id),
          d = q?.camera.direction,
          locked = r.locked || r.protected || q?.camera.locked,
          warning = q?.warnings.some((w) => w.severity !== 'Info')
        const state = r.missing
          ? 'Missing'
          : locked
            ? 'Locked'
            : (q?.status ?? s.entries[r.c.id] ?? 'Pending')
        if (
          filter !== 'All' &&
          filter !== state &&
          !(filter === 'Low' && (d?.confidence ?? 1) < 0.5) &&
          !(filter === 'Warning' && warning)
        )
          return null
        const v = d && routes[d.route],
          text: Record<string, string> = {
            Missing: '누락',
            Locked: '보호',
            Approved: '승인',
            Rejected: '거부',
            Pending: '대기',
            Failed: '실패',
            Applied: '적용',
            Cancelled: '취소',
            Ready: '준비',
            Generating: '생성',
            Validating: '검사',
            Analyzing: '분석'
          }
        return (
          <button
            key={r.c.id}
            className="cc-scene"
            onClick={() => s.select(r.index)}
            aria-pressed={s.index === r.index}
          >
            {r.m?.type === 'image' && !r.missing && (
              <img loading="lazy" src={assetUrl(r.m.id, r.m.thumbnailKey)} alt="" />
            )}
            <strong>
              {r.index + 1} · {(r.c.durationFrames / a.fps).toFixed(1)}s · {l(state, text[state] ?? '')}
            </strong>
            <span>
              {r.c.camera ? l(...ui55.cinematic.uiCamera) : l(...ui55.cinematic.uiStill)} →{' '}
              {v ? l(v.en, v.ko) : r.c.name}
            </span>
            {d && (
              <span>
                {d.subjects.length} · {Math.round(100 * d.confidence)}% · {Math.round(d.settings.intensity)}%
                · {warning ? '⚠' : '✓'}
              </span>
            )}
          </button>
        )
      })}
    </>
  )
}
