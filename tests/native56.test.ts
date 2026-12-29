import { test, expect } from 'vitest'
import { resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { prepare } from '../src/main/exchange/decode'
const path = resolve('../Bara-Canvas/release/BARA-CANVAS-081-Layers.bcanvas')
test.skipIf(!existsSync(path))(
  'real Canvas 081 layered project, native ZIP integrity and original resolution',
  async () => {
    const { sheet, png } = await prepare(path, randomUUID(), ['composite'])
    expect(sheet.parts).toHaveLength(4)
    expect(sheet.parts[3]).toMatchObject({ width: 48, height: 32 })
    expect(png.get('composite')?.length).toBeGreaterThan(100)
    console.log(
      sheet.appVersion,
      sheet.parts.map((v) => [v.name, v.width, v.height, v.alpha])
    )
  }
)
