import { read, sha, run, root, reports } from './common.mjs'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const manifest = read(join(reports, 'BUILD_MANIFEST.json'))
for (const file of manifest.files) assert.equal(sha(join(root, file.path)), file.sha256, file.path)
run(process.execPath, ['scripts/windows/verify.mjs', 'setup'], { stdio: 'inherit' })
const validation = read(join(reports, 'PACKAGED_TEST.json'))
assert.equal(validation.frames, 1800)
assert.equal(validation.asar, manifest.asar)
assert.ok(validation.closed)
console.log('Local package and video verified. Public distribution remains disabled.')
