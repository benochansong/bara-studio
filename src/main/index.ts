import { Scenes } from './scene3d/service'
import { Exchange } from './exchange/service'
import { RhythmService } from './services/rhythm'
import { AIService } from './ai/service'
import { registerSpeech } from './ai/speech'
import { RecognitionService } from './speech/service'
import { SpeechService } from './tts/service'
import { LibraryService } from './library/service'
import { AudioService } from './audio/service'
import { ProxyQueue } from './time/proxy'
import { colorFile } from './services/color'
import { QA } from './qa/service'
import { diagnostics } from './services/diagnostics'
import { subtitleFile } from './services/subtitles'
import { dataFile } from './services/data'
import { graphicFile } from './services/graphics'
import { titleAssets } from './services/titles'
import { motionPreset } from './services/motionPreset'
import { ThumbnailService } from './thumbnail/service'
import { Creator } from './production/creator'
import { Engine } from './engine/service'
import { engineChannel } from '../shared/bridge'
import { app, BrowserWindow, dialog, ipcMain, protocol, screen, session } from 'electron'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { snapshot } from './services/snapshot'
import { snapshotChannel, channel, commands, type WindowCommand } from '../shared/bridge'
import { Projects } from './services/projects'
import { fileChannel, dropChannel, closeChannel } from '../shared/files'
import { recoverBounds, type Rect } from './window/bounds'

import { mediaChannel, mediaDropChannel } from '../shared/media'
import { failure } from './services/files'
import { RecoveryService } from './recovery/service'
import { primary, safe as safeMode, bindDesktop, consumeFile, launchFailure } from './desktop'
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'bara-media',
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true }
  }
])
const devUrl = !app.isPackaged && process.env.NODE_ENV === 'development' && process.env.ELECTRON_RENDERER_URL
const entry = devUrl ? new URL(devUrl).href : pathToFileURL(join(__dirname, '../renderer/index.html')).href
let uiLocale: 'en' | 'ko' = 'en'
const errorMessages = {
  en: 'The editor encountered an error. Please restart BARA STUDIO if it stops responding.',
  ko: '편집기에서 오류가 발생했습니다. 응답이 없으면 BARA STUDIO를 다시 시작하세요.'
}
function report(error: unknown) {
  console.error(error)
  dialog.showErrorBox('BARA STUDIO', errorMessages[uiLocale])
}
process.on('uncaughtException', report)
process.on('unhandledRejection', report)

