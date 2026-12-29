import { ui55 } from '../i18n/labels'
import { kitTrack } from '../../../shared/subtitles/styles'
import { save as saveFX } from '../transitions/state'
import { useState } from 'react'
import { brandFace, brands as preset, catalog } from '../../../shared/titles/templates'
import { names, korean } from '../../../shared/titles/motion'
import { registry } from '../../../shared/transitions/registry'
import { face, brand, type Brand } from '../../../shared/titles/model'
import { useLabel } from '../components/engine/state'
import { useProjectStore, useSelectionStore } from '../stores/editor'
import { commit, prefs, warn } from './state'
import { Field, Fields, Pick, Toggle, Font, Media, Ink } from './Fields'
import css from './titles.module.css'
export function BrandPanel() {
  const p = useProjectStore((s) => s.project),
    kit = prefs(p),
    l = useLabel(),
    ids = useSelectionStore((s) => s.clipIds)
  const [b, edit] = useState<Brand>(
    kit.brands.find((v) => v.id === kit.defaultId) ??
      kit.brands[0] ?? { ...preset[0], id: crypto.randomUUID() }
  )
  const [linked, link] = useState(true),
    [overwrite, allow] = useState(false)
  const patch = (delta: Partial<Brand>) => edit({ ...b, ...delta })
  const options = catalog.map((v) => String(v.id)),
    labels = catalog.map((v) => l(v.name, v.ko))
  function save(scope: 'selected' | 'project' | 'default' | 'save' | 'delete') {
    if (!brand.safeParse(b).success) {
      warn()
      return
    }
    const brands = kit.brands.filter((a) => a.id !== b.id)
    if (scope !== 'delete') brands.push(b)
    const defaultId =
      scope === 'default' ? b.id : scope === 'delete' && kit.defaultId === b.id ? undefined : kit.defaultId
    const sequences = p.sequences.map((s) => ({
      ...s,
      captions: s.captions && {
        ...s.captions,
        tracks: s.captions.tracks.map((t) => {
          if (t.locked || !t.brandLinked || t.brandKitId !== b.id) return t
          return scope === 'delete' ? { ...t, brandLinked: false, brandKitId: undefined } : kitTrack(t, b)
        })
      },
      tracks: s.tracks.map((t) =>
        t.locked
          ? t
          : {
              ...t,
              clips: t.clips.map((c) => {
                if (c.type !== 'text' || c.text.design?.locked) return c
                const f = face(c.text),
                  d = f.design,
                  match = d.linked && d.brand === b.id
                if (scope === 'delete')
                  return match
                    ? { ...c, text: { ...f, design: { ...d, linked: false, brand: undefined } } }
                    : c
                if (d.edited && !overwrite) return c
                if (scope === 'selected' ? !ids.includes(c.id) : scope !== 'project' && !match) return c
                return { ...c, text: brandFace(f, b, linked) }
              })
            }
      )
    }))
    if (!commit({ ...p, kits: { ...kit, brands, defaultId }, sequences })) return
    if (scope === 'default') saveFX('defaultId', [b.transition])
    if (scope === 'delete') edit(brands[0] ?? { ...preset[0], id: crypto.randomUUID() })
  }
  return (
    <div className={css.body}>
      <Pick
        label={l(...ui55.common.uiKit)}
        value={b.id}
        options={[...kit.brands.map((a) => a.id), ...(kit.brands.some((a) => a.id === b.id) ? [] : [b.id])]}
        labels={[...kit.brands.map((a) => a.name + (a.id === kit.defaultId ? ' ★' : '')), b.name]}
        on={(id) => edit(kit.brands.find((a) => a.id === id) ?? b)}
      />
      <div className={css.row}>
        <button
          onClick={() => edit({ ...preset[0], id: crypto.randomUUID(), name: l(...ui55.titles.uiNewKit) })}
        >
          {l(...ui55.common.uiNew)}
        </button>
        <button onClick={() => edit({ ...b, id: crypto.randomUUID(), name: b.name + ' (2)' })}>
          {l(...ui55.common.uiDuplicate)}
        </button>
        <button onClick={() => save('delete')}>{l(...ui55.common.uiDelete)}</button>
      </div>
      <Field label={l(...ui55.common.uiName)} value={b.name} on={(name) => patch({ name })} />
      <Media label={l(...ui55.common.uiLogo)} value={b.logo} on={(logo) => patch({ logo })} />
      {(['primary', 'secondary', 'accent', 'background'] as const).map((k, i) => (
        <Ink
          key={k}
          label={l('Primary|Secondary|Accent|Background', '기본색|보조색|강조색|배경색').split('|')[i]}
          value={b[k]}
          on={(v) => patch({ [k]: v })}
        />
      ))}
      {(['font', 'secondaryFont', 'numberFont'] as const).map((k, i) => (
        <Font
          key={k}
          label={l('Main font|Secondary font|Numbers', '기본 글꼴|보조 글꼴|숫자').split('|')[i]}
          value={b[k]}
          on={(v) => patch({ [k]: v })}
        />
      ))}
      {(['title', 'subtitle', 'lower'] as const).map((k, i) => (
        <Pick
          key={k}
          label={l('Title|Subtitle|Lower third', '제목|부제|하단 자막').split('|')[i]}
          value={String(b[k])}
          options={options}
          labels={labels}
          on={(v) => patch({ [k]: +v })}
        />
      ))}
      <Pick
        label={l(...ui55.common.uiAnimation)}
        options={names.map((_, i) => String(i + 1))}
        labels={l('a', 'b') === 'a' ? names : korean}
        value={String(b.animation)}
        on={(v) => patch({ animation: +v })}
      />
      <Pick
        label={l(...ui55.titles.uiDefaultTransitionCtrlD)}
        options={registry.map((v) => String(v.id))}
        labels={registry.map((v) => l(v.name, v.ko))}
        value={String(b.transition)}
        on={(v) => patch({ transition: +v })}
      />
      <Fields obj={b} fields="margin:0:.4:.01 portraitMargin:0:.4:.01" on={edit} />
      <Toggle label={l(...ui55.titles.uiKeepLinked)} value={linked} on={link} />
      <Toggle label={l(...ui55.titles.uiReplaceManualStyling)} value={overwrite} on={allow} />
      <div className={css.row}>
        <button className={css.primary} onClick={() => save('save')}>
          {l(...ui55.titles.uiSaveKit)}
        </button>
        <button onClick={() => save('default')}>{l(...ui55.titles.uiSetDefault)}</button>
      </div>
      <div className={css.row}>
        <button onClick={() => save('selected')}>{l(...ui55.common.uiApplySelected)}</button>
        <button onClick={() => save('project')}>{l(...ui55.titles.uiApplyProject)}</button>
      </div>
      <div className={css.row}>
        <button
          onClick={async () => {
            const r = await window.studio!.titleAssets(null)
            if (typeof r === 'object' && 'brand' in r) edit({ ...r.brand, id: crypto.randomUUID() })
            else if (r === 'failed') warn()
          }}
        >
          {l(...ui55.common.uiImport)}
        </button>
        <button
          onClick={async () => {
            if ((await window.studio!.titleAssets(b)) === 'failed') warn()
          }}
        >
          {l(...ui55.common.uiExportJSON)}
        </button>
      </div>
    </div>
  )
}
