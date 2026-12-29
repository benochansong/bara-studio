import fs from 'node:fs'
import path from 'node:path'
const [input, tmp, dest, stage] = process.argv.slice(2)
if (
  !path.basename(path.dirname(input)).startsWith('bara54-isolated-') ||
  [tmp, dest].some((f) => path.dirname(f) !== path.join(path.dirname(input), 'points'))
)
  throw Error('fixture path')
const bytes = fs.readFileSync(input)
const handle = fs.openSync(tmp, 'wx')
fs.writeFileSync(handle, stage === 'partial' ? bytes.subarray(0, Math.floor(bytes.length / 2)) : bytes)
fs.fsyncSync(handle)
fs.closeSync(handle)
if (stage === 'committed') fs.linkSync(tmp, dest)
process.send(stage)
setTimeout(() => process.exit(1), 15000)
