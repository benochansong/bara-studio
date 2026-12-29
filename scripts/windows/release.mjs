// Local Windows verification only. This command never signs up for services or publishes.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import os from 'node:os'
import { join, dirname, basename, resolve } from 'node:path'
import { revision } from '../qa/revision.mjs'
import {
  read,
  write,
  root,
  reports,
  checkPlatform,
  version,
  product,
  sha,
  run,
  list,
  app,
  archive,
  installer,
  exe,
  notice,
  mkdir,
  verifyTool,
  ffdir
} from './common.mjs'
const mode = process.argv[2]
const data = (n) => read(join(reports, n + '.json'))
const target = join(root, 'BARA-STUDIO-' + version)
const manifestPath = 'Manifest/BUILD_MANIFEST.json'
const checksumPath = 'Checksums/SHA256SUMS.txt'
const languages = ['KO', 'EN']
const fileInfo = (file) => ({ bytes: fs.statSync(file).size, sha256: sha(file) })
const checked = (p) => {
  assert.ok(fs.statSync(p).isFile() && !fs.lstatSync(p).isSymbolicLink(), p)
  return p
}
const source = revision()
const step = (name) => run(process.execPath, [process.env.npm_execpath, 'run', name], { stdio: 'inherit' })
function prepare() {
  checkPlatform()
  assert.match(version, /^\d+\.\d+\.\d+-[\w.-]+$/, 'Only prerelease packages are allowed')
  const lock = read('package-lock.json')
  for (const entry of [lock, lock.packages['']]) assert.equal(entry.version, version)
  for (const tool of ['ffmpeg', 'ffprobe']) verifyTool(join('resources', ffdir, tool + '.exe'), tool)
  for (const lang of languages) {
    const name = 'docs/BARA_STUDIO_User_Manual_' + lang
    assert.ok(fs.readFileSync(name + '.md', 'utf8').includes(version))
    assert.equal(
      fs
        .readFileSync(name + '.pdf')
        .subarray(0, 4)
        .toString(),
      '%PDF'
    )
  }
  for (const [path, h] of Object.entries(read('build/examples.json')))
    assert.equal(sha(join('resources/examples', path)), h)
  console.log(product, version, source, 'local only')
}
function evidence() {
  const qa = read('qa-results/reports/QA_SUMMARY.json'),
    m = data('BUILD_MANIFEST'),
    test = data('PACKAGED_TEST'),
    life = data('LIFECYCLE')
  assert.equal(m.sourceFingerprint, source)
  assert.equal(qa.revision, source)
  assert.equal(qa.version, version)
  assert.ok(
    qa.valid &&
      qa.results.length >= 15 &&
      qa.results.every((r) => r.status === 'PASS' && r.revision === source)
  )
  assert.equal(test.asar, m.asar)
  assert.equal(test.exe, life.installed)
  assert.equal(life.exe, sha(exe))
  assert.ok(life.emptyAfterRemoval && life.userFilePreserved)
  assert.equal(life.setup, sha(installer))
  assert.equal(life.steps.at(-1).mode, 'remove')
  assert.deepEqual(
    life.steps.map((s) => s.mode),
    ['fresh', 'repair', 'remove', 'reinstall', 'remove']
  )
  assert.equal(data('REINSTALLED60').asar, m.asar)
  assert.equal(data('REINSTALLED60').setup, life.setup)
  assert.equal(data('REINSTALLED60').cleanShutdown, true)
  assert.equal(data('REINSTALLED60').projectSha256, data('Installed60-Demo').projectSha256)
  assert.equal(test.closed, true)
  assert.equal(test.frames, 1800)
  const media = ['Newssue', 'Growth', 'Kido', 'Career', 'Mechanics', 'Demo'].map((name) => {
    const r = data('Installed60-' + name)
    assert.equal(r.asar, m.asar)
    assert.equal(r.mode, 'Installed')
    assert.equal(r.cleanShutdown, true)
    assert.equal(r.frames, name === 'Demo' ? 5400 : 120)
    if (name === 'Kido') assert.equal(r.png, 120)
    assert.equal(sha(r.output), r.sha256)
    assert.equal(sha(r.file), r.projectSha256)
    return { name, frames: r.frames, png: r.png, sha256: r.sha256 }
  })
  assert.ok(!m.remoteUpdates)
  for (const item of m.files) assert.equal(sha(join(root, item.path)), item.sha256)
  return { qa, m, media }
}
function gitState() {
  const git = (...args) =>
    run('git', ['-c', 'safe.directory=' + process.cwd().replaceAll('\\', '/'), ...args], {
      stdio: ['ignore', 'pipe', 'ignore']
    }).trim()
  try {
    const dirty = !!git('status', '--porcelain', '--untracked-files=normal')
    let commit = null
    try {
      commit = git('rev-parse', '--verify', 'HEAD')
    } catch {
      /* no commit */
    }
    return { commit, workingTree: dirty ? 'modified or untracked' : 'clean' }
  } catch {
    return { commit: null, workingTree: 'unknown' }
  }
}
const portableName = (f) => f.replaceAll('\\', '/')
function copy(src, folder, name = basename(src)) {
  const dest = join(folder, name)
  mkdir(dirname(dest))
  fs.copyFileSync(checked(src), dest, fs.constants.COPYFILE_EXCL)
  assert.equal(sha(src), sha(dest))
}
const files = (dir) => list(dir).map(portableName).sort()
function verify(dir) {
  const { m, qa, media } = evidence()
  assert.equal(fs.realpathSync(dir), dir)
  const manifest = read(join(dir, manifestPath))
  assert.equal(manifest.version, version)
  assert.equal(manifest.sourceFingerprint, source)
  assert.equal(manifest.asar, m.asar)
  assert.equal(manifest.testStatus.verifiedAt, qa.date)
  assert.deepEqual(manifest.testStatus.media, media)
  assert.equal(sha(join(dir, 'Installer', basename(installer))), sha(installer))
  assert.equal(sha(join(dir, 'ZIP Package', basename(archive))), sha(archive))
  const expected = files(dir).filter((p) => p !== checksumPath)
  assert.deepEqual(
    expected.filter((p) => p !== manifestPath),
    manifest.contents.map((f) => f.path)
  )
  const lines = expected.map((p) => sha(checked(join(dir, p))) + '  ' + p + '\n').join('')
  assert.equal(fs.readFileSync(join(dir, checksumPath), 'utf8'), lines)
  for (const { path, ...info } of manifest.contents) assert.deepEqual(info, fileInfo(join(dir, path)))
  console.log(expected.length, 'independent checksum comparisons passed')
}
function assemble() {
  const { qa, m, media } = evidence()
  assert.ok(!fs.existsSync(target), 'Preserve previous package by moving it before rebuilding')
  const dir = fs.mkdtempSync(join(root, '.staging-'))
  copy(installer, join(dir, 'Installer'))
  copy(archive, join(dir, 'ZIP Package'))
  for (const lang of languages) {
    for (const name of [
      'BARA_STUDIO_User_Manual_' + lang + '.md',
      'BARA_STUDIO_User_Manual_' + lang + '.pdf',
      'INSTALLATION_GUIDE_' + lang + '.md',
      'QUICK_START_' + lang + '.md'
    ])
      copy(join('docs', name), join(dir, 'Documents'))
    copy('docs/RELEASE_NOTES_1.0.0_' + lang + '.md', join(dir, 'Release-Notes'))
  }
  for (const name of ['UNINSTALL_GUIDE.md', 'KNOWN_ISSUES.md'])
    copy(join('docs', name), join(dir, 'Documents'))
  copy('CHANGELOG.md', join(dir, 'Release-Notes'))
  const licenses = join(dir, 'Licenses')
  copy(join(app, 'resources/licenses', notice), licenses)
  copy(join(app, 'LICENSE'), licenses, 'Electron-LICENSE.txt')
  copy(join(app, 'LICENSES.chromium.html'), licenses)
  copy(join(app, 'resources', ffdir, 'LICENSE'), licenses, 'FFmpeg-LICENSE.txt')
  copy('docs/FFMPEG_LICENSE.md', licenses)
  const contents = files(dir).map((path) => {
    const file = join(dir, path)
    if (/\.(md|txt)$/i.test(file))
      assert.doesNotMatch(
        fs.readFileSync(file, 'utf8'),
        /\b[a-z]:[\\/]Users[\\/]|-----BEGIN (?:\w+ )?PRIVATE KEY|sk-proj-[\w-]{30}/i,
        path
      )
    return { path, ...fileInfo(file) }
  })
  write(join(dir, manifestPath), {
    product,
    version,
    buildNumber: m.buildNumber,
    buildTime: m.built,
    git: gitState(),
    sourceFingerprint: source,
    os: os.platform() + ' ' + os.release(),
    architecture: os.arch(),
    electron: m.electron,
    media: data('PACKAGE_VALIDATION').versions,
    asar: m.asar,
    artifacts: m.files.map(({ path, ...rest }) => rest),
    signing: m.signing,
    publicDistribution: false,
    updates: false,
    channel: m.channel,
    format: 'Local test package. ZIP uses profile settings.',
    testStatus: {
      verifiedAt: qa.date,
      groups: qa.results.map((r) => [r.name, r.status]),
      units: qa.results.find((r) => r.name === 'unit').counts,
      media
    },
    contents
  })
  write(
    join(dir, checksumPath),
    files(dir)
      .map((p) => sha(join(dir, p)) + '  ' + p + '\n')
      .join('')
  )
  verify(dir)
  fs.renameSync(dir, target)
  console.log('Local package ready for review', target)
}
function report() {
  const { m, qa, media } = evidence()
  const rows = []
  function add(p, purpose) {
    const path = resolve(p)
    const s = fs.statSync(checked(path))
    rows.push({
      path,
      name: basename(p),
      purpose,
      exists: true,
      bytes: s.size,
      created: s.birthtime.toISOString(),
      modified: s.mtime.toISOString(),
      sha256: sha(p)
    })
  }
  for (const p of files(target)) add(join(target, p), p.split('/')[0])
  for (const p of files(app)) add(join(app, p), 'Windows runtime')
  for (const r of media) {
    const test = data('Installed60-' + r.name)
    add(test.output, 'Validated render')
    add(test.file, 'Saved edit')
    for (const f of list(dirname(test.file)).filter((p) => /^View-.+\.png$/i.test(p)))
      add(join(dirname(test.file), f), 'Output sample')
  }
  for (const f of files('src/renderer/src/desktop/covers'))
    add(join('src/renderer/src/desktop/covers', f), 'Example cover')
  const dir = join(root, 'Internal-Reports')
  mkdir(dir)
  write(join(dir, 'ARTIFACTS.json'), { build: m.buildNumber, revision: source, verified: qa.date, rows })
  write(
    join(dir, 'ARTIFACTS.md'),
    [
      '# 로컬 파일 실측 목록',
      '',
      '존재 여부와 SHA-256을 확인한 파일이다. 시험 설치 폴더의 제거 파일과 바로가기는 제거 절차에서 삭제됐으며 LIFECYCLE.json에 기록했다.',
      '',
      '|용도|파일|바이트|생성 UTC|SHA-256|',
      '|---|---|---:|---|---|',
      ...rows.map((r) => [r.purpose, r.path, r.bytes, r.created, r.sha256].join('|'))
    ].join('\n')
  )
}
assert.ok(['prepare', 'build', 'verify', 'report', 'local'].includes(mode))
prepare()
if (mode === 'build')
  for (const cmd of ['package:win', 'verify:package', 'dist:win', 'dist:zip', 'verify:installer']) step(cmd)
if (mode === 'local') assemble()
if (['local', 'report', 'verify'].includes(mode)) verify(target)
if (['local', 'report'].includes(mode)) report()
