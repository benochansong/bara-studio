import { useState, useEffect } from 'react'
import { X, FolderInput } from 'lucide-react'
import { fileSize, type CacheInfo, type Collision } from '../../../../shared/media'
import { mediaTypes } from '../../../../shared/project'
import { useT, type Key } from '../../i18n'
import { openDialog, useProjectStore, useWorkspaceStore } from '../../stores/editor'
import {
  cancelImport,
  defaultScan,
  included,
  media,
  schedule,
  startImport,
  useLibrary,
  useQueue
} from '../../features/media'
import { Button } from '../common/UI'
import s from './Media.module.css'
export function ImportOptions() {
  const t = useT()
  const files = useQueue((s) => s.files)
  const path = useProjectStore((s) => s.path)
  const [options, set] = useState(defaultScan)
  const batch = included(files, options)
  const count = batch.length
  const folder = files.some((f) => f.folders.length > 0)
  const size = fileSize(batch.reduce((n, f) => n + f.bytes, 0))
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault()
        void startImport(options)
      }}
    >
      <strong className="inline">
        <FolderInput />
        {count} {t('items')} · {size}
      </strong>
      <label className="field">
        {t('mode')}
        <select
          value={options.copy ? 'copy' : 'link'}
          onChange={(e) => set({ ...options, copy: e.target.value === 'copy' })}
        >
          <option value="link">{t('linkFiles')}</option>
          <option value="copy">{t('copyMedia')}</option>
        </select>
      </label>
      {options.copy && (
        <>
          <p>
            {path
              ? t('copyLocation') +
                ' · ' +
                path.slice(0, Math.max(path.lastIndexOf('\\'), path.lastIndexOf('/')) + 1) +
                'Media / Subtitles · ' +
                size
              : t('needsSave')}
          </p>
          <label className="field">
            {t('collision')}
            <select
              value={options.collision}
              onChange={(e) => set({ ...options, collision: e.target.value as Collision })}
            >
              {(['autoRename', 'skip', 'cancel'] as const).map((k) => (
                <option value={k} key={k}>
                  {t(k)}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      <div className="options">
        {(['recursive', 'structure', 'skipDuplicates'] as const).map(
          (k) =>
            (folder || k === 'skipDuplicates') && (
              <label key={k} className="inline">
                <input
                  type="checkbox"
                  checked={options[k]}
                  onChange={(e) => set({ ...options, [k]: e.target.checked })}
                />
                {t(k)}
              </label>
            )
        )}
      </div>
      <div className="options">
        {mediaTypes.map((type) => (
          <label className="inline" key={type}>
            <input
              type="checkbox"
              checked={options.types.includes(type)}
              onChange={(e) =>
                set({
                  ...options,
                  types: e.target.checked ? [...options.types, type] : options.types.filter((k) => k !== type)
                })
              }
            />
            {t(type === 'video' ? 'videoFiles' : type)}
          </label>
        ))}
      </div>
      <div className={s.log}>
        {batch.slice(0, 100).map((f) => (
          <div key={f.token}>
            <span>{f.name}</span>
            <small>{f.problem ? t(f.problem as Key) : fileSize(f.bytes)}</small>
          </div>
        ))}
        {count > 100 && '…'}
      </div>
      <div className="actions">
        <Button label="cancel" className="secondary" onClick={() => openDialog(null)} />
        <button className="btn primary" disabled={count === 0 || (!path && options.copy)}>
          {t('import')}
        </button>
      </div>
    </form>
  )
}
export function Progress({ report = false }: { report?: boolean }) {
  const t = useT(),
    q = useQueue()
  const dialog = useWorkspaceStore((s) => s.dialog)
  if (!report && (q.stage === 'waiting' || dialog)) return null
  const counts =
    t('imported') +
    ' ' +
    q.imported +
    ' · ' +
    t('skipped') +
    ' ' +
    q.skipped +
    ' · ' +
    t('failed') +
    ' ' +
    q.failed
  return (
    <div className={report ? '' : s.progress} data-testid="progress">
      <div className="inline">
        <strong>{t(q.stage)}</strong>
        <span className="spacer" />
        {q.stage === 'scan' ? q.scanned : q.done + ' / ' + q.total}
        {q.active ? (
          <Button label="cancel" onClick={cancelImport} />
        ) : (
          !report && (
            <Button label="close" onClick={() => useQueue.setState({ stage: 'waiting' })}>
              <X />
            </Button>
          )
        )}
      </div>
      {q.active && (
        <>
          <progress max={q.total || 1} value={q.total ? q.done : undefined} />
          <small>{q.file}</small>
        </>
      )}
      <div className="inline">
        {counts}
        {!report && !q.active && <Button label="report" onClick={() => openDialog('report')} />}
      </div>
      {report && (
        <div className={s.log}>
          {q.notes.map((n, i) => (
            <div key={i}>
              <span>{n.name}</span>
              <small>{t(n.issue)}</small>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
export function CacheSettings() {
  const t = useT(),
    [cache, set] = useState<CacheInfo>()
  const [fail, error] = useState(false)
  async function update(op: 'cache' | 'clearCache' | 'limit', mb = 1024) {
    const res = await media(op === 'limit' ? { op, mb } : { op })
    error(!!res.issue)
    if (res.cache) set(res.cache)
    if (op === 'clearCache') useLibrary.setState((s) => ({ version: s.version + 1 }))
  }
  useEffect(() => {
    void update('cache')
  }, [])
  const assets = useProjectStore((s) => s.project.mediaAssets)
  return (
    <>
      {cache && (
        <>
          <strong>{t('cacheLocation')}</strong>
          <small style={{ overflowWrap: 'anywhere', userSelect: 'text' }}>{cache.path}</small>
          <label className="field">
            {t('cacheSize')}
            <span>{fileSize(cache.size)}</span>
          </label>
          <label className="field">
            {t('cacheLimit')}
            <select value={cache.mb} onChange={(e) => update('limit', Number(e.target.value))}>
              {[64, 256, 512, 1024, 2048, 4096, 8192].map((mb) => (
                <option key={mb} value={mb}>
                  {mb} MB
                </option>
              ))}
            </select>
          </label>
          <Button label="clearCache" className="secondary" onClick={() => update('clearCache')} />
          <Button
            label="regenerateAll"
            className="secondary"
            onClick={() =>
              schedule(
                assets.filter((a) => ['image', 'video'].includes(a.type)).map((a) => a.id),
                true
              )
            }
          />
        </>
      )}
      {fail && <p>{t('cacheError')}</p>}
    </>
  )
}
