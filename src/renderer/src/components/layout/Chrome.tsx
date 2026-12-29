import { format as format55 } from '../../i18n/runtime'
import { commandLabel } from '../../history/labels'
import { HistoryTools, useAvailability } from '../history/Tools'
import { sequenceSettings } from '../../../../shared/project'
import { useEffect, useRef, useState } from 'react'
import {
  Check,
  ChevronDown,
  Captions,
  Palette,
  Clapperboard,
  House,
  ScrollText,
  FolderClosed,
  PanelsTopLeft,
  Blend,
  AudioLines,
  Sparkles,
  Upload,
  Minus,
  Square,
  X,
  Settings,
  Keyboard,
  Save,
  PanelLeft,
  PanelRight,
  PanelBottom,
  Monitor,
  RotateCcw,
  Scan
} from 'lucide-react'
import { QuickLanguage } from '../../i18n/Region'
import { RecoveryStatus } from '../../recovery/Settings'
import { menus, commands, shortcuts, checkItem, togglePanel } from '../../features/commands'
import { useT, type Key } from '../../i18n'
import { Button, Logo } from '../common/UI'
import { spaces, usePreferencesStore, useLayoutStore } from '../../stores/preferences'
import {
  native,
  openDialog,
  useProjectStore,
  useWorkspaceStore,
  usePlaybackStore,
  useTimelineStore
} from '../../stores/editor'
import { useLibrary } from '../../features/media'
import { source, program } from '../../preview/transport'
import { fps, timecode } from '../../features/time'
import styles from './Chrome.module.css'

