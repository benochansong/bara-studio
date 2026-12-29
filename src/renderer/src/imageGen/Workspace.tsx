import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useState, useEffect } from 'react'
import { assetUrl } from '../../../shared/media'
import { type Params } from '../../../shared/imageGen/model'
import { inputs, scopes, targets } from '../../../shared/imageGen/plan'
import { cloud } from '../../../shared/imageGen/workflow'
import { describe } from '../../../shared/visualPrompt/profiles'
import { styles } from '../../../shared/visualPrompt/styles'
import { useProjectStore, useWorkspaceStore } from '../stores/editor'
import { useLabel } from '../components/engine/state'
import { openAI, useAI } from '../ai/state'
import { set as visual } from '../visualPrompt/state'
import { Controls, Settings, Models, source } from './Controls'
import { Gallery, Compare } from './Gallery'
import { MaskEditor } from './Mask'
import { Queue, Confirmation } from './Queue'
import { Pick, word, msg, Num, size } from './ui'
import {
  set,
  ui,
  rows,
  tabs,
  project,
  update,
  init,
  settings,
  safe,
  select,
  toggle,
  cancel,
  preview,
  draft,
  scaleBatch,
  data
} from './state'
import './studio.css'
function Characters() {
  const l = useLabel(),
    u = ui(),
    book = project().ai?.visualPrompts,
    list = book?.profiles.filter((x) => x.kind === 'Character') ?? [],
    p = list.find((x) => x.id === u.character)
  const [feeling, feel] = useState('Neutral'),
    [single, combine] = useState(true),
    [angle, pick] = useState('Front')
  const views = ['Front', 'Left', 'Right', 'Back', 'Three-quarter', 'Full', 'Upper', 'Face'],
    directions = [
      'front view',
      'left side profile',
      'right side profile',
      'back view',
      'three quarter view',
      'full body from head to toe',
      'upper body',
      'face close up'
    ]
  function prompts() {
    if (!p || !book) throw Error('reference')
    const base = [
      describe(p)[0],
      describe(book.profiles.find((x) => x.id === p.outfit))[0],
      feeling + ' expression',
      'even studio lighting, plain backdrop, clear facial features, consistent outfit and proportions',
      styles[book.config.style].description[0]
    ]
      .filter(Boolean)
      .join(', ')
    return single
      ? [base + ', contact sheet with ' + directions.join(', ')]
      : directions.map((a) => base + ', ' + a)
  }
  function useChoice(id: string) {
    set({ character: id, ref: '', mask: undefined, parent: '', p: { ...u.p, tool: 'Character' } })
  }
  return (
    <>
      <h3>{l(...ui55.imageGen.uiCharacterSheet)}</h3>
      <select value={u.character} onChange={(e) => useChoice(e.target.value)}>
        <option value="">{l(...ui55.imageGen.uiChooseCharacter)}</option>
        {list.map((x) => (
          <option key={x.id} value={x.id}>
            {l(...x.name)}
          </option>
        ))}
      </select>
      <Pick items={views} value={angle} on={pick} />
      <Pick
        items={[
          'Neutral',
          'Happy',
          'Sad',
          'Angry',
          'Surprised',
          'Concerned',
          'Confident',
          'Thoughtful',
          'Determined'
        ]}
        value={feeling}
        on={feel}
      />
      <label>
        <input type="checkbox" checked={single} onChange={() => combine(!single)} />
        {l(...ui55.imageGen.uiOneContactSheet)}
      </label>
      <button
        disabled={!p}
        onClick={() => safe(() => set({ prompt: prompts()[single ? 0 : views.indexOf(angle)] }))}
      >
        {l(...ui55.imageGen.uiLoadEditableSheetAngle)}
      </button>
      <button disabled={!p} onClick={() => safe(() => preview(draft(false, prompts())))}>
        {l(...ui55.imageGen.uiReviewSheetPlan)} · {single ? 1 : 8}
      </button>
      <p>{l(...ui55.imageGen.uiAppearanceAndStyleNeedVisualReview)}</p>
    </>
  )
}
function Compose() {
  const uiText55 = useLocaleText()

  const u = ui(),
    l = useLabel(),
    p = project(),
    v = rows().find((x) => x.h.id === u.shot),
    { a, refs, approved, fresh } = inputs(p, v),
    file = p.mediaAssets.find((m) => m.id === u.ref)
  const batch = u.tab === 'Batch',
    edit = u.tab === 'Edit',
    character = u.tab === 'Character'
  const list = batch ? targets(p, u.scope, v, u.selection) : []
  const api = useAI((s) => s.info.settings)
  const blocked = cloud(u.p) && (api.mode === 'localOnly' || api.privacy === 'localOnly' || !api.paid)
  const can =
    !blocked &&
    u.p.model &&
    (!['Inpaint', 'Outpaint', 'Variation', 'Resize', 'Upscale'].includes(u.p.tool) || file)
  return (
    <>
      {v && !character && (
        <section className="vp-scene">
          <b>
            {v.index + 1}.{v.shotIndex + 1} · {v.name}
          </b>
          <p>{v.body}</p>
          {a && (
            <small>
              {!fresh
                ? msg('stale')
                : approved
                  ? l(...ui55.imageGen.uiPromptApproved)
                  : l(...ui55.imageGen.uiDraftReviewBeforeSending)}
            </small>
          )}
        </section>
      )}
      {character && <Characters />}
      {batch ? (
        <>
          <div className="vp-bar">
            <Pick items={scopes} value={u.scope} on={(scope) => set({ scope })} />
            <Num
              title={l(...ui55.imageGen.uiLimit0All)}
              n={u.limit}
              on={(limit) => set({ limit })}
              max={600}
            />
            <b>
              {list.length} {l(...ui55.imageGen.uiEligibleShots)}
            </b>
          </div>
          <p>{l(...ui55.imageGen.uiUsesCurrentBilingualDraftsThatPassed)}</p>
          {list.slice(0, 50).map((x) => (
            <section key={x.h.id}>
              <b>
                {x.index + 1}.{x.shotIndex + 1}
              </b>{' '}
              · {x.s.title}
            </section>
          ))}
        </>
      ) : (
        <>
          {edit && (
            <>
              <div className="vp-bar">
                {(['Variation', 'Inpaint', 'Outpaint', 'Resize', 'Upscale'] as const).map((k) => (
                  <button
                    key={k}
                    aria-pressed={u.p.tool === k}
                    disabled={k === 'Upscale' && !u.status?.models.UpscaleModelLoader?.length}
                    onClick={() => source(u.ref, k, u.parent)}
                  >
                    {word(k)}
                  </button>
                ))}
              </div>
              {!u.status?.models.UpscaleModelLoader?.length && (
                <small>{l(...ui55.imageGen.uiAiUpscaleRequiresAnInstalledUpscale)}</small>
              )}
              {file ? (
                u.p.tool === 'Inpaint' || u.p.tool === 'Outpaint' ? (
                  <MaskEditor key={file.id + u.p.tool} file={file} />
                ) : (
                  <img alt={uiText55('aPreview')} src={assetUrl(file.id, null)} className="ig-hero" />
                )
              ) : (
                <p>{l(...ui55.imageGen.uiChooseAnInputImageInThe)}</p>
              )}
            </>
          )}
          {!['Resize', 'Upscale'].includes(u.p.tool) && (
            <>
              <div className="vp-bar">
                <b>{l(...ui55.imageGen.uiPositivePrompt)}</b>
                {a && (
                  <button onClick={() => set({ prompt: a.en, negative: a.negative })}>
                    {l(...ui55.imageGen.uiRestoreText)}
                  </button>
                )}
              </div>
              <textarea
                rows={7}
                data-testid="ig-prompt"
                maxLength={16000}
                value={u.prompt}
                onChange={(e) => set({ prompt: e.target.value })}
              />
              {a && (
                <details>
                  <summary>{l(...ui55.imageGen.uiKoreanAndReferences)}</summary>
                  <p>{a.ko}</p>
                  {refs?.assets.map((id) => (
                    <button key={id} onClick={() => source(id, 'Variation')}>
                      <img alt={uiText55('aPreview')} loading="lazy" width={100} src={assetUrl(id, null)} />
                      {l(...ui55.imageGen.uiUseForVariation)}
                    </button>
                  ))}
                </details>
              )}
              <b>{l(...ui55.imageGen.uiNegativePrompt)}</b>
              <textarea
                rows={2}
                value={u.negative}
                maxLength={16000}
                onChange={(e) => set({ negative: e.target.value })}
              />
            </>
          )}
        </>
      )}
      {edit && ['Resize', 'Upscale'].includes(u.p.tool) && u.bulk.length > 0 && (
        <button disabled={u.busy} onClick={() => safe(() => preview(scaleBatch()))}>
          {l(...ui55.imageGen.uiReviewSelectedBatch)} · {u.bulk.length}
        </button>
      )}
      {blocked && <p className="vp-warn">{msg('privacy')}</p>}
      <div className="vp-bar">
        <button
          disabled={!can || u.busy}
          data-testid="ig-plan"
          className="vp-primary"
          onClick={() => safe(() => preview(character ? draft(false, [u.prompt]) : draft(batch)))}
        >
          {l(...ui55.imageGen.uiReviewGenerationPlan)}
        </button>
        <small>
          {word(u.p.tool)} · {u.p.width}×{u.p.height} · {l(...ui55.common.uiProject)} {p.settings.width}×
          {p.settings.height}
        </small>
      </div>
    </>
  )
}
function shortcuts(e: KeyboardEvent) {
  if (
    e.isComposing ||
    e.keyCode === 229 ||
    e.metaKey ||
    e.defaultPrevented ||
    useWorkspaceStore.getState().dialog ||
    (e.target instanceof Element && e.target.closest('textarea,input,select,[contenteditable=true]'))
  )
    return
  const u = ui.getState(),
    lib = data(),
    i = lib.results.findIndex((x) => x.id === u.chosen),
    r = lib.results[i],
    code = e.code
  let fn: (() => unknown) | undefined
  if (code === 'Escape')
    fn = () => {
      if (u.full) set({ full: false })
      else if (u.preview) set({ preview: undefined })
      else if (u.busy) cancel()
      else set({ tab: 'Generate' })
    }
  else if (!u.preview) {
    if (e.ctrlKey && !e.altKey) {
      if (code === 'Enter' && !u.busy)
        fn = () =>
          preview(u.tab === 'Character' ? draft(false, [u.prompt]) : draft(e.shiftKey || u.tab === 'Batch'))
      if (code === 'KeyR')
        fn = () => {
          if (r && u.tab === 'Gallery') {
            const j = lib.jobs.find((x) => x.id === r.job)!
            select(rows().find((x) => x.h.id === j.shot))
            set({
              p: { ...j.settings, seed: -1 },
              prompt: j.prompt,
              negative: j.negative,
              ref: j.ref,
              mask: j.mask,
              parent: r.id
            })
          }
          settings({ seed: -1 })
          return preview(draft())
        }
      if (code === 'KeyU' && e.shiftKey && r) fn = () => source(r.media, 'Resize', r.id)
    } else if (!e.ctrlKey) {
      if (e.altKey && ['ArrowLeft', 'ArrowRight'].includes(code))
        fn = () =>
          set({ chosen: lib.results[i + (code === 'ArrowLeft' ? -1 : 1)]?.id ?? u.chosen, tab: 'Gallery' })
      if (!e.altKey && code === 'Space' && r) fn = () => set({ full: !u.full })
      if (!e.altKey && code === 'KeyF' && r) fn = () => update(r.id, { star: !r.star })
    }
  }
  if (fn) {
    e.preventDefault()
    e.stopImmediatePropagation()
    safe(fn)
  }
}
export function ImageStudio() {
  const uiText55 = useLocaleText()

  const p = useProjectStore((s) => s.project),
    path = useProjectStore((s) => s.path),
    u = ui(),
    l = useLabel(),
    lib = data(),
    list = rows(),
    [limit, more] = useState(70)
  const result = lib.results.find((r) => r.id === u.chosen)
  useEffect(() => {
    if (
      !ui.getState().shot &&
      !ui.getState().busy &&
      ui.getState().tab === 'Generate' &&
      !ui.getState().prompt
    )
      init()
    window.addEventListener('keydown', shortcuts, true)
    return () => window.removeEventListener('keydown', shortcuts, true)
  }, [])
  function tab(k: (typeof tabs)[number]) {
    const patch: Partial<Params> = {}
    if (['Generate', 'Batch', 'Character'].includes(k)) {
      patch.tool = k === 'Character' ? 'Character' : 'Generate'
      if (u.p.provider === 'Resize' || u.p.tool === 'Upscale') {
        patch.provider = 'ComfyUI'
        patch.model = u.status?.models.CheckpointLoaderSimple?.[0] ?? ''
      }
      set({ ref: '', mask: undefined, parent: '', character: '' })
    }
    if (k === 'Edit' && !['Variation', 'Inpaint', 'Outpaint', 'Resize', 'Upscale'].includes(u.p.tool))
      source(u.ref, 'Variation')
    else set({ tab: k, p: { ...u.p, ...patch } })
  }
  return (
    <div className="vp ig" data-testid="ig">
      <div className="vp-bar">
        {tabs.map((k) => (
          <button data-testid={'ig-tab-' + k} key={k} aria-pressed={u.tab === k} onClick={() => tab(k)}>
            {word(k)}
            {k === 'Gallery' ? ' ' + lib.results.length : k === 'Queue' ? ' ' + u.queue.length : ''}
          </button>
        ))}
        <button
          onClick={() => {
            visual({ shot: u.shot })
            openAI('visualPrompts')
          }}
        >
          {l(...ui55.common.uiVisualPrompts)}
        </button>
      </div>
      {u.preview ? (
        <Confirmation />
      ) : (
        <div className="vp-grid">
          <aside>
            <h3>
              {l(...ui55.imageGen.uiStoryboardShots)} · {list.length}
            </h3>
            <button onClick={() => select()}>{l(...ui55.imageGen.uiStandalonePrompt)}</button>
            {list.slice(0, limit).map((v) => (
              <div key={v.h.id} className="ig-shot">
                <input
                  type="checkbox"
                  checked={u.selection.includes(v.h.id)}
                  onChange={() => set({ selection: toggle(u.selection, v.h.id) })}
                />
                <button aria-pressed={v.h.id === u.shot} onClick={() => select(v)}>
                  <small>
                    {v.index + 1}.{v.shotIndex + 1} · {v.name}
                  </small>
                  <span>{v.s.title}</span>
                </button>
              </div>
            ))}
            {list.length > limit && (
              <button onClick={() => more(limit + 70)}>{l(...ui55.common.uiMore)}</button>
            )}
          </aside>
          <main key={u.tab}>
            {u.tab === 'Queue' ? (
              <Queue />
            ) : u.tab === 'Gallery' ? (
              <Gallery />
            ) : u.tab === 'Compare' ? (
              <Compare />
            ) : u.tab === 'Models' ? (
              <Models />
            ) : u.tab === 'Settings' ? (
              <Settings />
            ) : (
              <Compose />
            )}
          </main>
          <aside>
            <Controls />
          </aside>
        </div>
      )}
      {u.full && result && (
        <div className="ig-full" onClick={() => set({ full: false })}>
          <img alt={uiText55('aPreview')} src={assetUrl(result.media, null)} />
          <button>{l(...ui55.common.uiClose)}</button>
        </div>
      )}
      <div className="vp-bar vp-foot">
        {!path && <b className="vp-warn">{msg('saveFirst')}</b>}
        {u.status && (
          <small>
            {u.status.backend} · {size(u.status.available)} / {size(u.status.total)} VRAM
          </small>
        )}
        {u.busy && (
          <button onClick={() => tab('Queue')}>
            {u.paused ? l(...ui55.imageGen.uiPaused) : l(...ui55.common.uiRunning)} · {u.queue.length}
          </button>
        )}
        {u.info}
        {u.error && (
          <button role="alert" className="vp-error" onClick={() => set({ error: '' })}>
            {msg(u.error)} ×
          </button>
        )}
        <small>{p.name}</small>
      </div>
    </div>
  )
}
