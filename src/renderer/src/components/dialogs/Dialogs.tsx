import { RecoveryCenter } from '../../recovery/Center'
import { RecoverySettings } from '../../recovery/Settings'
import { ProjectTools, LargeSettings } from '../../large/Tools'
import { ProxySettings, openProxy } from '../../proxy/Controls'
import { HardwareSettings } from '../../performance/HardwareSettings'
import { Dashboard } from '../../qa/Dashboard'
import { openAI } from '../../ai/state'
import { EnginePreferences, Information, ProcessingQueue } from '../engine/Panels'
import { Converter } from '../engine/Converter'
import { useState, useEffect, useRef } from 'react'
import { HistoryDialogs, HistoryPreferences } from '../history/Dialogs'
import { configure } from '../../history/actions'
import { TimeDesk } from '../../time/Desk'
import { TimelineDialogs, TimelinePreferences } from '../timeline/Dialogs'
import { X } from 'lucide-react'
import { rates } from '../../../../shared/project'
import { useT, type Key } from '../../i18n'
import {
  useLayoutStore,
  usePreferencesStore,
  spaces,
  defaultPrefs,
  resetLayout,
  type Preferences
} from '../../stores/preferences'
import { Properties } from '../media/Properties'
import { CacheSettings, ImportOptions, Progress } from '../media/Import'
import { useLibrary } from '../../features/media'
import { FileDialogs } from './FileDialogs'
import { openDialog, useWorkspaceStore } from '../../stores/editor'
import { Bindings } from '../../sync/Bindings'
import { shortcuts } from '../../features/commands'
import { About, Help, Diagnostics } from '../../desktop/Help'
import { Button, Range } from '../common/UI'
import { MonitorSettings, Snapshot } from '../preview/Settings'
import { Quality } from '../preview/Monitor'
import { ProjectForm } from './ProjectForm'

