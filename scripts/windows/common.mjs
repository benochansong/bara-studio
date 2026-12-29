import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { resolve, join, dirname } from 'node:path'
import assert from 'node:assert/strict'
export const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, ''))
export const pkg = read('package.json'),
  version = pkg.version
export const appId = 'com.bara.studio',
  product = pkg.productName,
  name = product + '.exe'
export const root = resolve('release'),
  app = join(root, 'win-unpacked'),
  resources = join(app, 'resources'),
  exe = join(app, name)
export const reports = join(root, 'reports'),
  installer = join(root, 'installers', 'BARA-STUDIO-Setup-' + version + '-x64.exe'),
  archive = join(root, 'packages', 'BARA-STUDIO-' + version + '-win-x64.zip')
export const ffdir = 'ffmpeg/win32-x64',
  notice = 'THIRD_PARTY_NOTICES.txt'
export const mkdir = (p) => fs.mkdirSync(p, { recursive: true })
export const write = (p, v) => {
  mkdir(dirname(p))
  fs.writeFileSync(p, typeof v === 'string' || Buffer.isBuffer(v) ? v : JSON.stringify(v, null, 2) + '\n')
}
export const sha = (p) => createHash('sha256').update(fs.readFileSync(p)).digest('hex')
export const run = (cmd, args, opts = {}) =>
  execFileSync(cmd, args, { windowsHide: true, encoding: 'utf8', maxBuffer: 16 * 1024 ** 2, ...opts })
export const list = (dir) =>
  fs
    .readdirSync(dir, { recursive: true })
    .filter((p) => fs.statSync(join(dir, p)).isFile())
    .sort()
export const checkPlatform = () => {
  assert.equal(process.platform, 'win32')
  assert.equal(process.arch, 'x64')
  assert.equal(read('node_modules/electron/package.json').version, pkg.devDependencies.electron)
}
export function verifyTool(p, name) {
  const source = fs.readFileSync('src/main/engine/binary.ts', 'utf8')
  assert.ok(source.includes(name + ": '" + sha(p) + "'"), 'Unapproved ' + name)
}
export function sign(file) {
  const thumbprint = process.env.BARA_SIGN_THUMBPRINT
  if (!thumbprint) return
  assert.match(thumbprint, /^[a-f0-9]{40}$/i)
  const tool = process.env.BARA_SIGNTOOL
  assert.ok(tool && /^[a-z]:\\.+\\signtool\.exe$/i.test(tool))
  run(tool, ['sign', '/sha1', thumbprint, '/fd', 'SHA256', file])
  run(tool, ['verify', '/pa', file])
}
export function signature(file) {
  const value = run(
    join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe'),
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      '(Get-AuthenticodeSignature -LiteralPath $env:BARA_FILE).Status.ToString()'
    ],
    {
      env: {
        ...process.env,
        PSModulePath: join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/Modules'),
        BARA_FILE: file
      }
    }
  ).trim()
  return value === 'Valid'
    ? 'Signed and Verified'
    : value === 'NotSigned'
      ? 'Unsigned'
      : 'Verification failed (' + value + ')'
}
