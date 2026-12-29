import { readFileSync } from 'node:fs'
import { createCanvas, Path2D } from '@napi-rs/canvas'
import * as PE from 'pe-library'
import { Data, Resource } from 'resedit'
import { write, version, product, name, exe, sign } from './common.mjs'
export const ico = 'build/icons/icon.ico'
export function stamp(input) {
  const paths = [
    ...readFileSync('src/renderer/src/components/common/UI.tsx', 'utf8')
      .split('export function Logo()')[1]
      .split('</svg>')[0]
      .matchAll(/\bd="([^"]+)"/g)
  ]
  if (paths.length !== 2) throw Error('Review Logo paths')
  const sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256]
  function png(n) {
    const canvas = createCanvas(n, n),
      ctx = canvas.getContext('2d')
    ctx.scale(n / 40, n / 40)
    ctx.fillStyle = '#13171f'
    ctx.beginPath()
    ctx.roundRect(0, 0, 40, 40, 8)
    ctx.fill()
    ctx.translate(4, 4)
    ctx.fillStyle = '#ffffff'
    for (const [, d] of paths) ctx.fill(new Path2D(d), 'evenodd')
    return canvas.toBuffer('image/png')
  }
  for (const n of [256, 512, 1024]) write('build/icons/icon-' + n + '.png', png(n))
  const header = Buffer.alloc(6 + 16 * sizes.length)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(sizes.length, 4)
  let offset = header.length
  const images = sizes.map((n, i) => {
    const b = png(n),
      at = 6 + 16 * i
    header[at] = header[at + 1] = n % 256
    header.writeUInt16LE(1, at + 4)
    header.writeUInt16LE(32, at + 6)
    header.writeUInt32LE(b.length, at + 8)
    header.writeUInt32LE(offset, at + 12)
    offset += b.length
    return b
  })
  const buf = Buffer.concat([header, ...images])
  write(ico, buf)
  const binary = PE.NtExecutable.from(readFileSync(input), { ignoreCert: true })
  const res = PE.NtExecutableResource.from(binary)
  const icons = Data.IconFile.from(buf).icons.map((item) => item.data)
  const groups = Resource.IconGroupEntry.fromEntries(res.entries)
  if (!groups.length) throw Error('No icon resource')
  for (const group of groups)
    Resource.IconGroupEntry.replaceIconsForResource(res.entries, group.id, group.lang, icons)
  const [v] = Resource.VersionInfo.fromEntries(res.entries)
  const [a, b, c] = version.split('-')[0].split('.').map(Number)
  v.setFileVersion(a, b, c, 0, 1033)
  v.setProductVersion(a, b, c, 0, 1033)
  for (const lang of v.getAllLanguagesForStringValues()) {
    v.setStringValues(lang, {
      CompanyName: '',
      LegalCopyright: '',
      OriginalFilename: name,
      InternalName: product,
      ProductName: product,
      ProductVersion: version,
      FileDescription: product + ' desktop video editor',
      FileVersion: version
    })
  }
  v.outputToResourceEntries(res.entries)
  res.outputResource(binary)
  write(exe, Buffer.from(binary.generate()))
  sign(exe)
}
