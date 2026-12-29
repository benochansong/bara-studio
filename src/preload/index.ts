import { contextBridge, ipcRenderer, webUtils } from 'electron'
import { engineChannel, channel, snapshotChannel, type Bridge } from '../shared/bridge'

import { fileChannel, dropChannel, closeChannel } from '../shared/files'
import { mediaChannel, mediaDropChannel, mediaProgressChannel } from '../shared/media'
const bridge: Bridge = {
  desktop: (action) => ipcRenderer.invoke('studio:desktop', action),
  onLaunch: (fn) => {
    const receive = () => fn()
    ipcRenderer.on('studio:launch', receive)
    return () => {
      ipcRenderer.removeListener('studio:launch', receive)
    }
  },
  scene: (q) => ipcRenderer.invoke('studio:scene', q),
  onScene: (fn) => {
    const receive = (_: unknown, h: string) => {
      if (typeof h === 'string') fn(h)
    }
    ipcRenderer.on('studio:scene-change', receive)
    return () => {
      ipcRenderer.removeListener('studio:scene-change', receive)
    }
  },
  exchange: (q) => ipcRenderer.invoke('studio:exchange', q),
  onExchange: (fn) => {
    const receive = (_: unknown, handle: string) => {
      if (typeof handle === 'string') fn(handle)
    }
    ipcRenderer.on('studio:exchange-update', receive)
    return () => {
      ipcRenderer.removeListener('studio:exchange-update', receive)
    }
  },
  locale: (language) => ipcRenderer.invoke('studio:locale', language),
  recovery: (q) => ipcRenderer.invoke('studio:recovery', q),
  rhythm: (q) => ipcRenderer.invoke('studio:rhythm', q),
  ai: (q) => ipcRenderer.invoke('studio:ai', q),
  onAI: (fn) => {
    const listener = (_: Electron.IpcRendererEvent, value: Parameters<typeof fn>[0]) => fn(value)
    ipcRenderer.on('studio:ai-update', listener)
    return () => {
      ipcRenderer.removeListener('studio:ai-update', listener)
    }
  },
  asr: (q) => ipcRenderer.invoke('studio:asr', q),
  onAsr: (fn) => {
    const handler = (_: Electron.IpcRendererEvent, data: Parameters<typeof fn>[0]) => fn(data)
    ipcRenderer.on('studio:asr-progress', handler)
    return () => {
      ipcRenderer.removeListener('studio:asr-progress', handler)
    }
  },
  thumbnail: (q) => ipcRenderer.invoke('studio:thumbnail', q),
  creator: (q) => ipcRenderer.invoke('studio:creator', q),
  tts: (q) => ipcRenderer.invoke('studio:tts', q),
  library: (q) => ipcRenderer.invoke('studio:library', q),
  onLibrary: (fn) => {
    const handler = (_: Electron.IpcRendererEvent, value: Parameters<typeof fn>[0]) => fn(value)
    ipcRenderer.on('studio:library-event', handler)
    return () => {
      ipcRenderer.removeListener('studio:library-event', handler)
    }
  },
  onMeter: (fn) => {
    const handler = (_: Electron.IpcRendererEvent, v: Parameters<typeof fn>[0]) => fn(v)
    ipcRenderer.on('studio:meter-progress', handler)
    return () => ipcRenderer.removeListener('studio:meter-progress', handler)
  },
  onDuck: (fn) => {
    const handler = (_: Electron.IpcRendererEvent, v: Parameters<typeof fn>[0]) => fn(v)
    ipcRenderer.on('studio:duck-progress', handler)
    return () => {
      ipcRenderer.removeListener('studio:duck-progress', handler)
    }
  },
  audio: (q) => ipcRenderer.invoke('studio:audio', q),
  engine: (r) => ipcRenderer.invoke(engineChannel, r),
  onEngine: (fn) => {
    const handler = (_: Electron.IpcRendererEvent, state: Parameters<typeof fn>[0]) => fn(state)
    ipcRenderer.on(engineChannel, handler)
    return () => {
      ipcRenderer.removeListener(engineChannel, handler)
    }
  },
  onDecode: (fn) => {
    const channel = engineChannel + ':decode'
    const handler = (_: Electron.IpcRendererEvent, id: string) => {
      void fn(id).then(
        (ok) => ipcRenderer.send(channel, id, ok),
        () => ipcRenderer.send(channel, id, false)
      )
    }
    ipcRenderer.on(channel, handler)
    return () => {
      ipcRenderer.removeListener(channel, handler)
    }
  },
  qa: (q) => ipcRenderer.invoke('studio:qa', q),
  diagnostics: () => ipcRenderer.invoke('studio:diagnostics'),
  timeProxy: (v) => ipcRenderer.invoke('studio:time', v),
  colorFile: (v) => ipcRenderer.invoke('studio:color', v),
  subtitleFile: (v) => ipcRenderer.invoke('studio:captions', v),
  dataFile: (q) => ipcRenderer.invoke('studio:data', q),
  graphicFile: (q) => ipcRenderer.invoke('studio:graphic', q),
  titleAssets: (v) => ipcRenderer.invoke('studio:titles', v),
  motionPreset: (data) => ipcRenderer.invoke('studio:motionPreset', data),
  snapshot: (request) => ipcRenderer.invoke(snapshotChannel, request),
  media: (r) => ipcRenderer.invoke(mediaChannel, r),
  dropResearch: (q, files) =>
    ipcRenderer.invoke(
      'studio:research-drop',
      q,
      files.map((f) => webUtils.getPathForFile(f))
    ),
  dropMedia: (files) =>
    ipcRenderer.invoke(
      mediaDropChannel,
      files.map((f) => webUtils.getPathForFile(f))
    ),
  onScan: (fn) => {
    const handler = (_: Electron.IpcRendererEvent, n: number) => fn(n)
    ipcRenderer.on(mediaProgressChannel, handler)
    return () => {
      ipcRenderer.removeListener(mediaProgressChannel, handler)
    }
  },
  project: (r, lang) => ipcRenderer.invoke(fileChannel, r, lang),
  drop: (file, lang) => ipcRenderer.invoke(dropChannel, webUtils.getPathForFile(file), lang),
  onClose: (fn) => {
    const handler = () => fn()
    ipcRenderer.on(closeChannel, handler)
    return () => {
      ipcRenderer.removeListener(closeChannel, handler)
    }
  },
  setProtected: (value) => ipcRenderer.send(closeChannel, value),
  command: (action) => ipcRenderer.invoke(channel, action)
}
contextBridge.exposeInMainWorld('studio', bridge)
