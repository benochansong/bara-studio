import { format as format55 } from '../../i18n/runtime'
import { originLabel, traceMedia } from '../../../../shared/imageGen/origin'
import { ko } from '../engine/state'
import { useState } from 'react'
import { type Bin, labels, type MediaAsset } from '../../../../shared/project'
import { duration, fileSize } from '../../../../shared/media'
import { useT, type Key } from '../../i18n'
import { modify, openDialog, useProjectStore, useSelectionStore } from '../../stores/editor'
import { binPath, changeBin, createBin, usedAssets } from '../../features/library'
import { media, removeAssets, schedule, useLibrary, useProcessing } from '../../features/media'
import { Button } from '../common/UI'
import s from './Media.module.css'

function Destination({
  bins,
  value,
  change
}: {
  bins: Bin[]
  value: string | null
  change: (v: string | null) => void
}) {
  const t = useT()
  return (
    <label className="field">
      {t('bin')}
      <select aria-label={t('bin')} value={value ?? ''} onChange={(e) => change(e.target.value || null)}>
        <option value="">{t('allMedia')}</option>
        {bins.map((b) => (
          <option key={b.id} value={b.id}>
            {binPath(bins, b.id)
              .map((f) => f.name)
              .join(' / ')}
          </option>
        ))}
      </select>
    </label>
  )
}
function BinEditor() {
  const t = useT()
  const { action, bin } = useLibrary()
  const project = useProjectStore((s) => s.project)
  const current = useSelectionStore((s) => s.folderId)
  const [parent, set] = useState(action === 'subBin' ? (bin?.id ?? null) : bin ? bin.parentId : current)
  const [name, rename] = useState(
    action === 'subBin' ? '' : (bin?.name ?? '') + (action === 'duplicateBin' ? ' 2' : '')
  )
  const inner = bin
    ? project.folders
        .filter((b) => binPath(project.folders, b.id).some((x) => x.id === bin.id))
        .map((b) => b.id)
    : []
  const ids = project.mediaAssets.filter((a) => inner.includes(a.folderId ?? '')).map((a) => a.id)
  const used = usedAssets(project)
  const refs = ids.reduce((n, id) => n + (used.get(id) ?? 0), 0)
  const close = () => {
    openDialog(null)
    if (action === 'deleteBin') useSelectionStore.setState({ folderId: bin?.parentId ?? null })
  }
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault()
        if (!name.trim()) return
        if (!bin || action === 'subBin') {
          if (
            !modify((p) => ({ folders: [...p.folders, createBin(name.trim(), parent)] }), {
              type: 'bin',
              label: 'newBin',
              name: name.trim()
            })
          )
            return
        } else {
          const patch = changeBin(project, bin.id, action, name.trim(), parent)
          if (!modify(() => patch, { type: 'bin', label: action, name: name.trim() })) return
          if (action === 'duplicateBin') {
            const copies = patch.mediaAssets?.slice(project.mediaAssets.length) ?? []
            void Promise.all(
              copies.map(async (a, i) => {
                await media({ op: 'clone', id: ids[i], newId: a.id })
                schedule([a.id], true)
              })
            )
          }
        }
        close()
      }}
    >
      {action === 'deleteBin' ? (
        <>
          <strong>
            {bin?.name} · {ids.length} {t('items')}
          </strong>
          <p>{t('originalSafe')}</p>
          {refs > 0 && (
            <strong className="warn">
              {t('usedWarning')} ({refs})
            </strong>
          )}
          <Button label="moveParent" className="secondary" type="submit" />
          {!refs && (
            <Button
              label="removeMedia"
              className="secondary"
              onClick={() => {
                removeAssets(ids, inner)
                close()
              }}
            />
          )}
          <Button label="cancel" onClick={close} />
        </>
      ) : (
        <>
          {action !== 'moveBin' && (
            <label className="field">
              {t('folderName')}
              <input
                autoFocus
                required
                maxLength={150}
                value={name}
                onChange={(e) => rename(e.target.value)}
              />
            </label>
          )}
          {['newBin', 'subBin'].includes(action) && (
            <label className="field">
              {t('binTemplate')}
              <select defaultValue="" onChange={(e) => rename(e.target.value)}>
                <option value="">—</option>
                {(
                  [
                    'videoFiles',
                    'image',
                    'audio',
                    'narration',
                    'music',
                    'soundEffects',
                    'subtitle',
                    'graphics',
                    'aiGenerated',
                    'stock'
                  ] as Key[]
                ).map((k) => (
                  <option key={k}>{t(k)}</option>
                ))}
              </select>
            </label>
          )}
          {!['duplicateBin', 'renameBin'].includes(action) && (
            <Destination
              bins={project.folders.filter((b) => action !== 'moveBin' || !inner.includes(b.id))}
              value={parent}
              change={set}
            />
          )}
          <div className="actions">
            <Button label="cancel" className="secondary" onClick={close} />
            <button disabled={!name.trim()} className="btn primary">
              {t(action === 'newBin' || action === 'subBin' ? 'create' : 'apply')}
            </button>
          </div>
        </>
      )}
    </form>
  )
}
import { converter } from '../engine/state'
function Technical({ a }: { a: MediaAsset }) {
  const t = useT(),
    m = a.metadata
  const offline = useProjectStore((s) => s.offline.includes(a.id))
  const availability = useProcessing((s) => s.availability[a.id])
  const fields: Partial<Record<Key, string | number | null>> = {
    originalName: a.originalName,
    byType: t(a.type),
    path: a.absolutePath,
    bytes: fileSize(a.bytes),
    importedAt: a.importedAt && format55().dateTime(a.importedAt),
    modifiedAt: format55().dateTime(a.modifiedAt),
    availability: t(
      offline ? (availability && availability !== 'online' ? availability : 'offline') : 'online'
    ),
    format: m.format,
    ...(['video', 'image'].includes(a.type)
      ? { resolution: m.width ? m.width + ' × ' + m.height : null, aspect: m.aspectRatio?.toFixed(3) }
      : {}),
    ...(a.type === 'image'
      ? { alpha: m.hasAlpha === null ? null : t(m.hasAlpha ? 'yes' : 'no') }
      : { length: m.duration === null ? null : duration(m.duration) + ' · ' + m.duration.toFixed(3) + ' s' }),
    ...(a.type === 'video' ? { rate: m.frameRate, rotation: m.rotation } : {}),
    ...(['video', 'audio'].includes(a.type)
      ? {
          sampleRate: m.sampleRate,
          channels: m.channels,
          codec: m.codec,
          bitrate: m.bitrate && Math.round(m.bitrate)
        }
      : {}),
    ...(a.type === 'subtitle' ? { cueCount: m.cueCount, encoding: m.encoding } : {})
  }
  return (
    <div className={s.technical}>
      {Object.entries(fields).map(([key, value]) => (
        <div key={key}>
          <span>{t(key as Key)}</span>
          <span>{value ?? '—'}</span>
        </div>
      ))}
    </div>
  )
}
export function Properties() {
  const { bin, action, selected } = useLibrary()
  if (bin || action === 'newBin') return <BinEditor />
  return <AssetEditor ids={selected} action={action} />
}
function AssetEditor({ ids, action }: { ids: string[]; action: Key }) {
  const t = useT()
  const p = useProjectStore((s) => s.project)
  const offline = useProjectStore((s) => s.offline)
  const [a, set] = useState(() => p.mediaAssets.find((a) => a.id === ids[0])!)
  const [tags, tag] = useState(a?.tags.join(', ') ?? '')
  const [tab, select] = useState<Key>(action === 'properties' ? 'general' : 'organization')
  const close = () => openDialog(null)
  if (!a) return null
  const origin = traceMedia(p, a.id, offline)
  const used = usedAssets(p),
    refs = ids.reduce((n, id) => n + (used.get(id) ?? 0), 0)
  if (action === 'removeMedia')
    return (
      <>
        <strong>
          {ids.length} {t('items')}
        </strong>
        <p>{t('originalSafe')}</p>
        {refs > 0 && (
          <p className="warn">
            {t('usedWarning')} ({refs})
          </p>
        )}
        <div className="actions">
          <Button label="cancel" className="secondary" onClick={close} />
          {!refs && (
            <Button
              className="primary"
              label="removeMedia"
              onClick={() => {
                removeAssets(ids)
                close()
              }}
            />
          )}
        </div>
      </>
    )
  const parts = [
    ...new Set(
      tags
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean)
    )
  ]
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault()
        if (!a.name.trim()) return
        if (
          !modify(
            (p) => ({
              mediaAssets: p.mediaAssets.map((item) =>
                !ids.includes(item.id)
                  ? item
                  : {
                      ...item,
                      ...(ids.length === 1
                        ? {
                            name: a.name.trim(),
                            source: a.source,
                            license: a.license,
                            attribution: a.attribution,
                            favorite: a.favorite
                          }
                        : {}),
                      ...(ids.length === 1 || action === 'editNotes' ? { notes: a.notes } : {}),
                      ...(ids.length === 1 || action === 'editTags' ? { tags: parts } : {}),
                      ...(ids.length === 1 || action === 'toBin' ? { folderId: a.folderId } : {}),
                      ...(ids.length === 1 || action === 'labelColor' ? { labelColor: a.labelColor } : {})
                    }
              )
            }),
            { type: 'asset', label: action, name: a.name }
          )
        )
          return
        close()
      }}
    >
      {action === 'properties' && (
        <div className="inline">
          {(['general', 'organization', 'sourceInfo'] as Key[]).map((k) => (
            <Button key={k} label={k} active={k === tab} onClick={() => select(k)} />
          ))}
        </div>
      )}
      {tab === 'general' && (
        <>
          <Technical a={a} />
          <Button label="streamInfo" onClick={() => converter('probe', a.id)} />
        </>
      )}
      {tab === 'sourceInfo' && (
        <>
          <label className="field">
            {t('sourceType')}
            {(a.type === 'video' || a.type === 'image') && (
              <small>
                {originLabel(origin.kind, ko())} {origin.job?.slice(0, 8)}
              </small>
            )}
            <select
              disabled={!!origin.job}
              value={a.source.type}
              onChange={(e) =>
                set({ ...a, source: { ...a.source, type: e.target.value as MediaAsset['source']['type'] } })
              }
            >
              {(['local', 'aiGenerated', 'stock'] as const).map((k) => (
                <option value={k} key={k}>
                  {t(k)}
                </option>
              ))}
            </select>
          </label>
          {!origin.job && a.source.type === 'local' && (a.type === 'video' || a.type === 'image') && (
            <label className="field">
              {ko() ? '자료 분류' : 'Source category'}
              <select
                value={a.source.role ?? ''}
                onChange={(e) =>
                  set({
                    ...a,
                    source: {
                      ...a.source,
                      role: (e.target.value || undefined) as MediaAsset['source']['role']
                    }
                  })
                }
              >
                <option value="">{ko() ? '자동' : 'Auto'}</option>
                {(['Motion Graphic', '3D Simulation', 'Document Reference'] as const).map((k) => (
                  <option value={k} key={k}>
                    {originLabel(k, ko())}
                  </option>
                ))}
              </select>
            </label>
          )}
          {(['url', 'creator', 'usage'] as const).map((k) => (
            <label className="field" key={k}>
              {t(k)}
              <input
                maxLength={512}
                value={a.source[k]}
                onChange={(e) => set({ ...a, source: { ...a.source, [k]: e.target.value } })}
              />
            </label>
          ))}
          {(['license', 'attribution'] as const).map((k) => (
            <label className="field" key={k}>
              {t(k)}
              <input maxLength={512} value={a[k]} onChange={(e) => set({ ...a, [k]: e.target.value })} />
            </label>
          ))}
        </>
      )}
      {tab === 'organization' && (
        <>
          {ids.length === 1 && (
            <label className="field">
              {t('displayName')}
              <input
                autoFocus={action === 'rename'}
                value={a.name}
                required
                maxLength={255}
                onFocus={(e) => e.target.select()}
                onChange={(e) => set({ ...a, name: e.target.value })}
              />
            </label>
          )}
          {(ids.length === 1 || action === 'toBin') && (
            <Destination bins={p.folders} value={a.folderId} change={(folderId) => set({ ...a, folderId })} />
          )}
          {(ids.length === 1 || action === 'editTags') && (
            <label className="field">
              {t('tags')}
              <input
                autoFocus={action === 'editTags'}
                value={tags}
                placeholder="A, B, C"
                onChange={(e) => tag(e.target.value)}
              />
            </label>
          )}
          {(ids.length === 1 || action === 'labelColor') && (
            <label className="field">
              {t('labelColor')}
              <select
                value={a.labelColor}
                onChange={(e) => set({ ...a, labelColor: e.target.value as MediaAsset['labelColor'] })}
              >
                {labels.map((k) => (
                  <option key={k} value={k}>
                    {t(k)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {(ids.length === 1 || action === 'editNotes') && (
            <label className="field">
              {t('notes')}
              <textarea
                maxLength={4000}
                value={a.notes}
                onChange={(e) => set({ ...a, notes: e.target.value })}
              />
            </label>
          )}
          {ids.length === 1 && (
            <label className="field">
              {t('favorites')}
              <input
                type="checkbox"
                checked={a.favorite}
                onChange={(e) => set({ ...a, favorite: e.target.checked })}
              />
            </label>
          )}
        </>
      )}
      <div className="actions">
        <Button label="cancel" className="secondary" onClick={close} />
        <button
          className="btn primary"
          disabled={!a.name.trim() || parts.length > 128 || parts.some((p) => p.length > 128)}
        >
          {t('apply')}
        </button>
      </div>
    </form>
  )
}