import { Applications, LinkedPanel } from '../../exchange/Panel'
import { ApplicationLanguage, LanguageAndRegion } from '../../i18n/Region'
import { matches } from '../../i18n/search'
function PreferencesForm() {
  const [query, filter] = useState('')
  const t = useT()
  const prefs = usePreferencesStore()
  const height = useLayoutStore((s) => s.height)
  const [tab, select] = useState<Key>(openProxy.current ? 'proxy52' : 'general')
  openProxy.current = false
  const update = usePreferencesStore.setState
  return (
    <div className="prefs">
      <aside>
        <input
          type="search"
          className="prefSearch"
          aria-label={t('locFilter')}
          placeholder={t('locFilter')}
          value={query}
          onChange={(e) => filter(e.target.value)}
        />
        {(
          [
            'general',
            'langRegion',
            'bxApplications',
            'interface',
            'playback',
            'history',
            'mediaEngine',
            'performance51',
            'proxy52',
            'large53',
            'auto54',
            'backups54',
            'storage54',
            'mediaCache',
            'ai',
            'qaDashboard',
            'about'
          ] as Key[]
        )
          .filter((k) => matches(query, k))
          .map((k) => (
            <Button
              key={k}
              label={k}
              {...(k === 'langRegion' ? { 'aria-label': undefined } : {})}
              active={tab === k}
              onClick={() => select(k)}
            />
          ))}
      </aside>
      <div className="form">
        {['auto54', 'backups54', 'storage54'].includes(tab) && <RecoverySettings tab={tab} />}
        {tab === 'bxApplications' && <Applications />}
        {tab === 'langRegion' && <LanguageAndRegion />}
        {tab === 'large53' && <LargeSettings />}
        {tab === 'proxy52' && <ProxySettings />}
        {tab === 'performance51' && <HardwareSettings />}
        {tab === 'mediaEngine' && <EnginePreferences />}
        {tab === 'history' && <HistoryPreferences />}
        {tab === 'general' && (
          <>
            <ApplicationLanguage compact />
            <label className="field">
              {t('theme')}
              <select disabled>
                <option>{t('dark')}</option>
              </select>
            </label>
            <label className="field">
              {t('startup')}
              <select
                value={prefs.startup}
                onChange={(e) => update({ startup: e.target.value as Preferences['startup'] })}
              >
                {spaces.map((w) => (
                  <option value={w} key={w}>
                    {t(w)}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              {t('restore')}
              <input
                type="checkbox"
                checked={prefs.restore}
                onChange={(e) => update({ restore: e.target.checked })}
              />
            </label>
            <Button
              label="resetPrefs"
              className="secondary"
              onClick={() => {
                if (!configure(defaultPrefs.history)) return
                update(defaultPrefs)
                resetLayout()
              }}
            />
          </>
        )}
        {tab === 'interface' && (
          <>
            <label className="field">
              {t('scale')}
              <select value={prefs.scale} onChange={(e) => update({ scale: Number(e.target.value) })}>
                {[0.9, 1, 1.1, 1.25, 1.5].map((n) => (
                  <option key={n} value={n}>
                    {Math.round(n * 100)}%
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              {t('tooltips')}
              <input
                type="checkbox"
                checked={prefs.tooltips}
                onChange={(e) => update({ tooltips: e.target.checked })}
              />
            </label>
            <label className="field">
              {t('timelineHeight')} {height}px
              <Range
                label="timelineHeight"
                value={height}
                min={160}
                max={800}
                onChange={(n) => useLayoutStore.setState({ height: n })}
              />
            </label>
            <Button label="resetLayout" className="secondary" onClick={resetLayout} />
          </>
        )}
        {tab === 'playback' && (
          <>
            <label className="field">
              {t('defaultRate')}
              <select
                value={prefs.frameRate}
                onChange={(e) => update({ frameRate: Number(e.target.value) as Preferences['frameRate'] })}
              >
                {rates.map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <label className="field">
              {t('quality')}
              <Quality />
            </label>
            <TimelinePreferences />
          </>
        )}
        {tab === 'mediaCache' && <CacheSettings />}
        {tab === 'ai' && (
          <button
            onClick={() => {
              openDialog(null)
              openAI('settings')
            }}
          >
            {t('locAISettings')}
          </button>
        )}
        {tab === 'qaDashboard' && <Dashboard ko={prefs.lang === 'ko'} />}
        {tab === 'about' && <About />}
      </div>
    </div>
  )
}
export function Dialogs() {
  const [query, filter] = useState('')
  const t = useT(),
    { dialog } = useWorkspaceStore()
  const action = useLibrary((s) => s.action)
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (!dialog) {
      filter('')
      return
    }
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [dialog])
  if (!dialog) return null
  return (
    <dialog
      ref={ref}
      aria-label={t(dialog)}
      onCancel={(e) => {
        e.preventDefault()
        openDialog(null)
      }}
    >
      <header>
        <h2>{t(dialog === 'error' ? 'errorTitle' : dialog === 'properties' ? action : dialog)}</h2>
        <Button label="close" onClick={() => openDialog(null)}>
          <X />
        </Button>
      </header>
      <div className="dialogBody">
        {dialog === 'mediaEngine' && <EnginePreferences />}
        {dialog === 'mediaConverter' && <Converter />}
        {dialog === 'streamInfo' && <Information />}
        {dialog === 'processingQueue' && <ProcessingQueue />}
        {dialog === 'newProject' && <ProjectForm editing={false} />}
        {dialog === 'projectSettings' && <ProjectForm editing />}
        {['recovery54', 'versions54', 'previous54'].includes(dialog) && (
          <RecoveryCenter all={dialog === 'recovery54'} />
        )}
        {dialog === 'projectPerformance' && <ProjectTools />}
        {dialog === 'bxPanel' && <LinkedPanel />}
        {dialog === 'preferences' && <PreferencesForm />}
        {dialog === 'snapshot' && <Snapshot />}
        {dialog === 'monitorSettings' && <MonitorSettings />}

        {dialog === 'shortcuts' && (
          <>
            <input
              type="search"
              className="prefSearch"
              value={query}
              aria-label={t('locCommands')}
              placeholder={t('locCommands')}
              onChange={(e) => filter(e.target.value)}
            />
            {!query && <Bindings />}
          </>
        )}
        {dialog === 'shortcuts' &&
          Object.entries({
            ...shortcuts,
            motionEdit: 'Ctrl+U',
            motionNav: 'Alt+← / →',
            motionEase: 'F9',
            motionEnter: 'Shift+F9',
            motionExit: 'Ctrl+Shift+F9',
            motionCopy: 'Ctrl+C / X / V',
            motionAll: 'Ctrl+A',
            motionDelete: 'Delete',
            motionDuplicate: 'Ctrl+D / Alt+Drag',
            motionClear: 'Esc',
            sourcePlay: 'Space',
            trimOne: '← / →',
            trimFive: 'Alt + ← / →',
            trimTen: 'Shift + ← / →',
            dragCopy: 'Alt',
            dragBypass: 'Ctrl',
            dragAxis: 'Shift',
            cancelDrag: 'Esc'
          })
            .filter(([k, v]) => matches(query, k, v))
            .map(([k, v]) => (
              <div className="shortcut" key={k}>
                {t(k as Key)}
                <kbd>{v}</kbd>
              </div>
            ))}
        {(dialog === 'docs' || dialog === 'quick60' || dialog === 'trouble60' || dialog === 'licenses60') && (
          <Help key={dialog} kind={dialog} />
        )}
        {dialog === 'qaDashboard' && <Diagnostics />}
        {dialog === 'about' && <About />}
        {dialog === 'properties' && <Properties />}
        {dialog === 'importOptions' && <ImportOptions />}
        {dialog === 'report' && <Progress report />}
        {dialog.startsWith('history') && <HistoryDialogs key={dialog} />}
        {dialog === 'timeRemap' && <TimeDesk />}
        <TimelineDialogs key={'timeline' + dialog} />
        <FileDialogs key={'file-' + dialog} />
      </div>
    </dialog>
  )
}
