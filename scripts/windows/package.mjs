import fs from 'node:fs'
import { join, basename, dirname, resolve } from 'node:path'
import { createPackageWithOptions } from '@electron/asar'
import { stamp } from './icons.mjs'
import {
  read,
  write,
  checkPlatform,
  app,
  root,
  resources,
  ffdir,
  notice,
  verifyTool,
  product,
  pkg,
  version,
  reports,
  appId,
  mkdir,
  sha,
  list
} from './common.mjs'
import { revision } from '../qa/revision.mjs'
checkPlatform()
const sourceFingerprint = revision()
const built = fs
  .readFileSync('out/renderer/index.html', 'utf8')
  .match(/name="studio-build" content="([^"]+)"/)?.[1]
if (!built || new Date(built).toISOString() !== built) throw Error('Missing build date')
const cache = resolve('.tools/win58')
mkdir(cache)
const stage = fs.mkdtempSync(join(cache, 'app-'))
const runtime = 'node_modules/electron/dist'
const lock = read('package-lock.json')
if (fs.existsSync(app)) {
  // Never overwrite a running editor, user-selected folder or unrecognized output.
  if (
    fs.lstatSync(app).isSymbolicLink() ||
    fs.realpathSync(app) !== app ||
    !fs.existsSync(join(app, 'resources/studio-build.json')) ||
    read(join(app, 'resources/studio-build.json')).appId !== appId
  )
    throw Error('Move the previous output to a safe directory first')
  fs.renameSync(app, join(cache, 'previous-' + Date.now()))
}
mkdir(resources)
write(join(resources, 'studio-build.json'), { appId, version, channel: 'alpha', updates: false, arch: 'x64' })
function copy(source, dest) {
  if (fs.lstatSync(source).isSymbolicLink()) throw Error('Resource link ' + source)
  mkdir(dirname(dest))
  fs.copyFileSync(source, dest, fs.constants.COPYFILE_EXCL)
}
for (const file of list(runtime)) {
  if (
    file === 'electron.exe' ||
    (file.startsWith('resources') && file !== 'resources.pak') ||
    (file.startsWith('locales') && !/^(ko|en-US)\.pak$/.test(basename(file)))
  )
    continue
  copy(join(runtime, file), join(app, file))
}
stamp(join(runtime, 'electron.exe'))
write(join(stage, 'package.json'), {
  name: pkg.name,
  productName: product,
  version,
  main: pkg.main,
  description: pkg.description
})
for (const file of list('out')) {
  if (!/^(?:main|preload|renderer)[\\/].*\.(?:js|css|html|wasm|png|jpg|webp|svg|woff2?)$/i.test(file))
    throw Error('Review output ' + file)
  if (file.endsWith('.js')) {
    const source = fs
      .readFileSync(join('out', file), 'utf8')
      .replace(/^\/\/ .*\?nodeWorker&importer=.*$/gm, '')
    if (/[A-Z]:[\\/]+Users[\\/]/i.test(source)) throw Error('Absolute path in ' + file)
    write(join(stage, 'out', file), source)
  } else copy(join('out', file), join(stage, 'out', file))
}
const inventory = []
let notices =
  fs.readFileSync('THIRD_PARTY_NOTICES.md', 'utf8') +
  '\nElectron and Node.js runtime notices are included in LICENSE and LICENSES.chromium.html.\n'
const bundled = new Set(['react', 'react-dom', 'scheduler', 'lucide-react', 'zustand', 'three', 'pdfjs-dist'])
for (const [path, dep] of Object.entries(lock.packages)) {
  if (
    !path ||
    dep.dev ||
    (dep.os && !dep.os.includes('win32')) ||
    (dep.cpu && !dep.cpu.includes('x64')) ||
    /node_modules\/(?:@types|csstype)/.test(path)
  )
    continue
  const meta = read(join(path, 'package.json'))
  const files = list(path).filter((s) => !s.includes('node_modules'))
  const licenses = files.filter((f) => /^(?:license|notice|copying)(?:\..*)?$/i.test(f))
  inventory.push({
    name: meta.name,
    version: meta.version,
    license: meta.license,
    integrity: dep.integrity,
    licenses
  })
  notices +=
    '\n\n' +
    meta.name +
    ' ' +
    meta.version +
    ' · ' +
    meta.license +
    '\n' +
    licenses.map((f) => fs.readFileSync(join(path, f), 'utf8')).join('\n')
  if (bundled.has(meta.name)) continue
  for (const file of files) {
    if (
      !/\.(?:mjs|js|json|cjs|node|wasm)$/i.test(file) ||
      /(^|[\\/])(?:tests?|docs|bench|fixtures|examples|__tests__|src)[\\/]/.test(file)
    )
      continue
    copy(join(path, file), join(stage, path, file))
  }
}
write(join(reports, 'DEPENDENCY_REPORT.json'), {
  electron: pkg.devDependencies.electron,
  packages: inventory,
  buildTools: pkg.devDependencies
})
write(join(resources, 'licenses', notice), notices)
write(join(root, 'licenses', notice), notices)
for (const file of [
  ...['KO', 'EN'].flatMap((l) => [
    'QUICK_START_' + l + '.md',
    'BARA_STUDIO_User_Manual_' + l + '.md',
    'BARA_STUDIO_User_Manual_' + l + '.pdf'
  ]),
  'USER_GUIDE_EN.md',
  'USER_GUIDE_KO.md',
  'FFMPEG_LICENSE.md',
  'BARA_SCENE_EXCHANGE.md',
  'BARA_ENGINE_INTEGRATION.md'
])
  copy(join('docs', file), join(resources, 'help', file))
for (const [f, expected] of Object.entries(read('build/examples.json'))) {
  if (!/^(Welcome|News|Cinematic|Education|Shorts|Studio3D)\/(\1\.barastudio|Media\/\w+\.(mp4|png))$/.test(f))
    throw Error('Unexpected sample ' + f)
  const src = join('resources/examples', f)
  if (sha(src) !== expected) throw Error('Review changed example before bundling ' + f)
  if (f.endsWith('.barastudio') && /users[\\/]|sk-proj-|PRIVATE KEY/i.test(fs.readFileSync(src, 'utf8')))
    throw Error('Inspect sample ' + f)
  copy(src, join(resources, 'examples', f))
}
copy('docs/examples/BaraScene/manifest.json', join(resources, 'samples/BaraScene/manifest.json'))
for (const name of ['ffmpeg', 'ffprobe']) {
  const file = join('resources', ffdir, name + '.exe')
  verifyTool(file, name)
  copy(file, join(resources, ffdir, name + '.exe'))
}
copy(join('resources', ffdir, 'LICENSE'), join(resources, ffdir, 'LICENSE'))
for (const file of ['models.py', 'worker.py', 'transcribe.py', 'requirements.txt'])
  copy(join('python/speech', file), join(resources, 'python/speech', file))
copy('build/icons/icon.ico', join(resources, 'icon.ico'))
await createPackageWithOptions(stage, join(resources, 'app.asar'), { unpack: '*.node' })
write(join(reports, 'BUILD_REPORT.json'), {
  version,
  appId,
  sourceFingerprint,
  built,
  buildNumber: built.replace(/\D/g, '').slice(0, 14),
  created: new Date().toISOString(),
  target: 'win32-x64',
  electron: pkg.devDependencies.electron,
  asar: sha(join(resources, 'app.asar')),
  config: 'scripts/windows/package.mjs',
  installed: list(app).reduce((s, p) => s + fs.statSync(join(app, p)).size, 0)
})
console.log(app, version)
