import { monitor } from '../../recovery/state'
import { Upload } from 'lucide-react'
import { pickMedia, useQueue } from '../../features/media'
import { useEffect, useState } from 'react'
import { api, closeWindow, openProject, useFiles } from '../../features/projects'
import { openDialog, useProjectStore, useWorkspaceStore } from '../../stores/editor'
import { useT } from '../../i18n'
export function ProjectEvents() {
  useEffect(monitor, [])
  const [drag, set] = useState(0)
  const t = useT()
  const pending = useFiles((s) => s.pending)
  useEffect(() => {
    void api({ op: 'init' }).then((r) => useFiles.setState({ location: r.location ?? '' }))
    const scan = window.studio?.onScan((scanned) => useQueue.setState({ scanned }))
    const off = window.studio?.onClose(closeWindow)
    const sync = () => {
      const s = useProjectStore.getState()
      window.studio?.setProtected(s.dirty || s.status === 'saving' || useFiles.getState().pending)
    }
    const sub = useProjectStore.subscribe(sync)
    const block = useFiles.subscribe(sync)
    const enter = (e: DragEvent) => {
      e.preventDefault()
      if (e.target instanceof Element && e.target.closest('[data-testid="timeline-scroll"]')) {
        set(0)
        return
      }
      if (e.dataTransfer?.types.includes('Files')) set(e.dataTransfer.items.length || 1)
    }
    const leave = (e: DragEvent) => {
      if (!e.relatedTarget) set(0)
    }
    const drop = (e: DragEvent) => {
      e.preventDefault()
      set(0)
      if (useWorkspaceStore.getState().dialog) return
      const all = Array.from(e.dataTransfer?.files ?? [])
      const files = all.filter((f) => f.name.toLowerCase().endsWith('.barastudio'))
      if (!all.length) return
      if (files.length && files.length !== all.length) {
        useFiles.setState({ drops: all })
        openDialog('mixed')
      } else if (files.length === 1) void openProject(files[0])
      else if (files.length) {
        useFiles.setState({ drops: files })
        openDialog('choose')
      } else void pickMedia(false, all)
    }
    window.addEventListener('dragover', enter)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    return () => {
      off?.()
      scan?.()
      sub()
      block()
      window.removeEventListener('dragover', enter)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
    }
  }, [])
  const name = useProjectStore((s) => s.project.name),
    dirty = useProjectStore((s) => s.dirty)
  useEffect(() => {
    document.title = t('brand') + ' — ' + name + (dirty ? ' *' : '')
  }, [name, dirty, t])
  return drag || pending ? (
    <div className="drop">
      {drag ? (
        <>
          <Upload size={36} />
          {t('dropMedia')} · {drag}
          <small>{t('drop')}</small>
        </>
      ) : (
        '…'
      )}
    </div>
  ) : null
}
