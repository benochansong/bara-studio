import { format as format55 } from '../../i18n/runtime'
import { useState } from 'react'
import { fileSize } from '../../../../shared/media'
import { openDialog, useWorkspaceStore, useProjectStore } from '../../stores/editor'
import { usePreferencesStore } from '../../stores/preferences'
import { useT, type Key } from '../../i18n'
import {
  changeSnapshot,
  clear,
  configure,
  historyDialog,
  jump,
  remember,
  useHistoryUI
} from '../../history/actions'
import { Button } from '../common/UI'
import s from './History.module.css'

export function HistoryPreferences() {
  const t = useT(),
    prefs = usePreferencesStore((x) => x.history),
    h = useProjectStore((x) => x.history)
  const selector = (
    key: 'steps' | 'memory' | 'maxSnapshots' | 'delay',
    title: Key,
    values: number[],
    unit = ''
  ) => (
    <label className="field">
      {t(title)}
      <select value={prefs[key]} onChange={(e) => configure({ ...prefs, [key]: Number(e.target.value) })}>
        {values.map((value) => (
          <option key={value} value={value}>
            {value}
            {unit}
          </option>
        ))}
      </select>
    </label>
  )
  const toggle = (key: 'merge' | 'selection' | 'switchSequence' | 'timestamps' | 'confirm', title: Key) => (
    <label className="field">
      {t(title)}
      <input
        type="checkbox"
        checked={prefs[key]}
        onChange={(e) => configure({ ...prefs, [key]: e.target.checked })}
      />
    </label>
  )
  return (
    <div className={s.settings}>
      {selector('steps', 'historySteps', [20, 50, 100, 200, 500, 1000])}
      {selector('memory', 'historyMemory', [64, 128, 256, 512, 1024], ' MB')}
      {selector('maxSnapshots', 'historyMaxSnapshots', [1, 3, 5, 10, 20, 50, 100])}
      {toggle('merge', 'historyMerge')}
      {selector('delay', 'historyDelay', [100, 200, 300, 400, 500, 750, 1000, 1500, 2000], ' ms')}
      {toggle('selection', 'historySelection')}
      {toggle('switchSequence', 'historySwitch')}
      {toggle('timestamps', 'historyTimes')}
      {toggle('confirm', 'historyConfirm')}
      <div className={s.summary}>
        <div>
          {t('historyStored')}
          <b>{h.entries.length}</b>
        </div>
        <div>
          {t('historyUndo')}
          <b>{h.cursor}</b>
        </div>
        <div>
          {t('historyRedo')}
          <b>{h.entries.length - h.cursor}</b>
        </div>
        <div>
          {t('historyBytes')}
          <b>{fileSize(h.bytes)}</b>
        </div>
        <div>
          {t('historySnapshots')}
          <b>{h.snapshots.length}</b>
        </div>
      </div>
    </div>
  )
}
export function HistoryDialogs() {
  const t = useT(),
    dialog = useWorkspaceStore((x) => x.dialog)
  const snapshots = useProjectStore((x) => x.history.snapshots),
    id = useHistoryUI((x) => x.itemId)
  const item = snapshots.find((i) => i.id === id)
  let i = 1
  const proposed = () => t('historySnapshot') + ' ' + String(i).padStart(2, '0')
  while (snapshots.some((a) => a.name === proposed())) i++
  const [name, setName] = useState(item?.name ?? proposed()),
    [description, describe] = useState(item?.description ?? ''),
    [also, include] = useState(false)
  const close = () => openDialog(null)
  if (dialog === 'historySettings') return <HistoryPreferences />
  if (dialog === 'historyInfo' && item)
    return (
      <>
        <div className={s.summary}>
          <b>{item.name}</b>
          <p>{item.description}</p>
          {format55().dateTime(item.time)} · {fileSize(item.bytes)}
          <div>{item.project.name}</div>
          {t('historySequences').replace('{n}', String(item.project.sequences.length))} ·{' '}
          {t('historyCount').replace('{n}', String(item.clips))}
        </div>
        <div className="actions">
          <Button
            className="secondary"
            label="historyRename"
            onClick={() => historyDialog('historyRename', item)}
          />
          <Button
            className={s.alert}
            label="historyDelete"
            onClick={() => historyDialog('historyDelete', item)}
          />
          <Button
            className="primary"
            label="historyRestore"
            onClick={() => historyDialog('historyRestore', item)}
          />
        </div>
      </>
    )
  const editing = dialog === 'historyCreate' || dialog === 'historyRename'
  if (!dialog) return null
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault()
        if (dialog === 'historyRestore' && item) {
          close()
          void jump(item)
          return
        }
        if (
          dialog === 'historyClear'
            ? clear(also)
            : dialog === 'historyCreate'
              ? remember(name, description)
              : item && changeSnapshot(item, editing ? { name, description } : undefined)
        )
          close()
      }}
    >
      {editing ? (
        <>
          <label className="field">
            {t('historyName')}
            <input
              autoFocus
              onFocus={(e) => e.target.select()}
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="field">
            {t('historyDescribe')}
            <textarea maxLength={500} value={description} onChange={(e) => describe(e.target.value)} />
          </label>
          <p>{t('historyLost')}</p>
        </>
      ) : dialog === 'historyClear' ? (
        <>
          <p>{t('historyPrompt')}</p>
          {snapshots.length > 0 && (
            <label className="field">
              {t('historyClearAlso')}
              <input type="checkbox" checked={also} onChange={(e) => include(e.target.checked)} />
            </label>
          )}
        </>
      ) : (
        <>
          <strong style={{ overflowWrap: 'anywhere' }}>{item?.name}</strong>
          <p>{t(dialog === 'historyDelete' ? 'historyConfirmDelete' : 'historyConfirmRestore')}</p>
        </>
      )}
      <div className="actions">
        <Button label="cancel" className="secondary" onClick={close} />
        <Button type="submit" label={dialog} className="primary" disabled={editing && !name.trim()} />
      </div>
    </form>
  )
}