function openEditor() {
  const file = join(app.getPath('userData'), 'window.json')
  let state: Partial<Rect> & { maximized?: boolean } = {}
  try {
    state = JSON.parse(readFileSync(file, 'utf8')) ?? {}
  } catch {
    /* Unset or invalid window state */
  }
  const bounds = recoverBounds(
    state,
    screen.getPrimaryDisplay().workArea,
    screen.getAllDisplays().map((d) => d.workArea)
  )
  const win = new BrowserWindow({
    ...bounds,
    title: 'BARA STUDIO',
    icon: app.isPackaged ? join(process.resourcesPath, 'icon.ico') : undefined,
    backgroundColor: '#141517',
    frame: false,
    resizable: true,
    maximizable: true,
    fullscreenable: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      preload: join(__dirname, '../preload/index.js')
    }
  })
  const web = win.webContents
  web.setWindowOpenHandler(() => ({ action: 'deny' }))
  web.on('will-navigate', (event, url) => {
    if (url !== entry) event.preventDefault()
  })
  web.on('will-attach-webview', (event) => event.preventDefault())
  web.on('render-process-gone', (_, info) => {
    if (info.reason !== 'clean-exit') report(info)
  })
  win.once('ready-to-show', () => {
    if (state.maximized === true) win.maximize()
    win.show()
  })
  let protectedWork = false
  const projects = new Projects(win)
  const exchange = new Exchange(
    win,
    projects.media,
    () => projects.currentPath,
    () => uiLocale === 'ko'
  )
  ipcMain.handle('studio:exchange', (e, q) => (trusted(e) ? exchange.run(q) : { error: 'access' }))
  const trusted = (e: Electron.IpcMainInvokeEvent | Electron.IpcMainEvent) =>
    e.sender === web && e.senderFrame === web.mainFrame && e.senderFrame.url === entry
  bindDesktop(win, projects, trusted)
  win.webContents.once('preload-error', () => {
    if (app.isPackaged) launchFailure('PRELOAD')
  })
  const engine = new Engine(win, projects.media, () => projects.currentPath)
  const scenes = new Scenes(
    win,
    projects.media,
    () => projects.currentPath,
    () => uiLocale === 'ko',
    async () => {
      await engine.initialDetection
      return { ff: engine.caps.ffmpeg?.path, probe: engine.caps.ffprobe?.path }
    }
  )
  ipcMain.handle('studio:scene', (e, q) => (trusted(e) ? scenes.run(q) : { error: 'access' }))
  const creator = new Creator(engine)
  const thumb = new ThumbnailService(
    win,
    async () => {
      await engine.ready
      await engine.initialDetection
      return { ff: engine.caps.ffmpeg?.path, probe: engine.caps.ffprobe?.path }
    },
    (id) => projects.media.source(id),
    (id) => creator.completed(id)
  )
  ipcMain.handle('studio:thumbnail', (e, q) => (trusted(e) ? thumb.handle(q) : { error: 'access' }))
  ipcMain.handle('studio:creator', (e, q) => (trusted(e) ? creator.handle(q) : { error: 'access' }))
  ipcMain.handle(engineChannel, (event, r) => (trusted(event) ? engine.request(r) : { issue: 'access' }))
  ipcMain.on(engineChannel + ':decode', (event, id, ok) => {
    if (trusted(event) && typeof id === 'string') engine.answers.get(id)?.(ok === true)
  })

  let exporting = false
  ipcMain.handle('studio:diagnostics', (e) => (trusted(e) ? diagnostics() : null))
  const asr = new RecognitionService(
    win,
    app.isPackaged ? process.resourcesPath : app.getAppPath(),
    join(app.getPath('userData'), 'Recognition'),
    (id) => projects.media.source(id)
  )
  ipcMain.handle('studio:asr', (e, q) =>
    trusted(e)
      ? ai.recognize(q, () => asr.handle(q, engine.caps.ffmpeg?.path, engine.caps.ffprobe?.path))
      : { error: 'access' }
  )
  const speech = new SpeechService(win, join(app.getPath('userData'), 'Narration'), projects.media)
  const ai = new AIService(
    win,
    app.getPath('userData'),
    projects.media,
    () => projects.currentPath,
    () => engine.caps.ffmpeg?.path,
    () => engine.caps.ffprobe?.path,
    () => engine.queue.jobs
  )
  protocol.handle('bara-media', (req) =>
    new URL(req.url).hostname === 'stock' ? ai.stock!.preview(req) : projects.media.serve(req)
  )
  session.defaultSession.webRequest.onBeforeRequest(
    { urls: ['https://images.unsplash.com/*'] },
    (details, respond) =>
      respond({ cancel: details.resourceType !== 'image' || !ai.stock?.hotlink(details.url) })
  )
  registerSpeech(ai.engine.registry, speech, asr, async () => {
    await engine.ready
    await engine.initialDetection
    return engine.caps.ffmpeg?.path
  })
  const recovery = new RecoveryService(
    win,
    projects,
    () =>
      [
        ...engine.queue.jobs
          .filter((j) => ['queued', 'pending', 'running'].includes(j.status))
          .map((j) => ({
            id: j.id,
            kind: j.kind === 'render' ? ('render' as const) : ('media' as const),
            status: j.status === 'running' ? ('running' as const) : ('queued' as const),
            percent: Math.min(100, Math.max(0, j.percent ?? 0))
          })),
        ...ai.engine.activeIds.map((id) => ({ id, kind: 'ai' as const, status: 'running' as const }))
      ].slice(0, 200),
    safeMode
  )
  ipcMain.handle('studio:locale', (e, v) => {
    if (!trusted(e) || (v !== 'ko' && v !== 'en')) return 'en-US'
    uiLocale = v
    return app.getSystemLocale()
  })
  ipcMain.handle('studio:recovery', (e, q) => (trusted(e) ? recovery.run(q) : { error: 'invalid' }))
  const fault = () => recovery.fault()
  const gpu = (_: Electron.Event, details: Electron.Details) => {
    if (details.type === 'GPU' && details.reason !== 'clean-exit') fault()
  }
  web.on('render-process-gone', fault)
  app.on('child-process-gone', gpu)
  process.on('uncaughtExceptionMonitor', fault)
  process.on('unhandledRejection', fault)
  const qa = new QA(win, engine, ai)
  ipcMain.handle('studio:qa', (e, q) => (trusted(e) ? qa.handle(q) : { error: 'invalid' }))
  ipcMain.handle('studio:ai', (e, q) => (trusted(e) ? ai.handle(q) : { error: 'access' }))
  ipcMain.handle('studio:research-drop', (e, q, paths) =>
    trusted(e) &&
    Array.isArray(paths) &&
    paths.length <= 100 &&
    paths.every((p) => typeof p === 'string' && p.length <= 1024)
      ? ai.handle(q, paths)
      : { error: 'access' }
  )
  ipcMain.handle('studio:tts', (e, q) =>
    trusted(e)
      ? ai.voice(q, async () => {
          await engine.ready
          await engine.initialDetection
          return speech.handle(q, engine.caps.ffmpeg?.path, engine.caps.encoders)
        })
      : { error: 'access' }
  )
  const rhythm = new RhythmService((id) => projects.media.source(id))
  ipcMain.handle('studio:rhythm', async (e, q) => {
    if (!trusted(e)) return { error: 'access' }
    return rhythm.handle(q, async () => {
      await engine.ready
      await engine.initialDetection
      return engine.caps.ffmpeg?.path
    })
  })
  const audio = new AudioService(join(app.getPath('userData'), 'Waveforms'), (id) =>
    projects.media.source(id)
  )
  ipcMain.handle('studio:audio', (e, q) => (trusted(e) ? audio.handle(q, engine, win) : { error: 'access' }))
  const library = new LibraryService(
    join(app.getPath('userData'), 'AudioLibrary'),
    win,
    engine,
    projects.media
  )
  ipcMain.handle('studio:library', (e, q) => (trusted(e) ? library.handle(q) : { error: 'access' }))
  const proxies = new ProxyQueue()
  ipcMain.handle('studio:time', (e, v) =>
    trusted(e) ? proxies.handle(v, engine, (id) => projects.media.source(id)) : null
  )
  ipcMain.handle('studio:color', (e, v) =>
    trusted(e) ? colorFile(win, v, (id) => projects.media.source(id), engine.caps.ffprobe?.path) : null
  )
  ipcMain.handle('studio:captions', async (e, v) => {
    if (!trusted(e)) return 'failed'
    if (v?.op === 'wave') {
      await engine.ready
      await engine.initialDetection
      if (!trusted(e)) return 'failed'
    }
    return subtitleFile(
      win,
      v,
      (id) => projects.media.source(id),
      engine.caps.ffmpeg?.path,
      uiLocale === 'ko'
    )
  })
  ipcMain.handle('studio:data', (e, q) => (trusted(e) ? dataFile(win, q) : 'failed'))
  ipcMain.handle('studio:graphic', (e, q) =>
    trusted(e) ? graphicFile(win, q, (id) => projects.media.source(id), engine.caps.ffmpeg?.path) : 'failed'
  )
  ipcMain.handle('studio:titles', (e, v) => (trusted(e) ? titleAssets(win, v) : 'failed'))
  ipcMain.handle('studio:motionPreset', (e, input) => (trusted(e) ? motionPreset(win, input) : 'failed'))
  ipcMain.handle(snapshotChannel, async (event, input) => {
    if (!trusted(event) || exporting) return 'failed'
    exporting = true
    try {
      return await snapshot(win, projects.currentPath, input)
    } catch (e) {
      console.warn('Snapshot failed', e)
      return 'failed'
    } finally {
      exporting = false
    }
  })
  ipcMain.handle(mediaChannel, (event, r) => {
    if (!trusted(event) || !r || typeof r.op !== 'string') throw Error('Invalid media request')
    return projects.media.run(r)
  })
  ipcMain.handle(mediaDropChannel, (event, paths) => {
    if (
      !trusted(event) ||
      !Array.isArray(paths) ||
      paths.length > 50000 ||
      !paths.every((p) => typeof p === 'string')
    )
      throw Error('Invalid media drop')
    return projects.media.scan(paths).catch(failure)
  })
  ipcMain.on(closeChannel, (event, value) => {
    if (trusted(event) && typeof value === 'boolean') protectedWork = value
  })
  ipcMain.handle(fileChannel, (event, r, lang) => {
    if (!trusted(event) || !r || typeof r.op !== 'string' || r.op === 'drop')
      throw Error('Invalid project request')
    return r.op === 'launch' ? consumeFile() : projects.run(r, lang === 'ko')
  })
  ipcMain.handle(dropChannel, (event, path, lang) => {
    if (!trusted(event) || typeof path !== 'string' || !path.toLowerCase().endsWith('.barastudio'))
      throw Error('Invalid drop')
    return projects.run({ op: 'drop', path }, lang === 'ko')
  })
  let stopping = false
  win.on('close', (e) => {
    if (stopping) {
      e.preventDefault()
      return
    }
    if (protectedWork && !web.isDestroyed() && !web.isCrashed()) {
      e.preventDefault()
      web.send(closeChannel)
      return
    }
    if (
      engine.queue.running.size ||
      engine.testing ||
      engine.queue.jobs.some((j) => j.status === 'pending' || j.status === 'queued')
    ) {
      e.preventDefault()
      const ko = uiLocale === 'ko'
      if (
        dialog.showMessageBoxSync(win, {
          message: ko ? '진행 중인 미디어 작업을 취소하고 닫을까요?' : 'Cancel media jobs and close?',
          buttons: ko ? ['계속 작업', '작업 취소 후 종료'] : ['Keep working', 'Cancel jobs and exit'],
          cancelId: 0,
          defaultId: 0
        }) === 1
      ) {
        stopping = true
        proxies.close()
        void Promise.allSettled([engine.shutdown(), recovery.finish()]).finally(() => {
          stopping = false
          win.destroy()
        })
      }
      return
    }
    try {
      writeFileSync(file, JSON.stringify({ ...win.getNormalBounds(), maximized: win.isMaximized() }))
    } catch (error) {
      console.warn(error)
    }
    e.preventDefault()
    stopping = true
    void recovery.finish().finally(() => win.destroy())
  })
  win.on('closed', () => {
    recovery.abandon()
    app.off('child-process-gone', gpu)
    process.off('uncaughtExceptionMonitor', fault)
    process.off('unhandledRejection', fault)
    scenes.close()
    ipcMain.removeHandler('studio:scene')
    exchange.close()
    ipcMain.removeHandler('studio:exchange')
    ipcMain.removeHandler('studio:locale')
    ipcMain.removeHandler('studio:recovery')
    qa.close()
    thumb.close()
    rhythm.close()
    ai.close()
    asr.close()
    speech.close()
    library.close()
    audio.reset()
    void engine.shutdown()
    ipcMain.removeAllListeners(engineChannel + ':decode')
    for (const key of [
      engineChannel,
      channel,
      'studio:diagnostics',
      'studio:qa',
      'studio:time',
      'studio:rhythm',
      'studio:audio',
      'studio:ai',
      'studio:research-drop',
      'studio:asr',
      'studio:thumbnail',
      'studio:creator',
      'studio:tts',
      'studio:library',
      'studio:color',
      'studio:captions',
      'studio:titles',
      'studio:motionPreset',
      snapshotChannel,
      fileChannel,
      dropChannel,
      mediaChannel,
      mediaDropChannel
    ])
      ipcMain.removeHandler(key)
    ipcMain.removeAllListeners(closeChannel)
    protocol.unhandle('bara-media')
    projects.media.reset()
  })
  let beforePreview = false
  ipcMain.handle(channel, (event, action: WindowCommand) => {
    if (
      event.sender !== web ||
      event.senderFrame !== web.mainFrame ||
      event.senderFrame.url !== entry ||
      !commands.includes(action)
    )
      throw new Error('Invalid window request')
    switch (action) {
      case 'fullscreen':
        win.setFullScreen(!win.isFullScreen())
        break
      case 'previewOn':
        beforePreview = win.isFullScreen()
        win.setFullScreen(true)
        break
      case 'previewOff':
        win.setFullScreen(beforePreview)
        break
      case 'minimize':
        win.minimize()
        break
      case 'maximize':
        if (win.isMaximized()) win.unmaximize()
        else win.maximize()
        break
      case 'exit':
        win.close()
        break
    }
    return true
  })
  void win.loadURL(entry).catch((e) => (app.isPackaged ? launchFailure('LOAD') : report(e)))
}
if (!primary) app.quit()
else
  app
    .whenReady()
    .then(() => {
      session.defaultSession.setPermissionRequestHandler((_web, _permission, callback) => callback(false))
      session.defaultSession.setPermissionCheckHandler(() => false)
      if (!devUrl) {
        session.defaultSession.webRequest.onHeadersReceived((details, done) => {
          done({
            responseHeaders: {
              ...details.responseHeaders,
              'Content-Security-Policy': [
                "default-src 'none'; script-src 'self'; worker-src 'self'; connect-src data:; style-src 'self' 'unsafe-inline'; img-src 'self' data: bara-media: https://images.unsplash.com; media-src bara-media: blob:; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
              ]
            }
          })
        })
      }
      openEditor()
    })
    .catch((e) => (app.isPackaged ? launchFailure('INIT') : report(e)))
app.on('window-all-closed', () => app.quit())
