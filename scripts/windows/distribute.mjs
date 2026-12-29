import fs from 'node:fs'
import { resolve, dirname, join } from 'node:path'
import assert from 'node:assert/strict'
import {
  checkPlatform,
  run,
  app,
  archive,
  installer,
  resources,
  list,
  mkdir,
  sign,
  notice,
  write,
  version,
  sha,
  read,
  reports
} from './common.mjs'
checkPlatform()
const mode = process.argv[2]
const build = read(join(reports, 'BUILD_REPORT.json'))
assert.equal(build.version, version)
assert.equal(build.asar, sha(join(resources, 'app.asar')))
const temp = resolve('.tools/win58')
mkdir(temp)
if (mode === 'zip') {
  const output = join(temp, 'package-' + Date.now() + '.zip')
  const bin = resolve('node_modules/7zip-bin/win/x64/7za.exe')
  run(bin, ['a', '-tzip', '-mx=3', '-mmt=4', output, '.'], { cwd: app })
  run(bin, ['t', output])
  mkdir(dirname(archive))
  fs.copyFileSync(output, archive)
  console.log(archive)
} else {
  assert.equal(mode, 'setup')
  let nsis = process.env.BARA_MAKENSIS
  if (!nsis) {
    const cache = join(process.env.USERPROFILE, 'AppData/Local/electron-builder/Cache/nsis-3.0.4.1')
    const path =
      fs.existsSync(cache) && list(cache).find((x) => x.toLowerCase().endsWith('bin\\makensis.exe'))
    if (path) nsis = join(cache, path)
  }
  if (!nsis) throw Error('Set BARA_MAKENSIS to the installed NSIS 3 makensis.exe')
  const files = list(app),
    dirs = new Set()
  for (const file of files) {
    assert.ok(!/[\r\n"$*?]/.test(file))
    for (let p = dirname(file); p !== '.'; p = dirname(p)) dirs.add(p)
  }
  const remove = join(temp, 'remove.nsh'),
    checks = join(temp, 'paths.nsh'),
    license = join(temp, 'notices.txt')
  write(
    remove,
    [
      ...files.map((p) => 'Delete "$INSTDIR\\' + p + '"'),
      // Set insertion depends on which file is seen first. Remove each child before its parent.
      ...[...dirs].sort((a, b) => b.length - a.length).map((p) => 'RMDir "$INSTDIR\\' + p + '"')
    ].join('\r\n')
  )
  write(checks, [...dirs].map((p) => '!insertmacro noLink "$INSTDIR\\' + p + '" bad').join('\r\n'))
  write(
    license,
    Buffer.from('\ufeff' + fs.readFileSync(join(resources, 'licenses', notice), 'utf8'), 'utf16le')
  )
  mkdir(dirname(installer))
  const defs = {
    VER: version,
    NUMERIC: version.split('-')[0] + '.0',
    BASE: resolve('.'),
    DEST: installer,
    REMOVE: remove,
    CHECKDIRS: checks,
    NOTICE: license,
    SIZE: Math.ceil(build.installed / 1024)
  }
  const log = run(
    nsis,
    [
      '/V3',
      '/INPUTCHARSET',
      'UTF8',
      ...Object.entries(defs).map(([k, v]) => '/D' + k + '=' + v),
      resolve('build/installer/studio.nsi')
    ],
    { stdio: 'inherit' }
  )
  sign(installer)
  console.log(installer, log ?? '')
}
