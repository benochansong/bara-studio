import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { progress, type Progress } from '../../shared/speech/ipc'

export function worker(home: string, input: object, signal: AbortSignal, onProgress?: (p: Progress) => void) {
  signal.throwIfAborted()
  return new Promise<Record<string, unknown>>((resolve, reject) => {
    const exe = join(
      home,
      '.tools',
      'speech',
      'runtime',
      process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python'
    )
    const child = spawn(exe, ['-I', '-X', 'utf8', '-B', '-u', join(home, 'python/speech/worker.py')], {
      cwd: home,
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'ignore'],
      env: { ...process.env, HF_HUB_OFFLINE: '1' }
    })
    let response: Record<string, unknown> | undefined,
      failed = false
    const abort = () => {
      child.kill()
    }
    signal.addEventListener('abort', abort, { once: true })
    child.on('error', () => reject(Error('python')))
    child.stdin.on('error', () => {})
    child.stdin.end(JSON.stringify(input))
    let size = 0
    child.stdout.on('data', (b: Buffer) => {
      size += b.length
      if (size > 64000000) abort()
    })
    const lines = createInterface({ input: child.stdout })
    lines.on('line', (line) => {
      try {
        const v = JSON.parse(line)
        if (v.stage) onProgress?.(progress.parse(v))
        else response = v
      } catch {
        failed = true
        abort()
      }
    })
    child.once('close', (code) => {
      signal.removeEventListener('abort', abort)
      if (signal.aborted) reject(Error('cancel'))
      else if (code || failed || !response) reject(Error('worker'))
      else if (response.error) reject(Error(String(response.error)))
      else resolve(response)
    })
  })
}
