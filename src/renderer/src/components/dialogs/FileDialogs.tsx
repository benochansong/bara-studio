import { Guidance } from '../../i18n/Guidance'
import { format as format55 } from '../../i18n/runtime'
import { relink, pickMedia, useLibrary } from '../../features/media'
import { useState } from 'react'
import { confirm, openProject, useFiles } from '../../features/projects'
import { openDialog, useProjectStore, useWorkspaceStore } from '../../stores/editor'
import { useT } from '../../i18n'
import { Button } from '../common/UI'
export function FileDialogs() {
  const t = useT()
  const { dialog, error, detail } = useWorkspaceStore()
  const { backups, drops } = useFiles()
  const { project, offline } = useProjectStore()
  const [ignored, ignore] = useState<string[]>([])
  const matches = useLibrary((s) => s.matches)
  const missing = project.mediaAssets.filter((a) => offline.includes(a.id) && !ignored.includes(a.id))
  if (dialog === 'discard')
    return (
      <div className="actions">
        <Button label="cancel" className="secondary" onClick={() => openDialog(null)} />
        <Button label="discardAction" className="secondary" onClick={() => confirm(false)} />
        <Button label="save" autoFocus className="primary" onClick={() => confirm(true)} />
      </div>
    )
  if (dialog === 'error')
    return (
      <>
        <p role="alert">{t(error)}</p>
        <Guidance code={error} detail={detail} />
      </>
    )
  if (dialog === 'mixed')
    return (
      <div className="actions">
        <Button label="open" className="secondary" onClick={() => openDialog('choose')} />
        <Button
          label="import"
          className="primary"
          onClick={() => {
            openDialog(null)
            void pickMedia(
              false,
              drops.filter((f) => !f.name.toLowerCase().endsWith('.barastudio'))
            )
          }}
        />
      </div>
    )
  if (dialog === 'choose')
    return drops
      .filter((f) => f.name.toLowerCase().endsWith('.barastudio'))
      .map((f, i) => (
        <button
          className="btn"
          key={i}
          onClick={() => {
            openDialog(null)
            void openProject(f)
          }}
        >
          {f.name}
        </button>
      ))
  if (dialog === 'backups')
    return (
      <>
        <p>{t(backups.length ? 'backupHint' : 'noBackups')}</p>
        {backups.map((b) => (
          <div className="shortcut" key={b.id}>
            <div>
              {format55().dateTime(b.date)}
              <p>{format55().bytes(b.bytes)}</p>
            </div>
            <Button
              label="backup"
              className="secondary"
              onClick={() => {
                openDialog(null)
                void openProject({ op: 'backup', id: b.id })
              }}
            >
              {t('restoreBackup')}
            </Button>
          </div>
        ))}
      </>
    )
  if (dialog === 'missingMedia')
    return (
      <>
        {matches.length > 0 && <p>{t('moreMatches')}</p>}
        {missing.map((a) => (
          <div className="shortcut" key={a.id}>
            <span data-tip={a.absolutePath}>
              {a.name}
              {matches.includes(a.id) ? ' ✓' : ''}
            </span>
            <Button label="locateFile" className="secondary" onClick={() => relink(a)}>
              {t('relink')}
            </Button>
            <Button
              label="ignore"
              onClick={() => {
                ignore([...ignored, a.id])
                if (missing.length === 1) openDialog(null)
              }}
            />
          </div>
        ))}
        <div className="actions">
          <Button label="ignoreAll" onClick={() => openDialog(null)} />
        </div>
      </>
    )
  return null
}
