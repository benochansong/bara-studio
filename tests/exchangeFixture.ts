import { createCanvas } from '@napi-rs/canvas'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { manifest } from '../src/shared/exchange/model'
export async function artwork(root: string, second = false) {
  const dir = join(root, 'BaraAsset')
  await mkdir(join(dir, 'layers'), { recursive: true })
  const width = 1920,
    height = 1080,
    checksums: Record<string, string> = {}
  for (const name of ['badge', 'figure', 'mask']) {
    const c = createCanvas(width, height)
    const g = c.getContext('2d')
    if (name === 'badge') {
      g.fillStyle = second ? '#ea624a' : '#106ec4'
      g.shadowColor = '#080c18aa'
      g.shadowBlur = 12
      g.shadowOffsetY = 9
      g.fillRect(215, 128, 396, 88)
      g.fillStyle = '#fff'
      g.shadowBlur = g.shadowOffsetY = 0
      g.font = 'bold 35px "Malgun Gothic"'
      g.fillText('N   경제  /  NEWS', 248, 185)
    } else if (name === 'mask') {
      g.fillStyle = '#fff'
      g.beginPath()
      g.roundRect(215, 128, 396, 88, 14)
      g.fill()
    } else {
      g.fillStyle = '#2c3c59a0'
      g.shadowColor = '#080c18aa'
      g.shadowBlur = 20
      g.shadowOffsetY = 10
      g.beginPath()
      g.roundRect(1320, 680, 335, 122, 22)
      g.fill()
      g.shadowBlur = g.shadowOffsetY = 0
      for (let i = 0; i < 7; i++) {
        g.fillStyle = ['#ffa555', '#e6f4ff', '#79dbf1'][i % 3]
        const h = 24 + 8 * i
        g.fillRect(1360 + i * 39, 780 - h, 27, h)
      }
    }
    const bytes = c.toBuffer('image/png'),
      key = 'layers/' + name + '.png'
    checksums[key] = createHash('sha256').update(bytes).digest('hex')
    if (!second || name === 'badge') await writeFile(join(dir, key), bytes)
  }
  const data = manifest.parse({
    schemaVersion: 1,
    exchangeId: 'example',
    assetId: 'news',
    assetType: 'design',
    assetName: 'Newssue',
    sourceApplication: 'BARA STUDIO',
    sourceApplicationVersion: '0.10.0',
    sourceDocumentId: 'Newssue-56',
    sourceRevision: second ? '2' : '1',
    createdAt: '2026-12-28T00:00:00.000Z',
    modifiedAt: second ? '2026-12-28T00:05:00.000Z' : '2026-12-28T00:00:00.000Z',
    width,
    height,
    pixelRatio: 1,
    colorSpace: 'sRGB',
    alphaMode: 'straight',
    checksums,
    layers: ['badge', 'figure'].map((id, order) => ({
      layerId: id,
      type: 'image',
      order,
      name: order ? 'Graph' : 'Logo',
      bounds: { x: 0, y: 0, width, height },
      file: 'layers/' + id + '.png',
      mask: order ? undefined : 'layers/mask.png'
    }))
  })
  const file = join(dir, 'manifest.json')
  await writeFile(file, JSON.stringify(data, null, 2))
  return file
}
