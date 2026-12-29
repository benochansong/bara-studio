import { format } from '../i18n/runtime'
import { useState } from 'react'
import { ShieldCheck, ShieldAlert } from 'lucide-react'
import type { Policy } from '../../../shared/recovery/model'
import { recoveryKeys, usePreferencesStore } from '../stores/preferences'
import { useProjectStore, openDialog } from '../stores/editor'
import { useT, type Key } from '../i18n'
import { ask, refresh, issue, useRecovery } from './state'
import './recovery.css'
export function RecoveryStatus() {
  const t = useT()
  const { safe, status, busy, warning } = useRecovery()
  const notify = usePreferencesStore((s) => s.recovery.notify)
  const text = warning || (safe ? 'rSafe' : busy ? 'rSaving' : status)
  const Icon = warning ? ShieldAlert : ShieldCheck
  return (
    <button
      className="r54status"
      data-warning={!!warning}
      data-testid="recovery-status"
      title={t('recovery54')}
      onClick={() => openDialog('recovery54')}
    >
      <Icon size={14} />
      {text &&
        (notify || warning || safe || status === 'rAvailable' || status === 'rCheckpointSaved') &&
        t(text)}
    </button>
  )
}
export const size = (n: number) => format().bytes(n)
export function Storage() {
  const t = useT(),
    {
      info: { health: h }
    } = useRecovery()
  if (!h) return null
  const threshold = h.free / 1073741824
  return (
    <div className="r54storage">
      <strong>
        {t('rFree')} {size(h.free)}{' '}
        {threshold < 10 && <em>{t(threshold < 1 ? 'rCritical' : threshold < 5 ? 'rWarn' : 'rCaution')}</em>}
      </strong>
      <span>
        {t('rUsed')} {size(h.used)}
      </span>
      <span>
        {t('rTemp')} {h.temporary}
      </span>
      <span>
        {t('rBroken')} {h.damaged}
      </span>
      <small>{h.root}</small>
    </div>
  )
}
const toggles = {
  enabled: 'rEnabled',
  background: 'rBackground',
  incremental: 'rIncremental',
  versions: 'rVersions',
  beforeExport: 'rExport',
  beforeAI: 'rAI',
  major: 'rMajor',
  close: 'rClose',
  crash: 'rCrash',
  notify: 'rNotify'
} as const
const nums = {
  keep: ['rKeep', 500],
  days: ['rDays', 3650],
  gib: ['rGiB', 1000],
  minutes: ['rSnapshot', 120],
  steps: ['rSteps', 50],
  sessionDays: ['rSessions', 3650]
} as const
export function RecoverySettings({ tab }: { tab: Key }) {
  const t = useT(),
    keys = usePreferencesStore((s) => s.recoveryKeys),
    p = usePreferencesStore((s) => s.recovery)
  const update = (patch: Partial<Policy>) => usePreferencesStore.setState({ recovery: { ...p, ...patch } })
  const intervals = [30, 60, 180, 300, 600, 900, 1800]
  const [custom, choose] = useState(!intervals.includes(p.seconds))
  const [msg, show] = useState('')
  const numeric = (k: keyof typeof nums | 'seconds', max: number, min = 1) => (
    <input
      key={k + p[k]}
      type="number"
      min={min}
      max={max}
      defaultValue={p[k]}
      onBlur={(e) => {
        const n = Math.min(max, Math.max(min, Math.round(Number(e.target.value) || min)))
        e.target.value = String(n)
        update({ [k]: n })
      }}
    />
  )
  return (
    <div className="r54settings">
      <b>{t(tab)}</b>
      {tab === 'auto54' && (
        <>
          <p>{t('rAutoHint')}</p>
          <label>
            {t('rInterval')}
            <select
              data-testid="recovery-interval"
              value={!p.enabled ? '0' : custom ? 'custom' : String(p.seconds)}
              onChange={(e) => {
                const v = e.target.value
                choose(v === 'custom')
                update({ enabled: v !== '0', seconds: Number(v) || p.seconds })
              }}
            >
              {intervals.map((i) => (
                <option key={i} value={i}>
                  {i === 30 ? i : i / 60} {t(i === 30 ? 'rSeconds' : 'rMinutes')}
                </option>
              ))}
              <option value="custom">{t('rCustom')}</option>
              <option value="0">{t('rOff')}</option>
            </select>
          </label>
          {custom && p.enabled && (
            <label>
              {t('rCustom')}
              {numeric('seconds', 86400, 5)}
            </label>
          )}
          <details>
            <summary>{t('shortcuts')} · Ctrl+Alt+Shift</summary>
            {(['copy54', 'checkpoint54', 'versions54', 'recovery54'] as const).map((k) => (
              <label key={k}>
                {t(k)}
                <select
                  value={keys[k]}
                  onChange={(e) => {
                    const value = recoveryKeys.find((x) => x === e.target.value)
                    if (value && !Object.values(keys).includes(value))
                      usePreferencesStore.setState({ recoveryKeys: { ...keys, [k]: value } })
                  }}
                >
                  {recoveryKeys.map((value) => (
                    <option key={value} disabled={keys[k] !== value && Object.values(keys).includes(value)}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </details>
          {(Object.keys(toggles) as (keyof typeof toggles)[]).map((k) => (
            <label key={k}>
              {t(toggles[k])}
              <input type="checkbox" checked={p[k]} onChange={(e) => update({ [k]: e.target.checked })} />
            </label>
          ))}
        </>
      )}
      {tab === 'backups54' && (
        <>
          <p>{t('rRetention')}</p>
          {(Object.keys(nums) as (keyof typeof nums)[]).map((k) => (
            <label key={k}>
              {t(nums[k][0])}
              {numeric(k, nums[k][1])}
            </label>
          ))}
          <button
            onClick={async () => {
              if (!confirm(t('rCleanAsk'))) return
              show(t('rWorking'))
              const r = await ask({ op: 'clean', settings: p })
              show(r.error ? t(issue(r.error)) : t('rRemoved') + ' ' + r.removed)
              void refresh()
            }}
          >
            {t('rClean')}
          </button>
        </>
      )}
      {tab === 'storage54' && (
        <>
          <Storage />
          <p>{t('rPathInfo')}</p>
          <button
            onClick={async () => {
              show(t('rWorking'))
              const r = await ask({ op: 'location' })
              show(r.error ? t(issue(r.error)) : '')
              await refresh()
            }}
          >
            {t('rMove')}
          </button>
          <button onClick={() => void refresh()}>{t('rReload')}</button>
        </>
      )}
      <button onClick={() => openDialog('recovery54')}>{t('rReview')}</button>
      <output>{msg}</output>
    </div>
  )
}
export function Safe() {
  const t = useT(),
    safe = useRecovery((s) => s.safe)
  const [err, fail] = useState('')
  return (
    <>
      {safe && <em>{t('rSafeInfo')}</em>}
      <button
        onClick={async () => {
          const s = useProjectStore.getState()
          if (s.dirty || s.status === 'saving') {
            fail(t('rSaveFirst'))
            return
          }
          if (!confirm(t('rRestartAsk'))) return
          const r = await ask({ op: 'safe', enable: !safe })
          if (r.error) fail(t(issue(r.error)))
        }}
      >
        {t(safe ? 'rNormal' : 'rRestart')}
      </button>
      <output>{err}</output>
    </>
  )
}
