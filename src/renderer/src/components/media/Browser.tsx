import {
  useState,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
  type KeyboardEvent,
  type MouseEvent
} from 'react'
import {
  LayoutGrid,
  List,
  Search,
  Folder,
  FolderPlus,
  FolderInput,
  Filter as FilterIcon,
  Plus,
  ArrowDownWideNarrow,
  PanelLeftClose,
  MoreHorizontal,
  ChevronRight,
  ChevronDown,
  ArrowUpDown,
  X
} from 'lucide-react'
import type { Bin, MediaAsset } from '../../../../shared/project'
import { fileSize } from '../../../../shared/media'
import { useT, type Key } from '../../i18n'
import { modify, openDialog, showError, useProjectStore, useSelectionStore } from '../../stores/editor'
import { commands, togglePanel } from '../../features/commands'
import {
  selectAssets,
  useLibrary,
  pickMedia,
  showMediaDialog,
  openSource,
  relink,
  media,
  schedule,
  useProcessing
} from '../../features/media'
import { sortedAssets, filters, columns, binPath, type Filter, type Column } from '../../features/library'
import { showStudio } from '../../scene3d/controller'
import { Box, Layers as CanvasIcon } from 'lucide-react'
import { openLinked } from '../../exchange/controller'
import { Button, Range } from '../common/UI'
import { VirtualMedia } from './VirtualMedia'
import s from './Media.module.css'

