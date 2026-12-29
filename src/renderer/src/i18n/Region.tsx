import { useState } from 'react'
import { Languages } from 'lucide-react'
import { useT } from './index'
import { applyRegion, format, systemLocale } from './runtime'
import { usePreferencesStore as store } from '../stores/preferences'
import {
  type ContentLanguageSettings,
  contentKeys,
  initialRegion,
  locale,
  resolveLocale,
  supported,
  templates,
  type Region
} from '../../../shared/i18n/model'

const names = { 'en-US': 'English (United States)', 'ko-KR': '한국어 (대한민국)' }
const update = (delta: Partial<Region>) => applyRegion({ ...store.getState().region, ...delta })
export function QuickLanguage() {
  const t = useT(),
    lang = store((s) => s.lang)
  return (
    <button
      data-testid="locale-toggle"
      className="localeToggle"
      type="button"
      aria-label={t('quickSwitch')}
      title={t('quickSwitch')}
      onClick={() => update({ applicationLanguage: lang === 'en' ? 'ko-KR' : 'en-US' })}
    >
      <Languages size={14} />
      {lang.toUpperCase()}
    </button>
  )
}
export function ApplicationLanguage({ compact = false }: { compact?: boolean }) {
  const t = useT(),
    region = store((s) => s.region)
  return (
    <label className="field">
      {t(compact ? 'language' : 'appLanguage')}
      <select
        data-testid="locale-choice"
        value={region.applicationLanguage === 'system' ? 'system' : region.applicationLanguage.slice(0, 2)}
        onChange={(e) =>
          update({
            applicationLanguage: e.target.value === 'system' ? 'system' : resolveLocale(e.target.value)
          })
        }
      >
        <option value="en">{names['en-US']}</option>
        <option value="ko">{names['ko-KR']}</option>
        <option value="system">
          {t('followSystem')} ({systemLocale()})
        </option>
      </select>
    </label>
  )
}
export function ContentForm({
  value,
  set,
  defaults = false
}: {
  value: ContentLanguageSettings
  set: (v: ContentLanguageSettings) => void
  defaults?: boolean
}) {
  const t = useT(),
    { presets, applicationLanguage } = store((s) => s.region)
  const common = templates(value)
  const [id, select] = useState('')
  const [name, text] = useState('')
  const items = [...common, ...presets]
  const chosen = id ? items[Number(id)] : undefined
  const remove = () => {
    if (!chosen || !confirm(t('locRemoveAsk'))) return
    update({ presets: presets.filter((p) => p !== chosen) })
    select('')
  }
  const save = () => {
    const preset = {
      name: name.trim(),
      recommended: resolveLocale(applicationLanguage, systemLocale()),
      content: value
    }
    update({ presets: [...presets, preset] })
    text('')
    select(String(items.length))
  }
  return (
    <section className="regionContent">
      <h3>{t(defaults ? 'locDefaults' : 'locContent')}</h3>
      <p>{t(defaults ? 'locContentHint' : 'locProjectHint')}</p>
      <label className="field">
        {t('locTemplate')}
        <select
          data-testid="content-preset"
          value={id}
          onChange={(e) => {
            const i = e.target.value
            select(i)
            if (i) set(items[+i].content)
          }}
        >
          <option value="">{t('locCustom')}</option>
          {common.map((p, i) => (
            <option key={p.name} value={i}>
              {t(p.name)}
            </option>
          ))}
          {presets.map((p, i) => (
            <option key={'custom' + i} value={common.length + i}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      {chosen && <small>{t('locRecommend', { tag: names[chosen.recommended] })}</small>}
      {contentKeys.map((k) => (
        <label className="field" key={k}>
          {t(k)}
          <select
            data-testid={'content-' + k}
            value={value[k] ?? ''}
            onChange={(e) => {
              select('')
              set({ ...value, [k]: e.target.value ? locale.parse(e.target.value) : null })
            }}
          >
            {k === 'secondarySubtitleLanguage' && <option value="">{t('locOff')}</option>}
            {supported.map((v) => (
              <option value={v} key={v}>
                {names[v]}
              </option>
            ))}
          </select>
        </label>
      ))}
      <div className="regionActions">
        <input
          aria-label={t('locName')}
          placeholder={t('locName')}
          maxLength={64}
          value={name}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.preventDefault()
          }}
          onChange={(e) => text(e.target.value)}
        />
        <button
          type="button"
          disabled={!name.trim() || presets.some((p) => p.name === name.trim()) || presets.length >= 40}
          onClick={save}
        >
          {t('locSave')}
        </button>
        {chosen && +id >= common.length && (
          <button type="button" onClick={remove}>
            {t('locDelete')}
          </button>
        )}
      </div>
    </section>
  )
}
export function LanguageAndRegion() {
  const t = useT(),
    r = store((s) => s.region),
    fmt = format()
  const [pseudo, expand] = useState(document.documentElement.dataset.pseudo === 'true')
  return (
    <div className="regionPanel">
      <h3>{t('langRegion')}</h3>
      <ApplicationLanguage />
      <p>{t('locDisplayHint')}</p>
      <label className="field">
        {t('localFormat')}
        <select
          data-testid="region-format"
          value={r.regionalFormat}
          onChange={(e) => update({ regionalFormat: locale.parse(e.target.value) })}
        >
          {supported.map((v) => (
            <option value={v} key={v}>
              {names[v]}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        {t('localDate')}
        <select value={r.date} onChange={(e) => update({ date: e.target.value as Region['date'] })}>
          <option value="short">{t('locShort')}</option>
          <option value="long">{t('locLong')}</option>
          <option value="iso">YYYY-MM-DD</option>
        </select>
      </label>
      <label className="field">
        {t('localTime')}
        <select value={r.time} onChange={(e) => update({ time: e.target.value as Region['time'] })}>
          <option value="auto">{t('locClock')}</option>
          <option value="12">12 h</option>
          <option value="24">24 h</option>
        </select>
      </label>
      <label className="field">
        {t('localNumber')}
        <select value={r.number} onChange={(e) => update({ number: e.target.value as Region['number'] })}>
          <option value="group">{t('locGroup')}</option>
          <option value="plain">{t('locPlain')}</option>
        </select>
      </label>
      <p>{t('locRegionHint')}</p>
      <output data-testid="region-preview">
        {fmt.dateTime(new Date(2026, 11, 28, 17, 30))}
        <br />
        {fmt.number(1234567.89)} · {fmt.currency(1250.5, 'USD')} · {fmt.currency(1250000, 'KRW')}
      </output>
      <ContentForm value={r.defaults} set={(defaults) => update({ defaults })} defaults />
      {import.meta.env.DEV && (
        <label className="field">
          {t('locTest')}
          <input
            type="checkbox"
            checked={pseudo}
            onChange={(e) => {
              const value = e.target.checked
              document.documentElement.dataset.pseudo = String(value)
              expand(value)
              store.setState({ region: { ...r } })
            }}
          />
        </label>
      )}
      <div className="regionActions">
        <button type="button" onClick={() => applyRegion({ ...initialRegion, presets: r.presets })}>
          {t('locReset')}
        </button>
      </div>
    </div>
  )
}