function MenuBar() {
  const t = useT()
  const { history, canUndo, canRedo, busy } = useAvailability()
  const available = (k: Key) =>
    !!commands[k] &&
    (k === 'undo'
      ? canUndo
      : k === 'redo'
        ? canRedo
        : k === 'historyClear' || k === 'historyCreate'
          ? !busy
          : true)
  const [open, set] = useState(-1)
  const [cursor, move] = useState(-1)
  const ref = useRef<HTMLDivElement>(null)
  const names = Object.keys(menus) as (keyof typeof menus)[]
  const items: readonly (Key | null)[] = menus[names[open]] ?? []
  const select = (index: number) => {
    set(index)
    move(-1)
  }
  const close = () => select(-1)
  useEffect(() => {
    if (open < 0) return
    function outside(e: Event) {
      if (!ref.current?.contains(e.target as Node)) {
        set(-1)
        move(-1)
      }
    }
    function keys(e: KeyboardEvent) {
      if (e.key === 'Tab') {
        set(-1)
        return
      }
      e.preventDefault()
      e.stopPropagation()
      if (e.key === 'Escape') close()
      if (['ArrowLeft', 'ArrowRight'].includes(e.key))
        select((open + (e.key === 'ArrowRight' ? 1 : -1) + names.length) % names.length)
      if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
        const dir = e.key === 'ArrowDown' ? 1 : -1
        let i = cursor === -1 && dir === -1 ? 0 : cursor
        for (let n = 0; n < items.length; n++) {
          i = (i + items.length + dir) % items.length
          const key = items[i]
          if (key && available(key)) {
            move(i)
            break
          }
        }
      }
      const k = items[cursor]
      if ((e.key === 'Enter' || e.key === ' ') && k && available(k) && commands[k]) {
        close()
        commands[k]()
      }
    }
    window.addEventListener('keydown', keys, true)
    document.addEventListener('pointerdown', outside, true)
    window.addEventListener('blur', outside)
    return () => {
      window.removeEventListener('keydown', keys, true)
      document.removeEventListener('pointerdown', outside, true)
      window.removeEventListener('blur', outside)
    }
  })
  return (
    <div ref={ref} role="menubar" className={styles.menus}>
      {names.map((name, i) => (
        <div
          key={name}
          onPointerEnter={() => {
            if (open >= 0 && open !== i) select(i)
          }}
        >
          <button
            role="menuitem"
            aria-expanded={open === i}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                select(i)
                move(0)
              }
            }}
            onClick={() => select(open === i ? -1 : i)}
          >
            {t(name)}
          </button>
          {open === i && (
            <div role="menu" className={styles.menu}>
              {items.map((key, n) =>
                key ? (
                  <button
                    key={key}
                    role="menuitem"
                    className={cursor === n ? styles.focus : ''}
                    onPointerEnter={() => move(n)}
                    disabled={!available(key)}
                    data-tip={!commands[key] ? t('future') : undefined}
                    onClick={() => {
                      close()
                      commands[key]?.()
                    }}
                  >
                    <span>{checkItem(key) && <Check size={14} />}</span>
                    {key === 'undo' || key === 'redo' ? commandLabel(key, history, t) : t(key)}
                    <kbd>{shortcuts[key as keyof typeof shortcuts]}</kbd>
                  </button>
                ) : (
                  <hr key={n} />
                )
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
export const workspaceIcons = {
  home: House,
  script: ScrollText,
  media: FolderClosed,
  edit: PanelsTopLeft,
  motion: Blend,
  captions: Captions,
  grading: Palette,
  audio: AudioLines,
  director: Sparkles,
  export: Upload
}
export function Chrome() {
  const t = useT()
  const space = useWorkspaceStore((s) => s.space)
  const name = useProjectStore((s) => s.project.name)
  const dirty = useProjectStore((s) => s.dirty),
    status = useProjectStore((s) => s.status)
  return (
    <>
      <header className={styles.title}>
        <Logo />
        <i className="divider" />
        <MenuBar />
        <Button
          className={styles.project}
          label="projectSettings"
          onClick={() => openDialog('projectSettings')}
        >
          <Clapperboard size={15} />
          <span>{name}</span>
          {dirty && <b aria-label={t('unsaved')}>*</b>}
          <ChevronDown size={13} />
        </Button>
        <div className={styles.system}>
          {(status || dirty) && <small>{t(status || 'unsaved')}</small>}
          <Button label="save" onClick={commands.save}>
            <Save />
          </Button>
          <Button label="shortcuts" onClick={() => openDialog('shortcuts')}>
            <Keyboard />
          </Button>
          <Button label="preferences" onClick={() => openDialog('preferences')}>
            <Settings />
          </Button>
          <i className="divider" />
          <Button label="minimize" onClick={() => native('minimize')}>
            <Minus />
          </Button>
          <Button label="maximize" onClick={() => native('maximize')}>
            <Square size={13} />
          </Button>
          <Button label="exit" onClick={() => native('exit')}>
            <X />
          </Button>
        </div>
      </header>
      <nav className={styles.navigation} aria-label={t('workspaces')}>
        <div className={styles.views}>
          {(['left', 'preview', 'right', 'timeline'] as const).map((p, i) => {
            const Icon = [PanelLeft, Monitor, PanelRight, PanelBottom][i]
            return <PanelToggle key={p} panel={p} icon={Icon} />
          })}
        </div>
        <div className={styles.spaces}>
          {spaces.map((key) => {
            const Icon = workspaceIcons[key]
            return (
              <Button
                key={key}
                label={key}
                active={key === space}
                onClick={() =>
                  key === 'director' ? commands.director?.() : useWorkspaceStore.setState({ space: key })
                }
              >
                <Icon />
                {t(key)}
              </Button>
            )
          })}
        </div>
        <div className={styles.views}>
          <HistoryTools toolbar />
          <Button label="resetLayout" onClick={commands.resetLayout}>
            <RotateCcw />
          </Button>
          <Button label="fullscreen" onClick={commands.fullscreen}>
            <Scan />
          </Button>
        </div>
      </nav>
    </>
  )
}
function PanelToggle({
  panel,
  icon: Icon
}: {
  panel: 'left' | 'right' | 'timeline' | 'preview'
  icon: typeof PanelLeft
}) {
  const visible = useLayoutStore((s) => s[panel])
  return (
    <Button
      label={panel}
      active={visible}
      onClick={() => {
        useWorkspaceStore.setState({ space: 'edit' })
        togglePanel(panel)
      }}
    >
      <Icon />
    </Button>
  )
}
export function Clock() {
  const frame = usePlaybackStore((s) => s.frame)
  const rate = useProjectStore((s) => sequenceSettings(s.project).frameRate)
  const drop = usePreferencesStore((s) => s.drop)
  return <time>{timecode(frame, rate, drop)}</time>
}
import { EngineStatus } from '../engine/Panels'
export function StatusBar() {
  const t = useT()
  const settings = useProjectStore((s) => sequenceSettings(s.project))
  const player = useLibrary((s) => s.source) ? source : program
  const playing = player.use((s) => s.playing),
    started = player.use((s) => s.started)
  const zoom = useTimelineStore((s) => s.zoom)
  const space = useWorkspaceStore((s) => s.space)
  const Icon = workspaceIcons[space]
  return (
    <footer className={styles.status}>
      <span role="status">
        <b style={{ background: started && !playing ? 'var(--accent-warning)' : 'var(--accent-success)' }} />
        {t(playing ? 'playing' : started ? 'paused' : 'ready')}
      </span>
      <i className="divider" />
      {settings.width} × {settings.height}
      <i className="divider" />
      {+fps(settings.frameRate).toFixed(3)} {t('fps')}
      <i className="divider" />
      <Clock />
      <EngineStatus />
      <RecoveryStatus />
      <QuickLanguage />
      <span style={{ flex: 1 }} />
      <span>
        {t('timelineZoom')} {format55().percent(zoom / 100)}
      </span>
      <i className="divider" />
      <span>
        <Icon size={13} />
        {t(space)}
      </span>
      <i className="divider" />v{__VERSION__}
    </footer>
  )
}
