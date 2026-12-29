import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { join, resolve, dirname, basename } from 'node:path'
import fs from 'node:fs'
import { installer, exe, reports, run, sha, write, list, read, app, mkdir, name } from './common.mjs'
import { setTimeout as sleep } from 'node:timers/promises'
const reg = join(process.env.SystemRoot, 'System32/reg.exe')
const key = 'HKCU\\Software\\BARA Studio\\Tests\\Install58'
function state() {
  try {
    return run(reg, ['query', key, '/s', '/reg:64'])
  } catch (e) {
    if (e.status !== 1) throw e
    return ''
  }
}
const mode = process.argv[2]
const report = join(reports, 'LIFECYCLE.json')
const base = resolve('test-output')
mkdir(base)
const initial = mode === 'fresh'
const record = initial ? { dir: fs.mkdtempSync(join(base, 'Windows58-')), steps: [] } : read(report)
assert.ok(dirname(record.dir) === base && /^Windows58-[a-zA-Z0-9]+$/.test(basename(record.dir)))
const dest = join(record.dir, '한글 편집기'),
  sentinel = join(dest, 'keep.user'),
  profile = join(record.dir, 'Profile')
const check = () => assert.equal(fs.realpathSync(dest), dest)
const t = Date.now()
function invoke(file, args) {
  execFileSync(file, args, {
    windowsHide: true,
    windowsVerbatimArguments: true,
    timeout: 300000,
    stdio: 'inherit'
  })
}
if (mode === 'remove') {
  check()
  assert.match(state(), /BARA STUDIO/)
  const uninstall = join(dest, 'Uninstall BARA STUDIO.exe')
  assert.equal(sha(uninstall), record.uninstaller)
  invoke(uninstall, ['/S'])
  for (let i = 0; i < 100 && (fs.existsSync(join(dest, name)) || state()); i++) await sleep(300)
  assert.equal(state(), '')
  for (const file of [name, 'Desktop.lnk', 'Menu/BARA STUDIO.lnk', 'resources/app.asar'])
    assert.ok(!fs.existsSync(join(dest, file)))
  // First removal must leave an installable location. On the second pass
  // the deliberately added file is the only entry that can remain.
  const final = record.steps.at(-1).mode === 'reinstall'
  for (let i = 0; i < 50 && fs.existsSync(join(dest, 'resources')); i++) await sleep(200)
  if (fs.existsSync(dest)) check()
  assert.deepEqual(fs.existsSync(dest) ? fs.readdirSync(dest) : [], final ? ['keep.user'] : [])
  if (final) assert.equal(fs.readFileSync(sentinel, 'utf8'), 'retain')
  assert.equal(fs.readFileSync(join(profile, 'keep.user'), 'utf8'), 'retain')
  record[final ? 'userFilePreserved' : 'emptyAfterRemoval'] = true
} else {
  assert.ok(['fresh', 'repair', 'reinstall'].includes(mode))
  if (mode === 'reinstall') {
    assert.equal(record.steps.at(-1).mode, 'remove')
    assert.equal(record.setup, sha(installer))
    assert.equal(record.emptyAfterRemoval, true)
    if (fs.existsSync(dest)) {
      check()
      assert.deepEqual(fs.readdirSync(dest), [])
    }
  }
  if (mode === 'repair') {
    check()
    assert.match(state(), /BARA STUDIO/)
    assert.equal(sha(join(dest, name)), record.exe)
    assert.equal(sha(installer), record.setup)
  } else assert.equal(state(), '', 'Isolated installer key already in use')

  const flags = ['/S', '/ISOLATEDTEST', ...(mode === 'repair' ? ['/KOREAN'] : []), '/D=' + dest]
  invoke(installer, flags)
  check()
  const result = state()
  assert.match(result, /BARAStudio.Project/)
  assert.match(result, /BARA STUDIO.exe/)
  for (const file of [
    name,
    'Desktop.lnk',
    'Menu/BARA STUDIO.lnk',
    'Menu/BARA STUDIO Help.lnk',
    'Menu/Uninstall BARA STUDIO.lnk',
    'studio-install.ini'
  ])
    assert.ok(fs.existsSync(join(dest, file)), file)
  for (const file of list(app)) assert.equal(sha(join(dest, file)), sha(join(app, file)), file)
  record.exe = sha(exe)
  record.setup = sha(installer)
  record.installed = join(dest, name)
  record.uninstaller = sha(join(dest, 'Uninstall BARA STUDIO.exe'))
  const ini = fs.readFileSync(join(dest, 'studio-install.ini'), 'latin1').replaceAll('\0', '')
  assert.ok(ini.includes('Language=' + (mode === 'repair' ? '1042' : '1033')), ini)
  if (initial) {
    mkdir(profile)
    fs.writeFileSync(join(profile, 'keep.user'), 'retain', { flag: 'wx' })
  } else assert.equal(fs.readFileSync(join(profile, 'keep.user'), 'utf8'), 'retain')
  if (mode === 'reinstall') fs.writeFileSync(sentinel, 'retain', { flag: 'wx' })
  record.bytes = list(dest).reduce((n, p) => n + fs.statSync(join(dest, p)).size, 0)
}
record.steps.push({ mode, ms: Date.now() - t })
write(report, record)
console.log(record)
