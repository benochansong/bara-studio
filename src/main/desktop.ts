import { app, dialog, ipcMain, shell, type BrowserWindow } from 'electron'
import { statfs, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { cpus, totalmem, release } from 'node:os'
import { readFileSync, writeFileSync } from 'node:fs'
import { launchFile, safeArguments, type ShellInfo } from '../shared/desktop'
import { keyOf } from './services/files'
import type { Projects } from './services/projects'

const args = process.argv.slice(1)
const packaged = app.isPackaged
let pending = packaged ? launchFile(args) : undefined
let target: BrowserWindow | undefined
let projects: Projects | undefined
const marker = join(app.getPath('userData'), 'startup-count')
let fails = 0
let installerKorean = false
if (packaged) {
  try {
    fails = Number(readFileSync(marker, 'utf8')) || 0
  } catch {
    /* first start */
  }
  try {
    installerKorean = /^Korean=1\s*$/im.test(
      readFileSync(join(process.resourcesPath, '..', 'studio-install.ini'), 'utf8').replaceAll('\0', '')
    )
  } catch {
    /* ZIP */
  }
}
export const primary = !packaged || app.requestSingleInstanceLock()
export let safe = args.some((v) => safeArguments.includes(v))
if (packaged && primary) {
  app.setAppUserModelId('com.bara.studio')
  if (fails >= 2 && !safe)
    safe =
      dialog.showMessageBoxSync({
        type: 'warning',
        message: 'Previous launches did not finish. / 이전 실행을 완료하지 못했습니다.',
        buttons: ['Safe mode / 안전 모드', 'Start normally / 일반 실행']
      }) === 0
  try {
    writeFileSync(marker, String(fails + 1))
  } catch {
    /* profile read-only */
  }
  app.on('second-instance', (_, argv) => {
    const win = target,
      file = launchFile(argv)
    if (win && !win.isDestroyed()) {
      if (win.isMinimized()) win.restore()
      win.show()
      win.focus()
      if (argv.includes('--help-studio')) void help()
    }
    if (!file || (projects?.currentPath && keyOf(projects.currentPath) === keyOf(file))) return
    pending = file
    if (win && !win.isDestroyed()) win.webContents.send('studio:launch')
  })
}
if (safe) app.disableHardwareAcceleration()
if (packaged && args.includes('--disable-extensions')) app.commandLine.appendSwitch('disable-extensions')
function help() {
  return shell.openPath(
    join(
      process.resourcesPath,
      'help',
      app.getLocale().startsWith('ko') ? 'USER_GUIDE_KO.md' : 'USER_GUIDE_EN.md'
    )
  )
}
export function consumeFile() {
  const path = pending
  pending = undefined
  if (!path || !projects) return { cancelled: true }
  return projects.run({ op: 'drop', path }, app.getLocale().startsWith('ko'))
}
export function bindDesktop(
  win: BrowserWindow,
  p: Projects,
  trusted: (e: Electron.IpcMainInvokeEvent) => boolean
) {
  target = win
  projects = p
  ipcMain.handle('studio:desktop', async (e, op) => {
    if (!trusted(e) || (!packaged && op !== 'info' && op !== 'logs')) return null
    if (op === 'logs') {
      const problem = await shell.openPath(app.getPath('logs'))
      if (problem) throw Error('Log folder unavailable')
      return null
    }
    if (op === 'help') {
      await help()
      return null
    }
    if (op !== 'report' && op !== 'ready' && op !== 'info') return null
    const profile = app.getPath('userData')
    const disk = await statfs(profile).catch(() => null)
    const gpu = (await app.getGPUInfo(op === 'info' ? 'complete' : 'basic').catch(() => null)) as {
      gpuDevice?: { deviceString?: string; active?: boolean; vendorId?: number; deviceId?: number }[]
      auxAttributes?: { glRenderer?: string }
    } | null
    const info: ShellInfo = {
      version: app.getVersion(),
      os: process.platform + ' ' + release(),
      electron: process.versions.electron,
      arch: process.arch,
      acceleration: app.getGPUFeatureStatus().gpu_compositing,
      safe,
      recovery: args.includes('--recovery'),
      diagnostics: args.includes('--diagnostics'),
      help: args.includes('--help-studio'),
      pending: !!pending,
      ko: installerKorean,
      cpu: cpus()[0]?.model.trim() ?? '',
      memory: Math.round(totalmem() / 1024 ** 3),
      disk: disk ? Math.floor((disk.bavail * disk.bsize) / 1024 ** 3) : undefined,
      gpu:
        gpu?.gpuDevice?.find((g) => g.active)?.deviceString ||
        gpu?.auxAttributes?.glRenderer?.slice(0, 220) ||
        gpu?.gpuDevice
          ?.map(
            (g) =>
              g.deviceString ||
              (g.vendorId && g.deviceId
                ? 'PCI ' + g.vendorId.toString(16) + ':' + g.deviceId.toString(16)
                : '')
          )
          .filter(Boolean)
          .join(' · ') ||
        '',
      cache: join(profile, 'Cache'),
      recoveryPath: join(profile, 'Recovery')
    }
    if (op === 'report') {
      const result = await dialog.showSaveDialog(win, { defaultPath: 'BARA-STUDIO-Diagnostics.json' })
      if (!result.filePath || result.canceled) return null
      const redacted = {
        ...info,
        cache: undefined,
        recoveryPath: undefined,
        features: app.getGPUFeatureStatus(),
        electron: process.versions.electron,
        platform: process.platform,
        arch: process.arch
      }
      await writeFile(result.filePath, JSON.stringify(redacted, null, 2), { flag: 'wx' })
    } else if (op === 'ready') await writeFile(marker, '0').catch(() => {})
    return info
  })
  win.once('closed', () => {
    ipcMain.removeHandler('studio:desktop')
    target = undefined
    projects = undefined
  })
}
export function launchFailure(code: string) {
  const result = dialog.showMessageBoxSync({
    type: 'error',
    message: 'BARA STUDIO · ' + code,
    detail: 'Check installation files and disk access.\n설치 파일과 디스크 권한을 확인하세요.',
    buttons: ['Close / 종료', 'Safe mode / 안전 모드', 'Save report / 보고서 저장']
  })
  if (result === 1) app.relaunch({ args: ['--safe-mode'] })
  if (result === 2) {
    const p = dialog.showSaveDialogSync({ defaultPath: 'BARA-startup.json' })
    if (p)
      try {
        writeFileSync(
          p,
          JSON.stringify({ code, version: app.getVersion(), electron: process.versions.electron }),
          { flag: 'wx' }
        )
      } catch {
        dialog.showErrorBox('BARA STUDIO', 'Cannot write / 저장 실패')
      }
  }
  app.quit()
}
