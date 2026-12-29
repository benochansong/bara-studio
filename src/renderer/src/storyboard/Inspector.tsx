import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import type { Project } from '../../../shared/project'
import { assetUrl } from '../../../shared/media'
import * as c from '../../../shared/storyboard/catalog'
import { locked, narration, type Scene, type Board, type Shot } from '../../../shared/storyboard/model'
import type { Report } from '../../../shared/storyboard/requirements'
import { patch } from '../../../shared/storyboard/edit'
import { ui, set, safe, save, operation } from './state'
import { useLabel } from '../components/engine/state'
import { Pick, useWord } from './labels'
export function Inspector({ p, b, s, r }: { p: Project; b: Board; s: Scene; r: Report }) {
  const uiText55 = useLocaleText()

  const { ids, proposal, shot, mode } = ui(),
    l = useLabel(),
    w = useWord(),
    i = Math.min(shot, s.shots.length - 1),
    v = r.byScene.get(s.id)![i],
    { h, plan } = v,
    lines = s.parts.map(([key]) => r.map.get(key)!)
  const edit = (data: Partial<Scene>, key?: string) =>
    safe(() =>
      save(
        patch(b, ids.length ? ids : [s.id], (x) => ({ ...x, ...data }), data.locked === false),
        key ? s.id + key : undefined
      )
    )
  const update = (data: Partial<Shot>, key?: string) =>
    safe(() =>
      save(
        patch(b, ids.length ? ids : [s.id], (x) => ({
          ...x,
          shots: x.shots.map((t, j) => {
            if (j !== Math.min(i, x.shots.length - 1)) return t
            if (t.review === 'Approved' && !data.review) throw Error('locked')
            return { ...t, ...data, manual: true }
          })
        })),
        key ? h.id + key : undefined
      )
    )
  return (
    <aside className="sb-panel" data-testid="sb-inspector">
      <div className="sb-flex">
        <b>
          {l(...ui55.common.uiScene)} {v.number + 1} · {ids.length || 1}
        </b>
        <button disabled={!!proposal} aria-pressed={s.locked} onClick={() => edit({ locked: !s.locked })}>
          {s.locked ? l(...ui55.common.uiUnlock) : l(...ui55.common.uiLock)}
        </button>
        <button
          aria-label={uiText55('aStar')}
          disabled={!!proposal}
          aria-pressed={s.star}
          onClick={() => edit({ star: !s.star })}
        >
          ★
        </button>
      </div>
      <p>{narration(r.map, s)}</p>
      <small>
        {w(s.reason)} · {s.start} — {s.end} f · {lines.map((v) => w(v.source)).join(' / ')} ·{' '}
        {lines[0]?.model || w('Rules')}
      </small>
      <fieldset disabled={!!proposal || locked(b, s)}>
        <input
          data-testid="sb-title"
          value={s.title}
          onChange={(e) => edit({ title: e.target.value }, 'title')}
        />
        <label>
          {l(...ui55.common.uiFrames)}
          <input
            key={s.id + s.end + s.start}
            type="number"
            min={1}
            defaultValue={s.end - s.start}
            onBlur={(e) => {
              if (+e.target.value !== s.end - s.start) safe(() => operation('Resize', +e.target.value))
            }}
          />
        </label>
        <div className="sb-flex">
          {c.edits.slice(0, 5).map((k) => (
            <button data-testid={'sb-' + k} key={k} onClick={() => safe(() => operation(k))}>
              {w(k)}
            </button>
          ))}
          {[-1, 1].map((n) => (
            <button key={n} onClick={() => safe(() => operation('Move', v.number + n))}>
              {n < 0 ? '↑' : '↓'}
            </button>
          ))}
        </div>
        <Pick
          label={l(...ui55.storyboard.uiMove)}
          items={c.reorder}
          value={mode}
          set={(mode) => set({ mode })}
        />
        <Pick
          label={l(...ui55.common.uiRole)}
          items={c.roles}
          value={s.roles[0]}
          set={(role) => edit({ roles: [role, ...s.roles.filter((x) => x !== role)] })}
        />
        <Pick
          label={l(...ui55.storyboard.uiPriority)}
          items={c.priorities}
          value={s.priority}
          set={(priority) => edit({ priority })}
        />
        <Pick
          label={l(...ui55.storyboard.uiFootage)}
          items={c.footage}
          value={s.footage}
          set={(footage) => edit({ footage })}
        />
        <Pick
          label={l(...ui55.storyboard.uiRepeat)}
          items={['Auto', 'Intentional', 'Approved'] as const}
          value={s.repeat}
          set={(repeat) => edit({ repeat })}
        />
        <small>{l(...ui55.storyboard.uiSearchTermsKoreanEnglish)}</small>
        <input
          value={s.keywords.join(',')}
          onChange={(e) => edit({ keywords: e.target.value.split(',') }, 'keywords')}
        />
        <input value={s.english} onChange={(e) => edit({ english: e.target.value }, 'english')} />
        <label>
          {l(...ui55.storyboard.uiStyleException)}
          <input value={s.exception} onChange={(e) => edit({ exception: e.target.value }, 'exception')} />
        </label>
        <textarea
          rows={2}
          placeholder={l(...ui55.storyboard.uiSceneNotes)}
          value={s.notes}
          onChange={(e) => edit({ notes: e.target.value }, 'notes')}
        />
      </fieldset>
      <div className="sb-flex">
        <strong>{l(...ui55.common.uiShot)}</strong>
        {s.shots.map((t, j) => (
          <button
            key={t.id}
            aria-pressed={i === j}
            onClick={() => set({ shot: j, frame: r.byScene.get(s.id)![j].start })}
          >
            {j + 1}
          </button>
        ))}
        {(['Add Shot', 'Remove Shot'] as const).map((k) => (
          <button disabled={!!proposal} key={k} onClick={() => safe(() => operation(k))}>
            {w(k)}
          </button>
        ))}
      </div>
      <fieldset disabled={!!proposal || locked(b, s)}>
        <Pick
          label={l(...ui55.common.uiReview)}
          items={['Draft', 'Review', 'Approved'] as const}
          value={h.review}
          set={(review) => update({ review })}
        />
        <fieldset disabled={h.review === 'Approved'}>
          <Pick
            id="visual"
            label={l(...ui55.storyboard.uiVisual)}
            items={c.visuals}
            value={h.visual}
            set={(visual) => update({ visual })}
          />
          <Pick
            label={l(...ui55.storyboard.uiLabel)}
            items={c.disclosures}
            value={h.disclosure}
            set={(disclosure) => update({ disclosure })}
          />
          <textarea
            value={h.description}
            onChange={(e) => update({ description: e.target.value }, 'description')}
          />
          <strong>
            {w(v.status)} · {h.frames} f
          </strong>
          {(['asset', 'audio'] as const).map((key) => (
            <label key={key}>
              {key === 'asset' ? l(...ui55.storyboard.uiMedia) : l(...ui55.storyboard.uiSound)}
              <select value={h[key]} onChange={(e) => update({ [key]: e.target.value })}>
                <option value="">—</option>
                {p.mediaAssets
                  .filter((a) => (key === 'asset' ? ['image', 'video'].includes(a.type) : a.type === 'audio'))
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
              </select>
            </label>
          ))}
          {v.candidates.length > 0 && <small>{l(...ui55.storyboard.uiFilenameTagMatches)}</small>}
          {v.candidates.map((a) => {
            const m = p.mediaAssets.find((x) => x.id === a.id)!
            return (
              <button key={a.id} onClick={() => update({ asset: a.id })}>
                {m.thumbnailKey && (
                  <img alt={uiText55('aPreview')} width="64" src={assetUrl(a.id, m.thumbnailKey, 'thumb')} />
                )}
                {a.name} · {a.matches.join(', ')}
              </button>
            )
          })}
          <Pick
            label={l(...ui55.storyboard.uiCamera)}
            items={c.cameras}
            value={h.camera}
            set={(camera) => update({ camera })}
          />
          <Pick
            label={l(...ui55.storyboard.uiAngle)}
            items={c.angles}
            value={h.angle}
            set={(angle) => update({ angle })}
          />
          <Pick
            label={l(...ui55.storyboard.uiMotion)}
            items={c.motions}
            value={h.motion}
            set={(motion) => update({ motion })}
          />
          <label>
            {l(...ui55.common.uiIntensity)}
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={h.intensity}
              onChange={(e) => update({ intensity: +e.target.value }, 'motion')}
            />
          </label>
          <Pick
            label={l(...ui55.common.uiTransition)}
            items={c.transitions}
            value={h.transition}
            set={(transition) => update({ transition })}
          />
          <label>
            {l(...ui55.storyboard.uiTransitionS)}
            <input
              type="number"
              min={0}
              step={0.1}
              value={h.fade}
              onChange={(e) => update({ fade: +e.target.value }, 'fade')}
            />
          </label>
          <Pick
            label={l(...ui55.common.uiGraphic)}
            items={c.graphics}
            value={h.graphic}
            set={(graphic) => update({ graphic })}
          />
          <label>
            {l(...ui55.storyboard.uiSfx)}
            <input value={h.sound} onChange={(e) => update({ sound: e.target.value }, 'sound')} />
          </label>
          <label>
            {l(...ui55.storyboard.uiSources)}
            <select
              multiple
              value={h.sources}
              onChange={(e) => update({ sources: Array.from(e.target.selectedOptions, (v) => v.value) })}
            >
              {p.ai?.research?.studies.flatMap((st) =>
                st.sources.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title}
                  </option>
                ))
              )}
            </select>
          </label>
        </fieldset>
      </fieldset>
      <h3>{l(...ui55.storyboard.uiProductionBrief)}</h3>
      <p>
        {plan.reason.map(w).join(' · ')} → {plan.alternatives.map(w).join(' / ')}
      </p>
      {Object.entries(plan).map(
        ([key, v]) =>
          v &&
          typeof v === 'object' && (
            <details key={key}>
              <summary>
                {w(key[0].toUpperCase() + key.slice(1))} · {l(...ui55.storyboard.uiDetails)}
              </summary>
              <pre>{JSON.stringify(v, null, 2)}</pre>
            </details>
          )
      )}
    </aside>
  )
}
