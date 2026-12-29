import { useT as useLocaleText } from '../i18n'
import { format as format55 } from '../i18n/runtime'
import { ui55 } from '../i18n/labels'
import { capabilities } from '../../../shared/imageGen/capabilities'
import { Motion } from './Motion'
import { motions } from '../../../shared/imageGen/motion'
import { useState } from 'react'
import { assetUrl } from '../../../shared/media'
import type { Result, Job } from '../../../shared/imageGen/model'
import { approve, stale } from '../../../shared/imageGen/plan'
import type { Shot } from '../../../shared/storyboard/model'
import { update as profile } from '../../../shared/visualPrompt/profiles'
import { useLabel } from '../components/engine/state'
import { useProjectStore } from '../stores/editor'
import { openAI } from '../ai/state'
import { set as visual } from '../visualPrompt/state'
import { send } from '../storyboard/state'
import { source } from './Controls'
import { ui, set, project, data, safe, save, update, ask, toggle, rows, select } from './state'
import { Pick, word, msg } from './ui'
export function view(r: Result) {
  set({ chosen: r.id, tab: 'Gallery', error: '', full: false })
}
function regen(j: Job, r: Result) {
  select(rows().find((v) => v.h.id === j.shot))
  set({
    p: { ...j.settings, seed: -1 },
    parent: r.id,
    ref: j.ref,
    mask: j.mask,
    prompt: j.prompt,
    negative: j.negative,
    tab: 'Generate'
  })
}
export function Review({ r, j }: { r: Result; j: Job }) {
  const u = ui(),
    l = useLabel(),
    p = project(),
    off = useProjectStore((s) => s.offline),
    book = p.ai?.visualPrompts,
    lib = data(),
    [metadata, include] = useState(false),
    [motion, choose] = useState<Shot['motion']>(
      () => rows().find((x) => x.h.id === j.shot && x.h.asset === r.media)?.h.motion ?? 'Slow Zoom In'
    ),
    [swap, confirm] = useState(false),
    [who, whoSet] = useState(''),
    [route, mode] = useState<
      'Add Selection' | 'New Sequence' | 'Replace Generated' | 'Update Linked' | 'Replace Range'
    >('Add Selection')
  const v = rows().find((x) => x.h.id === j.shot),
    linked = v?.h.asset === r.media,
    changed = stale(p, j),
    file = p.mediaAssets.find((m) => m.id === r.media)
  const [frame, fit] = useState<'fit' | 'fill'>(r.frame ?? 'fill'),
    [focus, anchor] = useState<[number, number]>(linked ? [v.h.focus[0], v.h.focus[1]] : [0.5, 0.5])
  if (!file || off.includes(r.media)) return <p>{msg('reference')}</p>
  const old = v?.h.asset && v.h.asset !== r.media
  const profiles = book?.profiles.filter((x) => x.kind === 'Character') ?? []
  return (
    <>
      <div className="vp-bar">
        <b>
          {l(...ui55.common.uiScene)} {j.sceneNo + 1} · {word(r.status)}
        </b>
        <button onClick={() => set({ chosen: r.id, full: !u.full })}>{l(...ui55.common.uiFullScreen)}</button>
        <button onClick={() => safe(() => update(r.id, { star: !r.star }))}>{r.star ? '★' : '☆'}</button>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            aria-pressed={n <= r.rating}
            onClick={() => safe(() => update(r.id, { rating: n }))}
          >
            {n}
          </button>
        ))}
      </div>
      {v ? (
        <Motion r={r} motion={motion} frames={v.h.frames} fit={frame} focus={focus} />
      ) : (
        <img
          className="ig-hero"
          src={assetUrl(file.id, null)}
          alt={file.name}
          onDoubleClick={() => set({ chosen: r.id, full: true })}
        />
      )}
      <small>
        {j.sceneNo + 1}.{j.shotNo + 1} · {j.settings.model} · {r.width} × {r.height} ·{' '}
        {Math.round(r.bytes / 1024)} KiB · {(r.ms / 1000).toFixed(1)}s · {format55().dateTime(r.at)} · Seed{' '}
        {j.settings.seed}
      </small>
      <p>
        {r.flags
          .filter((x) => !r.repeat || !['similar', 'duplicate'].includes(x))
          .map(word)
          .join(' · ')}{' '}
        {changed && msg('stale')}
      </p>
      <div className="vp-bar">
        <button onClick={() => safe(() => update(r.id, { locked: !r.locked }))}>
          {r.locked ? l(...ui55.common.uiUnlock) : l(...ui55.imageGen.uiLockChoice)}
        </button>
        <button
          disabled={linked || r.locked}
          onClick={() =>
            safe(() => update(r.id, { status: r.status === 'Rejected' ? 'Review' : 'Rejected' }))
          }
        >
          {r.status === 'Rejected' ? l(...ui55.common.uiRestore) : l(...ui55.common.uiReject2)}
        </button>
        <button
          disabled={linked || r.locked}
          onClick={() => safe(() => update(r.id, { status: 'Regenerate' }))}
        >
          {l(...ui55.imageGen.uiFlagForRevision)}
        </button>
        <button onClick={() => regen(j, r)}>{l(...ui55.common.uiRegenerate2)}</button>
        {(['Variation', 'Inpaint', 'Outpaint', 'Resize', 'Upscale'] as const).map((k) => (
          <button
            key={k}
            disabled={k === 'Upscale' && !capabilities('ComfyUI', u.status).upscaling}
            onClick={() => {
              regen(j, r)
              source(file.id, k, r.id)
            }}
          >
            {word(k)}
          </button>
        ))}
      </div>
      {!v && !j.shot && (
        <button
          disabled={r.status === 'Rejected' || r.locked}
          onClick={() => safe(() => update(r.id, { status: 'Approved' }))}
        >
          {l(...ui55.imageGen.uiApproveAsset)}
        </button>
      )}
      {v && (
        <section>
          <div className="vp-bar">
            <button
              onClick={() => {
                visual({ shot: j.shot, tab: 'Edit' })
                openAI('visualPrompts')
              }}
            >
              {l(...ui55.imageGen.uiSourcePrompt)}
            </button>
            <Pick value={motion} items={motions} on={choose} />
            <Pick items={['fit', 'fill'] as const} value={frame} on={fit} />
            {[0, 1].map((i) => (
              <label key={i}>
                {i ? 'Y' : 'X'}
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={focus[i]}
                  onChange={(e) => anchor(i ? [focus[0], +e.target.value] : [+e.target.value, focus[1]])}
                />
              </label>
            ))}
            {old && (
              <label>
                <input type="checkbox" checked={swap} onChange={() => confirm(!swap)} />
                {l(...ui55.imageGen.uiReplaceShotSelection)}
              </label>
            )}
            <button
              data-testid="ig-approve"
              className="vp-primary"
              disabled={changed || !!(old && !swap) || r.status === 'Rejected'}
              onClick={() =>
                safe(() => {
                  save(approve(p, r.id, motion, swap, frame, focus))
                  confirm(false)
                })
              }
            >
              {linked ? l(...ui55.imageGen.uiUpdateMotion) : l(...ui55.imageGen.uiApproveAndLink)}
            </button>
          </div>
          {linked && (
            <div className="vp-bar">
              <Pick
                items={
                  [
                    'Add Selection',
                    'New Sequence',
                    'Replace Generated',
                    'Update Linked',
                    'Replace Range'
                  ] as const
                }
                value={route}
                on={mode}
              />
              <button
                data-testid="ig-send"
                onClick={() =>
                  safe(() => {
                    send({ mode: route, ids: route === 'New Sequence' ? undefined : [j.scene] })
                    openAI('storyboard')
                  })
                }
              >
                {l(...ui55.imageGen.uiPreviewTimelinePlan)}
              </button>
            </div>
          )}
        </section>
      )}
      <details>
        <summary>{l(...ui55.imageGen.uiCharacterAndStyleReview)}</summary>
        {book?.profiles
          .filter((x) => j.profiles.includes(x.id))
          .map((x) => (
            <p key={x.id}>
              {l(...x.name)} ·{' '}
              {Object.values(x.traits)
                .map((a) => l(...a))
                .join(', ')}
            </p>
          ))}
        <div className="vp-bar">
          {[
            'Hair',
            'Age',
            'Face',
            'Glasses',
            'Outfit',
            'Build',
            'Props',
            'Style',
            'Color',
            'Light',
            'Hands',
            'Framing',
            'Text'
          ].map((k) => (
            <button
              aria-pressed={r.checks.includes(k)}
              key={k}
              onClick={() => safe(() => update(r.id, { checks: toggle(r.checks, k) }))}
            >
              {word(k)}
            </button>
          ))}
        </div>
        <label>
          <input
            type="checkbox"
            checked={r.repeat}
            onChange={() => safe(() => update(r.id, { repeat: !r.repeat }))}
          />
          {l(...ui55.imageGen.uiIntentionalRepeat)}
        </label>
        <input
          placeholder={l(...ui55.imageGen.uiTagsSeparatedByCommas)}
          defaultValue={r.tags.join(', ')}
          onBlur={(e) =>
            safe(() =>
              update(r.id, {
                tags: e.target.value
                  .split(',')
                  .map((x) => x.trim())
                  .filter(Boolean)
              })
            )
          }
        />
        <textarea
          defaultValue={r.notes}
          maxLength={2048}
          placeholder={l(...ui55.imageGen.uiReviewAndUsageNotes)}
          onBlur={(e) => safe(() => update(r.id, { notes: e.target.value }))}
        />
        {book && (
          <>
            <select value={who} onChange={(e) => whoSet(e.target.value)}>
              <option value="">{l(...ui55.imageGen.uiStyleReference)}</option>
              {profiles.map((x) => (
                <option key={x.id} value={x.id}>
                  {l(...x.name)}
                </option>
              ))}
            </select>
            <button
              onClick={() =>
                safe(() => {
                  const a = profiles.find((x) => x.id === who),
                    refs = (a?.refs ?? book.config.refs)
                      .filter((x) => x.id !== r.media)
                      .map((x) => ({ ...x, primary: false }))
                  const visualPrompts = a
                    ? profile(book, {
                        ...a,
                        refs: [{ id: r.media, type: 'Character', primary: true }, ...refs]
                      })
                    : {
                        ...book,
                        config: {
                          ...book.config,
                          refs: [{ id: r.media, type: 'Style' as const, primary: true }, ...refs]
                        }
                      }
                  save({ ...p, ai: { ...p.ai!, visualPrompts } })
                })
              }
            >
              {l(...ui55.imageGen.uiUseAsPrimaryReference)}
            </button>
          </>
        )}
      </details>
      <details>
        <summary>{l(...ui55.imageGen.uiFileAndGenerationDetails)}</summary>
        <div className="vp-bar">
          <button onClick={() => safe(() => ask({ action: 'reveal', asset: file.id, metadata: false }))}>
            {l(...ui55.imageGen.uiShowInFolder)}
          </button>
          <label>
            <input type="checkbox" checked={metadata} onChange={() => include(!metadata)} />
            {l(...ui55.imageGen.uiIncludePromptSidecar)}
          </label>
          <button onClick={() => safe(() => ask({ action: 'export', asset: file.id, metadata, job: j }))}>
            {l(...ui55.imageGen.uiSaveACopy)}
          </button>
        </div>
        <pre>{JSON.stringify({ ...j, mask: undefined }, null, 2)}</pre>
      </details>
      <small>
        {lib.results.length} {l(...ui55.imageGen.uiCandidates)}
      </small>
    </>
  )
}
export function Gallery() {
  const uiText55 = useLocaleText()

  const u = ui(),
    l = useLabel(),
    lib = data(),
    [mode, viewMode] = useState('Grid'),
    [find, filter] = useState(''),
    [only, change] = useState(''),
    [limit, more] = useState(60),
    offline = useProjectStore((s) => s.offline),
    p = project()
  const by = new Map(lib.jobs.map((j) => [j.id, j])),
    list = lib.results
      .filter((r) => {
        const j = by.get(r.job)!
        return (
          (!only ||
            (only === '★'
              ? r.star
              : only === 'Shot'
                ? j.shot === u.shot
                : only === 'Chapter'
                  ? j.chapter === rows().find((v) => v.h.id === u.shot)?.s.chapter
                  : only === 'Missing'
                    ? offline.includes(r.media)
                    : only === 'Unused'
                      ? !p.sequences.some((s) =>
                          s.tracks.some((t) => t.clips.some((c) => 'assetId' in c && c.assetId === r.media))
                        )
                      : r.status === only)) &&
          [...r.tags, j.settings.model, j.prompt, ...j.profiles]
            .join(' ')
            .toLowerCase()
            .includes(find.toLowerCase())
        )
      })
      .reverse()
  const r = list.find((r) => r.id === u.chosen) ?? list.find((x) => x.status === 'Approved') ?? list[0]
  return (
    <>
      <div className="vp-bar">
        <Pick value={mode} items={['Grid', 'Large', 'List']} on={viewMode} />
        <select value={only} onChange={(e) => change(e.target.value)}>
          <option value="">{word('All')}</option>
          {['Approved', 'Rejected', 'Review', 'Regenerate', '★', 'Shot', 'Chapter', 'Missing', 'Unused'].map(
            (k) => (
              <option key={k} value={k}>
                {word(k)}
              </option>
            )
          )}
        </select>
        <input
          placeholder={l(...ui55.imageGen.uiModelTagOrPrompt)}
          value={find}
          onChange={(e) => filter(e.target.value)}
        />
        <button onClick={() => set({ tab: 'Compare' })}>
          {word('Compare')} · {u.compare.length}
        </button>
        <button
          onClick={() =>
            set({
              bulk: list
                .filter((x) => !offline.includes(x.media))
                .slice(0, 600)
                .map((x) => x.id)
            })
          }
        >
          {l(...ui55.imageGen.uiSelectFilteredForScalingMax600)}
        </button>
        {u.bulk.length > 0 && (
          <>
            <button onClick={() => set({ bulk: [] })}>
              {l(...ui55.imageGen.uiClear)} · {u.bulk.length}
            </button>
            {(['Resize', 'Upscale'] as const).map((tool) => (
              <button
                key={tool}
                disabled={tool === 'Upscale' && !capabilities('ComfyUI', u.status).upscaling}
                onClick={() => {
                  const first = lib.results.find((x) => u.bulk.includes(x.id))
                  if (first) source(first.media, tool, first.id)
                }}
              >
                {word(tool)} × {u.bulk.length}
              </button>
            ))}
          </>
        )}
      </div>
      <div className={'ig-thumbs ig-' + mode}>
        {list.slice(0, limit).map((x) => (
          <div key={x.id}>
            <button aria-pressed={r?.id === x.id} onClick={() => view(x)}>
              {!offline.includes(x.media) && p.mediaAssets.some((m) => m.id === x.media) && (
                <img alt={uiText55('aPreview')} loading="lazy" src={assetUrl(x.media, null)} />
              )}
              <span>
                {x.star ? '★ ' : ''}
                {by.get(x.job)!.sceneNo + 1}.{by.get(x.job)!.shotNo + 1} · {word(x.status)}
              </span>
            </button>
            <label>
              <input
                type="checkbox"
                checked={u.compare.includes(x.id)}
                onChange={() => set({ compare: toggle(u.compare, x.id).slice(-4) })}
              />
              {word('Compare')}
            </label>
            <label>
              <input
                type="checkbox"
                checked={u.bulk.includes(x.id)}
                onChange={() => set({ bulk: toggle(u.bulk, x.id).slice(-600) })}
              />
              {l(...ui55.imageGen.uiScale)}
            </label>
          </div>
        ))}
      </div>
      {list.length > limit && <button onClick={() => more(limit + 60)}>{l(...ui55.common.uiMore)}</button>}
      {r && <Review key={r.id} r={r} j={by.get(r.job)!} />}
    </>
  )
}
export function Compare() {
  const uiText55 = useLocaleText()

  const u = ui(),
    l = useLabel(),
    lib = data(),
    [mode, pick] = useState('Compare'),
    [x, slide] = useState(50),
    [zoom, scale] = useState(1)
  const list = u.compare.length ? lib.results.filter((r) => u.compare.includes(r.id)) : lib.results.slice(-2)
  const curr = list.at(-1),
    ref = lib.jobs.find((j) => j.id === curr?.job)?.ref
  return (
    <>
      <div className="vp-bar">
        <Pick items={['Compare', 'Slider', 'Overlay', 'Reference']} value={mode} on={pick} />
        <label>
          {l(...ui55.common.uiZoom)}
          <input
            type="range"
            min={1}
            max={5}
            step={0.1}
            value={zoom}
            onChange={(e) => scale(+e.target.value)}
          />
        </label>
        {mode !== 'Compare' && (
          <input type="range" min={0} max={100} value={x} onChange={(e) => slide(+e.target.value)} />
        )}
      </div>
      {mode === 'Compare' ? (
        <div className="vp-cols">
          {list.map((r, i) => (
            <div key={r.id}>
              <div className="ig-pane">
                <img
                  alt={uiText55('aPreview')}
                  style={{ transform: 'scale(' + zoom + ')' }}
                  src={assetUrl(r.media, null)}
                />
              </div>
              <button onClick={() => view(r)}>
                {l(...ui55.imageGen.uiChoose)} {'ABCD'[i]}
              </button>
            </div>
          ))}
        </div>
      ) : curr && (mode !== 'Reference' || ref) ? (
        <div className="ig-pane">
          <img
            alt={uiText55('aPreview')}
            src={assetUrl(mode === 'Reference' ? ref! : list[0].media, null)}
            style={{ transform: 'scale(' + zoom + ')' }}
          />
          <img
            alt={uiText55('aPreview')}
            className="ig-layer"
            src={assetUrl(curr.media, null)}
            style={{
              transform: 'scale(' + zoom + ')',
              opacity: mode === 'Overlay' ? x / 100 : 1,
              clipPath: mode === 'Overlay' ? undefined : 'inset(0 0 0 ' + x + '%)'
            }}
          />
        </div>
      ) : (
        <p>{msg('reference')}</p>
      )}
    </>
  )
}