import { engineMenus, converter } from '../engine/state'
import { addMedia } from '../../timeline/actions'
interface Menu {
  ids?: string[]
  left: number
  top: number
  bin?: Bin
  asset?: MediaAsset
}
function Actions({ menu, close }: { menu: Menu; close: () => void }) {
  const t = useT(),
    selected = useLibrary((s) => s.selected)
  const offline = useProjectStore((s) => s.offline)
  const { bin, asset } = menu
  const multi = selected.length > 1
  const entries: Key[] = bin
    ? ['subBin', 'renameBin', 'duplicateBin', 'moveBin', 'deleteBin']
    : asset
      ? [
          'openSource',
          ...(asset.type === 'image' ? (['bxEdit', 'bxPanel'] as Key[]) : []),
          'addTimeline',
          'atHead',
          'appendSeq',
          'videoOnly',
          'audioOnly',
          'monitor',
          'rename',
          'properties',
          asset.favorite ? 'unfavorite' : 'favorite',
          'toBin',
          'labelColor',
          'editTags',
          'editNotes',
          'reveal',
          'copyPath',
          'relink',
          'refresh',
          'regenerate',
          'removeMedia',
          ...(Object.keys(engineMenus) as Key[])
        ]
      : [
          'import',
          'bxImport',
          'bxPanel',
          'scImport',
          'scStudio',
          'importFolder',
          'newBin',
          'contain',
          'cover',
          'report'
        ]
  function run(k: Key) {
    close()
    if (bin) return showMediaDialog(k, bin)
    if (!asset) {
      if (k === 'contain' || k === 'cover') useLibrary.setState({ fit: k })
      else if (k === 'report') openDialog('report')
      else commands[k]?.()
      return
    }
    if (k === 'bxEdit' || k === 'bxPanel') return openLinked(k === 'bxEdit' ? 'edit' : 'links', asset.id)
    if (engineMenus[k]) return converter(engineMenus[k], asset.id)
    switch (k) {
      case 'addTimeline':
      case 'atHead':
      case 'appendSeq':
      case 'videoOnly':
      case 'audioOnly':
        return addMedia(menu.ids?.length ? menu.ids : [asset.id], k)
      case 'openSource':
      case 'monitor':
        return openSource(asset.id)
      case 'favorite':
      case 'unfavorite':
        return modify(
          (p) => ({
            mediaAssets: p.mediaAssets.map((a) =>
              selected.includes(a.id) ? { ...a, favorite: k === 'favorite' } : a
            )
          }),
          { type: 'asset', label: k }
        )
      case 'reveal':
      case 'copyPath':
        return void media({ op: k, id: asset.id }).then((r) => {
          if (r.issue) showError('ioError', r.issue)
        })
      case 'relink':
        return void relink(asset)
      case 'regenerate':
      case 'refresh':
        return schedule(selected, true)
      default:
        showMediaDialog(k)
    }
  }
  return (
    <div
      className={s.context}
      role="menu"
      style={{ left: menu.left, top: menu.top }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {entries.map((k) => {
        const disabled =
          !!asset &&
          ((multi &&
            ['openSource', 'monitor', 'properties', 'rename', 'reveal', 'copyPath', 'relink'].includes(k)) ||
            (offline.includes(asset.id) && ['monitor', 'reveal', 'refresh', 'regenerate'].includes(k)) ||
            (k === 'videoOnly' && asset.type === 'audio') ||
            (k === 'audioOnly' && (asset.type === 'image' || asset.metadata.hasAudio === false)) ||
            (k === 'regenerate' && !['image', 'video'].includes(asset.type)))
        return (
          <button
            key={k}
            disabled={disabled}
            data-tip={
              disabled ? t(offline.includes(asset!.id) ? 'offline' : 'unavailableSelection') : undefined
            }
            onClick={() => run(k)}
          >
            {t(k)}
          </button>
        )
      })}
    </div>
  )
}
export function Browser({ wide, art }: { wide: boolean; art: ReactNode }) {
  const t = useT()
  const project = useProjectStore((s) => s.project),
    offline = useProjectStore((s) => s.offline)
  const folderId = useSelectionStore((s) => s.folderId)
  const selected = useLibrary((s) => s.selected)
  const [grid, setGrid] = useState(true),
    [query, search] = useState(''),
    [term, debounce] = useState('')
  const [size, scale] = useState(wide ? 165 : 91)
  const [sort, order] = useState<Column>('importedAt'),
    [desc, reverse] = useState(true)
  const [filter, apply] = useState<Filter>('allMedia')
  const revealId = useLibrary((s) => s.revealId)
  useEffect(() => {
    if (revealId) {
      apply('allMedia')
      search(project.mediaAssets.find((a) => a.id === revealId)?.name ?? '')
      useLibrary.setState({ revealId: null })
    }
  }, [revealId, project.mediaAssets])
  const [menu, context] = useState<Menu | null>(null)
  const [expanded, expand] = useState<string[]>([])
  const input = useRef<HTMLInputElement>(null)
  const tasks = useProcessing((s) => s.tasks)
  const remaining = Object.values(tasks).filter((v) => v === 'pending' || v === 'analyzing').length
  const folders = project.folders
  const path = binPath(folders, folderId)
  const files = useMemo(
    () => sortedAssets(project, folderId, term, filter, sort, desc, offline),
    [project, folderId, term, filter, sort, desc, offline]
  )
  const selection = useMemo(() => {
    const ids = new Set(selected)
    return project.mediaAssets.filter((a) => ids.has(a.id))
  }, [project.mediaAssets, selected])
  useEffect(() => {
    const timer = setTimeout(() => debounce(query), 130)
    return () => clearTimeout(timer)
  }, [query])
  useEffect(() => {
    const close = () => context(null)
    window.addEventListener('pointerdown', close)
    return () => window.removeEventListener('pointerdown', close)
  }, [])
  function navigate(id: string | null) {
    useSelectionStore.setState({ folderId: id })
    selectAssets([])
    search('')
    apply('allMedia')
  }
  function popup(e: MouseEvent, bin?: Bin, asset?: MediaAsset) {
    e.preventDefault()
    const zoom =
      document.getElementById('studio')!.getBoundingClientRect().width /
      document.getElementById('studio')!.offsetWidth
    context({
      left: Math.min(e.clientX / zoom, innerWidth / zoom - 212),
      top: Math.max(6, Math.min(e.clientY / zoom, innerHeight / zoom - (asset ? 570 : 190))),
      bin,
      asset
    })
  }
  function keys(e: KeyboardEvent) {
    if ((e.target as Element).closest('input,select,textarea')) return
    if ((e.target as Element).closest('button:not([data-asset])') && e.key === 'Enter') return
    const key = e.key.toLowerCase()
    if (e.ctrlKey && key === 'a') selectAssets(files.map((f) => f.id))
    else if (e.ctrlKey && key === 'f') input.current?.focus()
    else if (e.key === 'Escape') {
      if (menu) context(null)
      else selectAssets([])
    } else if (key === 'delete' && selected.length) showMediaDialog('removeMedia')
    else if (key === 'f2' && selected.length === 1) showMediaDialog('rename')
    else if (key === 'enter' && selected.length) openSource(selected[0])
    else return
    e.stopPropagation()
    e.preventDefault()
  }
  function tree(id: string | null, depth = 0): ReactNode {
    return folders
      .filter((f) => f.parentId === id)
      .map((b) => {
        const show = expanded.includes(b.id)
        return (
          <div key={b.id}>
            <div
              className={s.bin}
              style={{ paddingLeft: depth * 11 }}
              data-active={folderId === b.id}
              onContextMenu={(e) => popup(e, b)}
            >
              <button onClick={() => expand(show ? expanded.filter((v) => v !== b.id) : [...expanded, b.id])}>
                {show ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              </button>
              <button onClick={() => navigate(b.id)} data-tip={b.name}>
                <Folder size={14} />
                <span>{b.name}</span>
              </button>
              <button aria-label={t('more')} onClick={(e) => popup(e, b)}>
                <MoreHorizontal size={14} />
              </button>
            </div>
            {show && tree(b.id, depth + 1)}
          </div>
        )
      })
  }
  return (
    <div className={s.browser} onKeyDown={keys} tabIndex={-1} data-testid="library">
      <div className="panelHeading">
        <h2>{t(wide ? 'library' : 'media')}</h2>
        <span className="spacer" />
        <Button label="import" className={wide ? 'primary' : ''} onClick={() => pickMedia()}>
          <Plus />
          {wide && t('import')}
        </Button>
        <Button label="scStudio" data-testid="scene-open" onClick={() => showStudio()}>
          <Box size={15} />
        </Button>
        <Button label="bxPanel" data-testid="canvas-links" onClick={() => openLinked('links')}>
          <CanvasIcon size={15} />
        </Button>
        {wide && <Button label="mediaConverter" onClick={() => converter()} />}
        <Button label="importFolder" onClick={() => pickMedia(true)}>
          <FolderInput />
          {wide && t('importFolder')}
        </Button>
        <Button label="newBin" onClick={() => showMediaDialog('newBin')}>
          <FolderPlus />
          {wide && t('newBin')}
        </Button>
        <Button label="more" onClick={(e) => popup(e)}>
          <MoreHorizontal />
        </Button>
        {!wide && (
          <Button label="collapse" onClick={() => togglePanel('left')}>
            <PanelLeftClose />
          </Button>
        )}
      </div>
      <div className={s.filters}>
        <label className={s.search}>
          <Search size={14} />
          <input
            ref={input}
            aria-label={t('search')}
            placeholder={t(wide ? 'search' : 'shortSearch')}
            value={query}
            onChange={(e) => {
              search(e.target.value)
              selectAssets([])
            }}
          />
          {query && (
            <Button label="clearSearch" onClick={() => search('')}>
              <X size={13} />
            </Button>
          )}
        </label>
        <label className={s.combo} data-tip={t(filter)} data-active={filter !== 'allMedia'}>
          <FilterIcon size={14} />
          <select
            aria-label={t('filter')}
            value={filter}
            onChange={(e) => {
              apply(e.target.value as Filter)
              selectAssets([])
            }}
          >
            {filters.map((k) => (
              <option key={k} value={k}>
                {t(k)}
              </option>
            ))}
          </select>
        </label>
        <label className={s.combo} data-tip={t(sort)}>
          <ArrowDownWideNarrow size={15} />
          <select
            aria-label={t('sort')}
            value={sort}
            onChange={(e) => {
              order(e.target.value as Column)
              reverse(false)
            }}
          >
            {[...columns, 'modifiedAt' as const].map((k) => (
              <option key={k} value={k}>
                {t(k)}
              </option>
            ))}
          </select>
        </label>
        <Button label="sortDirection" onClick={() => reverse(!desc)}>
          <ArrowUpDown size={14} />
        </Button>
        <Button label="grid" active={grid} onClick={() => setGrid(true)}>
          <LayoutGrid size={15} />
        </Button>
        <Button label="list" active={!grid} onClick={() => setGrid(false)}>
          <List />
        </Button>
      </div>
      {(folders.length > 0 || wide) && (
        <div className={s.breadcrumb}>
          <button onClick={() => navigate(null)}>{t('allMedia')}</button>
          {path.map((b) => (
            <button key={b.id} onClick={() => navigate(b.id)}>
              {' '}
              / {b.name}
            </button>
          ))}
        </div>
      )}
      <div className={s.area} data-wide={wide}>
        {(wide || !!folders.length) && (
          <div className={s.tree}>
            {wide && <h2>{t('bins')}</h2>}
            {tree(null)}
          </div>
        )}
        <VirtualMedia
          key={folderId}
          files={files}
          grid={grid}
          size={size}
          sort={sort}
          descending={desc}
          onSort={(c) => {
            reverse(c === sort ? !desc : false)
            order(c)
          }}
          context={(e, a) => popup(e, undefined, a)}
          empty={
            <div
              className="empty"
              onDoubleClick={(e) => {
                if (!(e.target as Element).closest('button')) void pickMedia()
              }}
            >
              {art}
              <p>{t(term || filter !== 'allMedia' ? 'emptySearch' : 'empty')}</p>
              <Button label="import" className="primary" onClick={() => pickMedia()}>
                <Plus />
                {t('import')}
              </Button>
            </div>
          }
        />
      </div>
      <div className={s.count}>
        <span>
          {project.mediaAssets.length} {t('items')}{' '}
          {selection.length > 0 &&
            ' · ' +
              selection.length +
              ' ' +
              t('selected') +
              ' · ' +
              fileSize(selection.reduce((n, a) => n + a.bytes, 0))}{' '}
          {remaining > 0 && ' · ' + t('analyzing') + ' ' + remaining}
        </span>
        <Range label="thumbnailSize" value={size} min={72} max={270} onChange={scale} />
      </div>
      {menu && (
        <Actions
          menu={{ ...menu, ids: files.filter((a) => selected.includes(a.id)).map((a) => a.id) }}
          close={() => context(null)}
        />
      )}
    </div>
  )
}
