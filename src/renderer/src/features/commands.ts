import { openLinked } from '../exchange/controller'
import { capture } from '../recovery/state'
import { saveCopy } from './projects'
import { shortcut as mixerKey } from '../mixer/actions'
import { desk, key as audioKey } from '../audio/state'
import { timeKeys } from '../time/actions'
import { colorKeys } from '../color/state'
import { keys as captionKeys } from '../subtitles/state'
import { titleKeys, show as showTitles, set as setTitles, get as getTitles } from '../titles/state'
import { transitionKeys } from '../transitions/state'
import { escapeCamera } from '../camera/state'
import { motionKeys } from '../animation/state'
import { transformKeys } from '../transform/state'
import { converter, validateProject } from '../components/engine/state'
import { step, historyDialog, toggleHistory, useHistoryUI } from '../history/actions'
import { adjusting, endGesture } from '../stores/editor'
import { clearEdit, editKeys, execute, nudge } from '../timeline/editActions'
import {
  linkSelection,
  current as sequence,
  markDialog,
  goMarker,
  select,
  openTimeline
} from '../timeline/actions'
import { useSelectionStore } from '../stores/editor'
import { beginNew, closeProject, openProject, save, viewBackups } from './projects'
import { pickMedia, showMediaDialog } from './media'
import {
  native,
  openDialog,
  useTimelineStore,
  useWorkspaceStore,
  zoomBy,
  tools,
  type Tool
} from '../stores/editor'
import { resetLayout, useLayoutStore } from '../stores/preferences'
import { activeTransport as current, useStats, canSave } from '../preview/view'
import type { Key } from '../i18n'

