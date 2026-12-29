import { useT as useLocaleText } from '../i18n'
import { content, primary } from '../../../shared/i18n/model'
import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { freshTrack, uuid, indexOfCues, type Speaker, type Cue } from '../../../shared/subtitles/model'
import { duplicateTrack, replaceCues } from '../../../shared/subtitles/edit'
import { kitTrack, preset } from '../../../shared/subtitles/styles'
import { brands } from '../../../shared/titles/templates'
import { useLabel } from '../components/engine/state'
import { Field, Fields, Toggle, Pick, Num, Group, Ink } from '../titles/Fields'
import { prefs, commit } from '../titles/state'
import { useBook, useSub, openTrack, edit, set, trackEdit, chosen, fail } from './state'
import css from './subtitles.module.css'
export function Tracks() {
  const uiText55 = useLocaleText()

  const { b, t, seq, c, p } = useBook(),
    l = useLabel(),
    n = b.tracks.length + 1,
    i = b.tracks.indexOf(t)
  const guides = useSub((s) => s.guides),
    linked = useSub((s) => s.linked)
  const [id, pick] = useState(''),
    [dest, target] = useState(''),
    [kit, choose] = useState(t.brandKitId ?? '')
  const s = b.speakers.find((v) => v.id === (id || c?.speakerId)) ?? b.speakers[0]
  const other = b.tracks.filter((a) => a.id !== t.id && !a.locked),
    to = other.find((a) => a.id === dest) ?? other[0]
  const user = prefs(p),
    pool = [...user.brands, ...brands.filter((x) => !user.brands.some((y) => y.id === x.id))],
    brand = pool.find((v) => v.id === kit) ?? pool[0]
  function add(copy: boolean) {
    const language = content(p).secondarySubtitleLanguage
    const a = copy
      ? duplicateTrack(t, n)
      : freshTrack(seq.id, n, n === 2 && language ? primary(language) : undefined)
    if (edit({ ...b, tracks: [...b.tracks, a] })) openTrack(a)
  }
  function reorder(delta: number) {
    const tracks = b.tracks.slice()
    tracks.splice(i, 1)
    if (delta) tracks.splice(i + delta, 0, t)
    const after = delta
      ? b
      : replaceCues(
          b,
          [],
          t.cues.map((v) => v.id)
        )
    if (edit({ ...after, tracks: delta ? tracks : after.tracks.filter((v) => v.id !== t.id) }) && !delta)
      openTrack(tracks[0])
  }
  function pair(remove: boolean) {
    const changes = new Map<string, Cue>(),
      index = indexOfCues(to.cues)
    for (const v of chosen()) {
      const ids = new Set(v.linkedCueIds)
      const matches = remove ? to.cues.filter((a) => ids.has(a.id)) : index.between(v.startFrame, v.endFrame)
      for (const a of matches) {
        if (a.locked) continue
        const back = new Set((changes.get(a.id) ?? a).linkedCueIds)
        if (remove) {
          ids.delete(a.id)
          back.delete(v.id)
        } else {
          ids.add(a.id)
          back.add(v.id)
        }
        changes.set(a.id, { ...a, linkedCueIds: [...back] })
      }
      changes.set(v.id, { ...v, linkedCueIds: [...ids] })
    }
    if (changes.size <= chosen().length) return fail('empty')
    edit(replaceCues(b, [...changes.values()]))
  }
  const patch = (v: Partial<Speaker>, key?: string) =>
    edit({ ...b, speakers: b.speakers.map((a) => (a.id === s.id ? { ...s, ...v } : a)) }, key && s.id + key)
  return (
    <>
      <div className={css.row}>
        <button data-cue-new="" onClick={() => add(false)}>
          {l(...ui55.common.uiNewTrack)}
        </button>
        <button onClick={() => add(true)}>{l(...ui55.common.uiDuplicate)}</button>
        <button aria-label={uiText55('aUp')} disabled={!i} onClick={() => reorder(-1)}>
          ↑
        </button>
        <button aria-label={uiText55('aDown')} disabled={i >= n - 2} onClick={() => reorder(1)}>
          ↓
        </button>
        <button disabled={n < 3 || t.locked || t.cues.some((v) => v.locked)} onClick={() => reorder(0)}>
          {l(...ui55.common.uiDelete)}
        </button>
      </div>
      <Field
        label={l(...ui55.common.uiName)}
        value={t.name}
        on={(name) => trackEdit({ name }, t.id + 'name')}
      />
      <Field
        label={l(...ui55.common.uiLanguage)}
        value={t.language}
        on={(language) => trackEdit({ language }, t.id + 'lang')}
      />
      <Field
        label={l(...ui55.subtitles.uiCode)}
        value={t.languageCode}
        on={(languageCode) => trackEdit({ languageCode }, t.id + 'code')}
      />
      <Pick
        label={l(...ui55.common.uiRole)}
        options={['primary', 'secondary', 'additional', 'accessibility'] as const}
        labels={l('Primary|Secondary|Additional|Accessibility', '주 언어|보조 언어|추가 언어|접근성').split(
          '|'
        )}
        value={t.role}
        on={(role) => trackEdit({ role })}
      />
      <Pick
        label={l(...ui55.subtitles.uiDual)}
        options={['primaryAbove', 'secondaryAbove', 'opposite', 'custom'] as const}
        labels={l(
          'Primary above|Secondary above|Top & bottom|Custom',
          '주 언어 위|보조 언어 위|상단·하단|직접 배치'
        ).split('|')}
        value={b.dual}
        on={(dual) => edit({ ...b, dual })}
      />
      <div className={css.flow}>
        {(['visible', 'enabled', 'solo', 'export', 'locked', 'labels', 'allowOverlap'] as const).map(
          (k, i) => (
            <Toggle
              key={k}
              label={
                l(
                  'Show|Enable|Solo|Export|Lock|Labels|Allow overlap',
                  '표시|활성|단독|출력|잠금|화자명|겹침 허용'
                ).split('|')[i]
              }
              value={!!t[k]}
              on={(v) => trackEdit({ [k]: v }, undefined, k === 'locked')}
            />
          )
        )}
      </div>
      {to && (
        <Group label={l(...ui55.subtitles.uiLanguageLinks) + ' · ' + (c?.linkedCueIds?.length ?? 0)}>
          <Pick
            label={l(...ui55.common.uiTarget2)}
            value={to.id}
            options={other.map((v) => v.id)}
            labels={other.map((v) => v.name)}
            on={target}
          />
          <Toggle
            label={l(...ui55.subtitles.uiMoveLinkedCues)}
            value={linked}
            on={(linked) => set({ linked })}
          />
          <div className={css.row}>
            <button onClick={() => pair(false)}>{l(...ui55.subtitles.uiLinkOverlapping)}</button>
            <button onClick={() => pair(true)}>{l(...ui55.subtitles.uiUnlinkSelected)}</button>
          </div>
        </Group>
      )}
      <Group label={l(...ui55.common.uiSafeArea)}>
        <Toggle label={l(...ui55.subtitles.uiShowGuides)} value={guides} on={(guides) => set({ guides })} />
        {(['left', 'right', 'top', 'bottom'] as const).map((k, i) => (
          <Num
            key={k}
            label={l('Left|Right|Top|Bottom', '왼쪽|오른쪽|위|아래').split('|')[i] + ' %'}
            value={t.safe[k] * 100}
            step={0.5}
            max={80}
            on={(v) => trackEdit({ safe: { ...t.safe, [k]: v / 100 } }, t.id + k)}
          />
        ))}
      </Group>
      <Group label={l(...ui55.common.uiBrandKit)}>
        <Pick
          label={l(...ui55.common.uiKit)}
          value={brand.id}
          options={pool.map((v) => v.id)}
          labels={pool.map((v) => v.name)}
          on={choose}
        />
        <Toggle
          label={l(...ui55.subtitles.uiLinkUpdates)}
          value={!!t.brandLinked}
          on={(v) => trackEdit(v ? kitTrack(t, brand) : { brandLinked: false })}
        />
        <div className={css.row}>
          <button onClick={() => trackEdit(kitTrack(t, brand))}>{l(...ui55.subtitles.uiApplyKit)}</button>
          <button
            onClick={() => {
              const f = t.custom ?? preset(t.defaultStyleId).f
              const v = {
                ...brand,
                caption: { ...f, value: '' },
                secondary: f.color,
                secondaryFont: f.font,
                accent: (t.highlight ?? preset(t.defaultStyleId).highlight).active,
                background: f.design.back.color
              }
              const sequences = p.sequences.map((a) => ({
                ...a,
                captions: a.captions && {
                  ...a.captions,
                  tracks: a.captions.tracks.map((x) =>
                    x.brandLinked && x.brandKitId === v.id && !x.locked ? kitTrack(x, v) : x
                  )
                }
              }))
              if (
                commit({
                  ...p,
                  sequences,
                  kits: { ...user, brands: [...user.brands.filter((a) => a.id !== v.id), v] }
                })
              )
                set({ message: 'saved' })
            }}
          >
            {l(...ui55.subtitles.uiSaveTrackStyleToKit)}
          </button>
        </div>
      </Group>
      <Group label={l(...ui55.subtitles.uiSpeakers) + ' · ' + b.speakers.length}>
        <button
          onClick={() => {
            const a = {
              id: uuid(),
              name: l(...ui55.common.uiSpeaker) + (b.speakers.length + 1),
              label: 'S' + (b.speakers.length + 1),
              color: '#ffc44b',
              description: ''
            }
            if (edit({ ...b, speakers: [...b.speakers, a] })) pick(a.id)
          }}
        >
          {l(...ui55.subtitles.uiNewSpeaker)}
        </button>
        {s && (
          <>
            <Pick
              label={l(...ui55.common.uiSpeaker2)}
              options={b.speakers.map((v) => v.id)}
              labels={b.speakers.map((v) => v.name)}
              on={pick}
              value={s.id}
            />
            <Field label={l(...ui55.common.uiName)} value={s.name} on={(name) => patch({ name }, 'name')} />
            <Field
              label={l(...ui55.subtitles.uiLabel)}
              max={128}
              value={s.label}
              on={(label) => patch({ label }, 'label')}
            />
            <Field
              label={l(...ui55.subtitles.uiNotes)}
              max={500}
              value={s.description}
              on={(description) => patch({ description }, 'description')}
            />
            <Ink
              label={l(...ui55.common.uiColor)}
              value={s.color}
              on={(color) => patch({ color }, 'color')}
            />
            <Num
              label={l(...ui55.subtitles.uiStyle0Inherit)}
              max={50}
              value={s.styleId ?? 0}
              on={(v) => patch({ styleId: v || undefined })}
            />
            <Toggle
              label={l(...ui55.subtitles.uiPosition)}
              value={!!s.position}
              on={(v) => patch({ position: v ? { x: 0.5, y: 0.83 } : undefined })}
            />
            {s.position && (
              <Fields
                obj={s.position}
                fields="x:0:1:.01 y:0:1:.01"
                on={(position, k) => patch({ position }, k)}
              />
            )}
            <div className={css.row}>
              {[true, false].map((v) => (
                <button
                  key={String(v)}
                  onClick={() =>
                    edit(
                      replaceCues(
                        b,
                        chosen().map((a) => ({ ...a, speakerId: v ? s.id : undefined }))
                      )
                    )
                  }
                >
                  {v ? l(...ui55.subtitles.uiAssign) : l(...ui55.subtitles.uiClear)}
                </button>
              ))}
              <button
                disabled={b.tracks.some((t) => t.cues.some((v) => v.speakerId === s.id))}
                onClick={() => {
                  edit({ ...b, speakers: b.speakers.filter((a) => a.id !== s.id) })
                  set({ speaker: '' })
                }}
              >
                {l(...ui55.subtitles.uiDeleteUnused)}
              </button>
            </div>
          </>
        )}
      </Group>
    </>
  )
}
