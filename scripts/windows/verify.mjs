import fs from 'node:fs'
import { join, relative, basename } from 'node:path'
import assert from 'node:assert/strict'
import { listPackage, extractFile } from '@electron/asar'
import { Data } from 'resedit'
import {
  pkg,
  product,
  appId,
  version,
  read,
  write,
  checkPlatform,
  root,
  app,
  resources,
  ffdir,
  verifyTool,
  exe,
  archive,
  installer,
  signature,
  sha,
  run,
  reports,
  list
} from './common.mjs'
import { revision } from '../qa/revision.mjs'
checkPlatform()
const asar = join(resources, 'app.asar'),
  build = read(join(reports, 'BUILD_REPORT.json'))
assert.equal(build.version, version)
assert.equal(build.sourceFingerprint, revision(), 'Sources changed, rebuild before verifying')
assert.equal(build.asar, sha(asar))
const paths = listPackage(asar)
const js = paths.filter((p) => /[/\\]out[/\\].*\.js$/.test(p))
const source = extractFile(asar, 'package.json').toString()
assert.equal(JSON.parse(source).version, version)
for (const key of ['out/main/index.js', 'out/preload/index.js', 'out/renderer/index.html'])
  assert.ok(extractFile(asar, join(key)).length)
for (const p of js) {
  const body = extractFile(asar, p.slice(1)).toString()
  assert.ok(!/C:[\\/]+Users[\\/]|-----BEGIN (?:RSA |EC )?PRIVATE KEY-----|sk-proj-[\w-]{40}/i.test(body), p)
}
const files = list(app)
const examples = read('build/examples.json')
for (const [id, h] of Object.entries(examples)) assert.equal(sha(join(resources, 'examples', id)), h, id)
for (const file of list(join(resources, 'help')))
  assert.equal(sha(join(resources, 'help', file)), sha(join('docs', file)))
for (const file of [...files, ...paths]) {
  const path = file.replaceAll('\\', '/')
  if (path.startsWith('resources/examples/')) {
    assert.ok(Object.hasOwn(examples, path.slice('resources/examples/'.length)))
    continue
  }
  assert.doesNotMatch(
    file,
    /(?:^|[\\/])(?:\.git|\.env(?:\..+)?|tests?|test-output|\.tools|\.github|coverage)(?:[\\/]|$)|\.(?:pfx|pem|key|map|log|barastudio|sqlite|db|mp4|wav)$/i
  )
}
const native = files.filter((x) => x.endsWith('.node'))
assert.equal(native.length, 1)
assert.match(native[0], /win32-x64-msvc/)
const pe = (file) => {
  const b = fs.readFileSync(file)
  assert.equal(b.toString('ascii', 0, 2), 'MZ')
  return b.readUInt16LE(b.readUInt32LE(60) + 4)
}
assert.equal(pe(exe), 34404)
assert.equal(pe(join(app, native[0])), 34404)
const icon = Data.IconFile.from(fs.readFileSync(join(resources, 'icon.ico')))
assert.equal(icon.icons.length, 9)
const bin = join(resources, ffdir)
const versions = {}
for (const tool of ['ffmpeg', 'ffprobe']) {
  const p = join(bin, tool + '.exe')
  verifyTool(p, tool)
  assert.equal(pe(p), 34404)
  versions[tool] = run(p, ['-version']).split('\n')[0]
}
const ff = join(bin, 'ffmpeg.exe')
const encoders = run(ff, ['-hide_banner', '-encoders']),
  decoders = run(ff, ['-hide_banner', '-decoders'])
assert.match(encoders, /libx264/)
assert.match(decoders, /h264/)
write(join(reports, 'PACKAGE_VALIDATION.json'), {
  version,
  appId,
  files: files.length,
  asarFiles: paths.length,
  native,
  iconSizes: icon.icons.length,
  versions,
  workers: js.filter((p) => /worker/i.test(p)),
  bytes: files.reduce((s, p) => s + fs.statSync(join(app, p)).size, 0),
  validated: new Date().toISOString()
})
if (process.argv[2] === 'setup') {
  assert.equal(pe(installer), 332)
  assert.equal(fs.readFileSync(archive).toString('ascii', 0, 2), 'PK')
  const seven = join(process.cwd(), 'node_modules/7zip-bin/win/x64/7za.exe')
  run(seven, ['t', archive])
  const verifyZip = run(seven, ['e', '-so', archive, 'resources\\app.asar'], {
    encoding: 'buffer',
    maxBuffer: 128 * 1024 ** 2
  })
  assert.equal((await import('node:crypto')).createHash('sha256').update(verifyZip).digest('hex'), build.asar)
  const artifacts = [
    exe,
    installer,
    archive,
    asar,
    ...['ffmpeg.exe', 'ffprobe.exe'].map((n) => join(bin, n))
  ].map((p) => ({
    name: basename(p),
    path: relative(root, p).replaceAll('\\', '/'),
    bytes: fs.statSync(p).size,
    sha256: sha(p),
    signing: p.endsWith('.exe') ? signature(p) : 'N/A'
  }))
  const manifest = {
    product,
    ...build,
    applicationRevision: build.asar,
    files: artifacts,
    signing: process.env.BARA_SIGN_THUMBPRINT ? 'Configured' : 'Signing Not Configured',
    channel: 'alpha',
    remoteUpdates: false,
    installerTechnology: 'NSIS',
    electron: pkg.devDependencies.electron
  }
  write(join(reports, 'BUILD_MANIFEST.json'), manifest)
  write(
    join(root, 'checksums/SHA256SUMS.txt'),
    artifacts.map((a) => a.sha256 + '  ' + a.path).join('\n') + '\n'
  )
  write(join(reports, 'INSTALLER_VALIDATION.json'), {
    verifiedAt: new Date().toISOString(),
    files: artifacts,
    archiveCheck: true
  })
  console.log(artifacts.slice(0, 3))
}
console.log('Verified Windows x64 package', version)