export const panels = ['left', 'preview', 'right', 'timeline'] as const
export type Panel = (typeof panels)[number]
export function togglePanel(panel: Panel) {
  useLayoutStore.setState((s) => ({ [panel]: !s[panel] }))
}
import { launch as openDuck } from '../duck/state'
import { openSpeech } from '../speech/jobs'
import { useAI, openAI } from '../ai/state'
import { quick } from '../ai/writing'
import { requestSync, syncKey } from '../sync/state'
export const menus = {
  file: [
    'newProject',
    'newSequence',
    'open',
    'recent',
    null,
    'save',
    'saveAs',
    'copy54',
    'versions54',
    'checkpoint54',
    'recovery54',
    'previous54',
    'closeProject',
    'backups',
    null,
    'import',
    'bxImport',
    'bxPanel',
    'scImport',
    'scStudio',
    'importFolder',
    'exportMedia',
    'projectSettings',
    null,
    'exit'
  ],
  edit: [
    'undo',
    'redo',
    'history',
    'historyCreate',
    'historyClear',
    null,
    'cut',
    'copy',
    'paste',
    'duplicate',
    'delete',
    'selectAll',
    'linkClips',
    'unlinkClips',
    'selectLinked',
    null,
    'preferences'
  ],
  clip: [
    'splitHead',
    'splitAll',
    'trimStart',
    'trimEnd',
    'rippleStart',
    'rippleEnd',
    'extendPrevious',
    'extendNext',
    'extendPoint',
    null,
    'clipDuration',
    'hold',
    'removeHold',
    'toggleEnabled',
    'duplicate',
    'removeClips',
    'rippleDelete'
  ],
  view: [...panels, 'history', 'processingQueue', 'playbackStats', null, 'fullscreen', 'resetLayout'],
  playback: [
    'playPause',
    'stop',
    null,
    'previous',
    'next',
    'start',
    'end',
    null,
    'markIn',
    'markOut',
    'clearIO',
    'loop',
    'snapshot',
    'monitorSettings',
    'around',
    'aroundLoop',
    'previewBefore',
    'previewAfter'
  ],
  tools: [
    'mediaConverter',
    'engTools',
    'mediaEngine',
    null,
    ...tools,
    null,
    'snap',
    'syncAll',
    'syncNone',
    'syncSelected',
    'lift',
    'extract',
    'prevGap',
    'nextGap',
    'closeGap',
    'closeAllGaps'
  ],
  audio: [
    'speechRecognition',
    'transcribeSequence',
    'generateSubtitles',
    'verifyNarration',
    'autoDuckAudio',
    'masterAudio',
    'validateProject'
  ],
  autoSync: [
    'analyzeTimeline',
    'syncNarration',
    'syncSubtitles',
    'syncMotion',
    'syncMusic',
    'syncSelected',
    'validateSync'
  ],
  ai: ['aiScript', 'aiImage', 'aiVideo', 'aiVoice', 'director'],
  help: [
    'docs',
    'quick60',
    'shortcuts',
    'start60',
    'trouble60',
    'recovery54',
    'qaDashboard',
    null,
    'licenses60',
    'about'
  ]
} as const satisfies Record<string, readonly (Key | null)[]>
import { usePreferencesStore } from '../stores/preferences'
export const shortcuts = {
  docs: 'F1',
  bxEdit: 'Ctrl+Alt+E',
  bxFrame: 'Ctrl+Alt+F',
  bxPanel: 'Ctrl+Shift+J',
  scStudio: 'Ctrl+Alt+3',
  bxUpdate: 'Ctrl+Shift+U',
  bxLocate: 'Ctrl+Shift+L',
  aiScript: 'Ctrl+Alt+A',
  speechRecognition: 'Ctrl+Alt+T',
  generateSubtitles: 'Ctrl+Alt+G',
  verifyNarration: 'Ctrl+Alt+V',
  exportMedia: 'Ctrl+M',
  undo: 'Ctrl+Z',
  redo: 'Ctrl+Shift+Z',
  history: 'Ctrl+Alt+H',
  newSequence: 'Ctrl+Shift+N',
  addMarker: 'M',
  nextMarker: 'Shift+M',
  prevMarker: 'Ctrl+Shift+M',
  fitTimeline: 'Shift+Z',
  toggleLink: 'Ctrl+Alt+L',
  selectClips: 'Ctrl+A',
  renameTrack: 'F2',
  import: 'Ctrl+I',
  importFolder: 'Ctrl+Shift+I',
  newBin: 'Ctrl+Shift+B',
  selectMedia: 'Ctrl+A',
  focusSearch: 'Ctrl+F',
  rename: 'F2',
  removeMedia: 'Delete',
  openSource: 'Enter',
  newProject: 'Ctrl+N',
  open: 'Ctrl+O',
  save: 'Ctrl+S',
  saveAs: 'Ctrl+Shift+S',
  get copy54() {
    return 'Ctrl+Alt+Shift+' + usePreferencesStore.getState().recoveryKeys.copy54
  },
  get checkpoint54() {
    return 'Ctrl+Alt+Shift+' + usePreferencesStore.getState().recoveryKeys.checkpoint54
  },
  get versions54() {
    return 'Ctrl+Alt+Shift+' + usePreferencesStore.getState().recoveryKeys.versions54
  },
  get recovery54() {
    return 'Ctrl+Alt+Shift+' + usePreferencesStore.getState().recoveryKeys.recovery54
  },
  closeProject: 'Ctrl+W',
  projectSettings: 'Ctrl+Alt+N',
  preferences: 'Ctrl+,',
  playPause: 'Space',
  pause: 'K',
  backward: 'J',
  forward: 'L',
  previousTen: 'Shift+←',
  nextTen: 'Shift+→',
  markIn: 'I',
  markOut: 'O',
  goIn: 'Shift+I',
  goOut: 'Shift+O',
  clearIO: 'Ctrl+Shift+X',
  loop: 'Ctrl+L',
  mute: 'M',
  fullscreenPreview: 'Ctrl+Enter',
  snapshot: 'Ctrl+Alt+S',
  start: 'Home',
  end: 'End',
  previous: '←',
  next: '→',
  selection: 'V',
  razor: 'C',
  ripple: 'B',
  roll: 'N',
  slip: 'Y',
  slide: 'U',
  splitHead: 'Ctrl+K',
  splitAll: 'Ctrl+Shift+K',
  removeClips: 'Delete',
  rippleDelete: 'Shift+Delete',
  rippleStart: 'Q',
  rippleEnd: 'W',
  clipDuration: 'Ctrl+R',
  toggleEnabled: 'Shift+E',
  prevEdit: 'ArrowUp',
  nextEdit: 'ArrowDown',
  hand: 'H',
  textTool: 'T',
  zoomTool: 'Z',
  snap: 'S',
  zoomIn: '+',
  zoomOut: '-',
  fullscreen: 'F11',
  escape: 'Esc'
} as const
export const commands: Partial<Record<Key, () => void>> = {
  analyzeTimeline: () => requestSync('analyze'),
  syncNarration: () => requestSync('narration'),
  syncSubtitles: () => requestSync('subtitle'),
  syncMotion: () => requestSync('motion'),
  syncMusic: () => requestSync('music'),
  syncSelected: () => requestSync('selected'),
  validateSync: () => requestSync('validate'),
  speechRecognition: () => openSpeech(),
  transcribeSequence: () => openSpeech('transcript', 'sequence'),
  generateSubtitles: () => openSpeech('captions'),
  verifyNarration: () => openSpeech('verify', 'narration'),
  autoDuckAudio: () => openDuck(),
  masterAudio: () => {
    useWorkspaceStore.setState({ space: 'audio' })
    desk({ tab: 'master', message: '' })
  },
  validateProject,
  aiScript: () => openSpeech('ai'),
  aiVoice: () => useWorkspaceStore.setState({ space: 'script' }),
  director: () => openAI('director'),
  exportMedia: () => useWorkspaceStore.setState({ space: 'export' }),
  undo: () => step(-1),
  redo: () => step(1),
  mediaConverter: () => converter(),
  processingQueue: () => openDialog('processingQueue'),
  engTools: () => openDialog('processingQueue'),
  mediaEngine: () => openDialog('mediaEngine'),
  history: toggleHistory,
  historyCreate: () => historyDialog('historyCreate'),
  historyClear: () => historyDialog('historyClear'),
  newProject: beginNew,
  newSequence: () => openDialog('newSequence'),
  addMarker: () => markDialog(),
  nextMarker: () => goMarker(1),
  prevMarker: () => goMarker(-1),
  fitTimeline: () => useTimelineStore.setState({ zoom: 100, x: 0 }),
  toggleLink: () => linkSelection('toggleLink'),
  linkClips: () => linkSelection('linkClips'),
  unlinkClips: () => linkSelection('unlinkClips'),
  selectLinked: () => linkSelection('selectLinked'),
  selectClips: () => select(sequence().tracks.flatMap((t) => t.clips.map((c) => c.id))),
  renameTrack: () => {
    const id = useSelectionStore.getState().trackIds[0]
    if (id) openTimeline('trackSettings', id)
  },
  open: () => openProject(),
  save: () => save(),
  saveAs: () => save(true),
  copy54: () => void saveCopy(),
  checkpoint54: () => void capture('checkpoint'),
  versions54: () => openDialog('versions54'),
  previous54: () => openDialog('previous54'),
  recovery54: () => openDialog('recovery54'),
  closeProject: () => closeProject(),
  recent: () => useWorkspaceStore.setState({ space: 'home' }),
  backups: () => viewBackups(),
  preferences: () => openDialog('preferences'),
  shortcuts: () => openDialog('shortcuts'),
  about: () => openDialog('about'),
  projectSettings: () => openDialog('projectSettings'),
  docs: () => openDialog('docs'),
  quick60: () => openDialog('quick60'),
  licenses60: () => openDialog('licenses60'),
  trouble60: () => openDialog('trouble60'),
  qaDashboard: () => openDialog('qaDashboard'),
  start60: () => useWorkspaceStore.setState({ space: 'home', dialog: null }),
  exit: () => native('exit'),
  import: () => pickMedia(),
  bxImport: () => openLinked('import'),
  bxPanel: () => openLinked('links'),
  scStudio: () => showStudio(),
  scImport: () => showStudio(true),
  bxEdit: () => openLinked('edit'),
  bxFrame: () => openLinked('frame'),
  bxUpdate: () => openLinked('compare'),
  bxLocate: () => openLinked('relink'),
  importFolder: () => pickMedia(true),
  newBin: () => showMediaDialog('newBin'),
  fullscreen: () => native(useWorkspaceStore.getState().fullscreenPreview ? 'previewOff' : 'fullscreen'),
  resetLayout,
  playPause: () => current().toggle(),
  pause: () => current().pause(),
  stop: () => current().stop(),
  previous: () => current().step(-1),
  next: () => current().step(1),
  previousTen: () => current().step(-10),
  nextTen: () => current().step(10),
  start: () => current().seek(0),
  end: () => current().seek(Infinity),
  backward: () => current().shuttle(true),
  forward: () => current().shuttle(false),
  markIn: () => current().mark('in'),
  markOut: () => current().mark('out'),
  clearIO: () => current().mark('clear'),
  goIn: () => current().seek(current().get().inFrame ?? 0),
  goOut: () => current().seek((current().get().outFrame ?? Infinity) - 1),
  loop: () => current().loop(),
  mute: () => current().mute(),
  playbackStats: () => useStats.setState((s) => ({ shown: !s.shown })),
  fullscreenPreview: () => {
    if (document.querySelector('#' + current().id + '-monitor'))
      void native(useWorkspaceStore.getState().fullscreenPreview ? 'previewOff' : 'previewOn')
  },
  snapshot: () => {
    const player = current()
    if (canSave(player.get())) {
      player.pause()
      openDialog('snapshot')
    } else player.set({ notice: 'noPicture' })
  },
  monitorSettings: () => openDialog('monitorSettings'),
  zoomIn: () => zoomBy(25),
  zoomOut: () => zoomBy(-25),
  snap: () => useTimelineStore.setState((s) => ({ snap: !s.snap })),
  escape: () => {
    const { dialog, fullscreenPreview } = useWorkspaceStore.getState()
    if (dialog) openDialog(null)
    else if (fullscreenPreview) void native('previewOff')
    else {
      clearEdit()
      select([])
      useTimelineStore.setState({ tool: 'selection' })
    }
  }
}
editKeys.forEach(
  (key) =>
    (commands[key] = () => {
      execute(key)
    })
)
panels.forEach((panel) => (commands[panel] = () => togglePanel(panel)))
tools.forEach(
  (tool) =>
    (commands[tool] = () => {
      if (tool === 'textTool') {
        showTitles()
        setTitles({ tool: true })
        return
      }
      if (getTitles().tool) setTitles({ tool: false })
      useTimelineStore.setState({ tool })
    })
)
export function checkItem(key: Key) {
  if ((panels as readonly Key[]).includes(key)) return useLayoutStore.getState()[key as Panel]
  if ((tools as readonly Key[]).includes(key)) return useTimelineStore.getState().tool === (key as Tool)
  if (key === 'playbackStats') return useStats.getState().shown
  if (key === 'history')
    return (
      useHistoryUI.getState().shown &&
      useLayoutStore.getState().right &&
      useWorkspaceStore.getState().space === 'edit'
    )
  if (key === 'loop') return current().get().loop !== 'off'
  return key === 'snap' && useTimelineStore.getState().snap
}
import { usePanel, showSounds } from '../library/panel'
import { showStudio, useStudio } from '../scene3d/controller'
import { imeActive } from '../i18n/runtime'
export function handleShortcut(e: KeyboardEvent) {
  if (
    (typeof document !== 'undefined' && document.getElementById?.('studio-setup')) ||
    useStudio.getState().visible ||
    e.isComposing ||
    imeActive() ||
    e.keyCode === 229
  )
    return
  if (
    e.ctrlKey &&
    e.altKey &&
    e.shiftKey &&
    !e.metaKey &&
    !e.isComposing &&
    !useWorkspaceStore.getState().dialog &&
    !(
      e.target instanceof Element &&
      e.target.closest('input,select,textarea,[contenteditable=true],[role=menu]')
    )
  ) {
    const matched = (['copy54', 'checkpoint54', 'versions54', 'recovery54'] as const).find(
      (k) => shortcuts[k] === 'Ctrl+Alt+Shift+' + e.code
    )
    if (matched && !e.defaultPrevented) {
      e.preventDefault()
      if (!e.repeat) commands[matched]?.()
      return
    }
  }
  if (
    e.ctrlKey &&
    e.altKey &&
    !e.shiftKey &&
    !e.metaKey &&
    !e.defaultPrevented &&
    !e.isComposing &&
    !useWorkspaceStore.getState().dialog
  ) {
    const keys = useAI.getState().info.settings.keys
    const k = e.code.slice(3)
    if (k === keys.terms && e.target instanceof HTMLTextAreaElement && e.target.value.trim()) {
      e.preventDefault()
      quick(e.target, 12)
      return
    }
    if (
      ['B', 'P', 'I', 'O', 'U', 'D'].includes(k) &&
      k !== keys.chat &&
      e.keyCode !== 229 &&
      k !== keys.models &&
      !(e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable=true]'))
    ) {
      e.preventDefault()
      openAI(
        k === 'D'
          ? 'director'
          : k === 'U'
            ? 'production'
            : k === 'O'
              ? 'stock'
              : k === 'I'
                ? 'imageGen'
                : k === 'P'
                  ? 'visualPrompts'
                  : 'storyboard'
      )
      return
    }
    if (k === keys.chat || k === keys.models) {
      e.preventDefault()
      openAI(k === keys.chat ? 'chat' : 'models')
      return
    }
  }
  if (
    e.ctrlKey &&
    e.shiftKey &&
    !e.altKey &&
    !e.defaultPrevented &&
    !e.isComposing &&
    e.code === 'KeyR' &&
    !useWorkspaceStore.getState().dialog &&
    e.target instanceof HTMLTextAreaElement &&
    e.target.value.trim()
  ) {
    e.preventDefault()
    quick(e.target, 5, e.target.dataset.testid === 'tts-script')
    return
  }
  if (syncKey(e)) return
  const workspace = useWorkspaceStore.getState()
  if (
    !e.defaultPrevented &&
    !e.isComposing &&
    e.keyCode !== 229 &&
    e.altKey &&
    !e.ctrlKey &&
    e.code === 'KeyL' &&
    workspace.space === 'audio' &&
    !workspace.dialog &&
    !(e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable=true]'))
  ) {
    e.preventDefault()
    if (!e.repeat) showSounds(!usePanel.getState().open)
    return
  }
  if (e.defaultPrevented || e.isComposing || e.metaKey) return

  if (
    e.keyCode !== 229 &&
    !useWorkspaceStore.getState().dialog &&
    !(e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable=true]')) &&
    (mixerKey(e) || audioKey(e))
  ) {
    e.preventDefault()
    return
  }
  if (e.keyCode === 229 || colorKeys(e) || captionKeys(e) || titleKeys(e)) return
  if (e.key === 'Escape' && !useWorkspaceStore.getState().dialog && escapeCamera()) {
    e.preventDefault()
    return
  }
  if (e.keyCode === 229 || motionKeys(e) || transitionKeys(e) || transformKeys(e)) return
  if (adjusting() && e.key === 'Escape') {
    endGesture(true)
    e.preventDefault()
    return
  }
  if (e.ctrlKey && !e.altKey && (e.code === 'KeyZ' || e.code === 'KeyY')) {
    const field =
      e.target instanceof Element &&
      e.target.closest(
        'input:not([type=range]),textarea,select,[contenteditable]:not([contenteditable=false]),[role=textbox]'
      )
    if (field) return
    const dialog = useWorkspaceStore.getState().dialog
    if (dialog) {
      if (!e.repeat && ['clipDuration', 'hold', 'editReview', 'placementReview'].includes(dialog))
        openDialog(null)
      e.preventDefault()
      return
    }
    e.preventDefault()
    if (!e.repeat) step(e.shiftKey || e.code === 'KeyY' ? 1 : -1)
    return
  }
  if (timeKeys(e)) return
  if (e.ctrlKey && e.code === 'KeyR') {
    e.preventDefault()
    if (
      !useWorkspaceStore.getState().dialog &&
      e.target instanceof Element &&
      e.target.closest('#timeline') &&
      !e.target.closest('input,textarea,select,[contenteditable=true]')
    )
      execute('clipDuration')
    return
  }
  if (e.key === 'Escape') {
    e.preventDefault()
    commands.escape?.()
    return
  }
  if (
    useWorkspaceStore.getState().dialog ||
    (e.target instanceof Element &&
      e.target.closest('input,select,textarea,[contenteditable=true],[role=menu]'))
  )
    return
  const lookup: Record<string, string> = { ' ': 'Space', ArrowLeft: '←', ArrowRight: '→', '=': '+' }
  const value =
    (e.ctrlKey ? 'Ctrl+' : '') +
    (e.altKey ? 'Alt+' : '') +
    (e.shiftKey && e.key !== '+' ? 'Shift+' : '') +
    (lookup[e.key] ?? (e.key.length === 1 ? e.key.toUpperCase() : e.key))
  const onTimeline = e.target instanceof Element && !!e.target.closest('#timeline')
  if (
    onTimeline &&
    ['ArrowLeft', 'ArrowRight'].includes(e.key) &&
    nudge((e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 10 : e.altKey ? 5 : 1))
  ) {
    e.preventDefault()
    return
  }
  const contextual = [
    ...editKeys,
    'toggleLink',
    'addMarker',
    'nextMarker',
    'prevMarker',
    'renameTrack',
    'selectClips'
  ]
  const match = Object.entries(shortcuts).find(
    ([key, combo]) =>
      combo === value &&
      (onTimeline
        ? !['mute', 'removeMedia', 'selectMedia', 'rename'].includes(key)
        : !contextual.includes(key))
  )
  if (!match || !commands[match[0] as Key]) return
  const key = match[0] as Key
  const preview = document.querySelector('#' + current().id + '-monitor')
  if (!preview && ['snapshot', 'loop', 'fullscreenPreview'].includes(key)) return
  if (
    !['edit', 'motion'].includes(useWorkspaceStore.getState().space) &&
    !e.ctrlKey &&
    key !== 'fullscreen' &&
    key !== 'docs' &&
    !(
      preview &&
      [
        'playPause',
        'pause',
        'forward',
        'backward',
        'markIn',
        'markOut',
        'goIn',
        'goOut',
        'previous',
        'next',
        'previousTen',
        'nextTen',
        'start',
        'end',
        'mute'
      ].includes(key)
    )
  )
    return
  e.preventDefault()
  if (!e.repeat || ['previous', 'next', 'previousTen', 'nextTen', 'zoomIn', 'zoomOut'].includes(key))
    commands[key]?.()
}
