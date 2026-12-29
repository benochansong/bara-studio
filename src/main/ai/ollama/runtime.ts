import { app } from 'electron'
import { join, dirname, basename, isAbsolute, delimiter } from 'node:path'
import { execFile, spawn } from 'node:child_process'
import { promisify } from 'node:util'
import { lstat } from 'node:fs/promises'
import { createConnection } from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import type { Client } from './client'
const project = () => join(app.getAppPath(), '.tools', 'ollama')
export async function locate(chosen?: string) {
  if (process.platform !== 'win32') return
  const paths = chosen
    ? [chosen]
    : [
        project(),
        join(process.env.LOCALAPPDATA ?? '', 'Programs', 'Ollama'),
        ...(process.env.PATH ?? '').split(delimiter)
      ].map((p) => join(p, 'ollama.exe'))
  for (const file of new Set(paths)) {
    if (
      !isAbsolute(file) ||
      file.startsWith('\\\\') ||
      basename(file).toLowerCase() !== 'ollama.exe' ||
      !(await lstat(file).catch(() => null))?.isFile()
    )
      continue
    return file
  }
}
export async function start(c: Client, file: string) {
  const exe = await locate(file)
  if (!exe) throw Error('missing')
  const occupied = await new Promise<boolean>((resolve) => {
    const sock = createConnection({ host: '127.0.0.1', port: c.port })
    sock.once('connect', () => {
      sock.destroy()
      resolve(true)
    })
    sock.once('error', () => resolve(false))
  })
  if (occupied) throw Error('busy')
  const verify = await promisify(execFile)(
    join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      "$s=Get-AuthenticodeSignature -LiteralPath $env:BARA_OLLAMA_EXE; if ($s.Status -eq 'Valid' -and $s.SignerCertificate.Subject -match '^CN=Ollama Inc\\.,'){Write-Output 'verified'}"
    ],
    { env: { ...process.env, BARA_OLLAMA_EXE: exe }, windowsHide: true, timeout: 30000 }
  )
  if (verify.stdout.trim() !== 'verified') throw Error('auth')
  const env = {
    ...process.env,
    OLLAMA_HOST: '127.0.0.1:' + c.port,
    OLLAMA_NO_CLOUD: '1',
    ...(dirname(file) === project() ? { OLLAMA_MODELS: join(project(), '..', 'ollama-models') } : {})
  }
  const child = spawn(exe, ['serve'], {
    env,
    windowsHide: true,
    stdio: 'ignore',
    detached: true,
    cwd: dirname(exe)
  })
  let failed = false
  child.once('error', () => {
    failed = true
  })
  child.unref()
  for (let i = 0; i < 25 && !failed && child.exitCode === null; i++) {
    await delay(400)
    const v = await c.json('version', AbortSignal.timeout(1000)).catch(() => null)
    if (v && typeof v === 'object' && 'version' in v && typeof v.version === 'string') return
  }
  throw Error('offline')
}
