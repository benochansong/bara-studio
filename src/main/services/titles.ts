import { overflow } from '../../shared/graphics/typography'
import { GlobalFonts, createCanvas } from '@napi-rs/canvas'
import { dialog, type BrowserWindow } from 'electron'
import { readFile, lstat, writeFile } from 'node:fs/promises'
import { basename, extname } from 'node:path'
import { brand, fontName, face, type Title } from '../../shared/titles/model'
import { layout, resetLayout, type Size } from '../../shared/titles/layout'
const imports = new Map<string, Buffer>()
let imported = 0
export function titleCheck(c: Title, s: Size) {
  if (c.text.motionGraphic)
    return overflow(
      createCanvas(1, 1).getContext('2d') as unknown as CanvasRenderingContext2D,
      c.text.motionGraphic
    )
      ? 'titleOverflow'
      : undefined
  const f = face(c.text),
    d = f.design
  if (
    c.text.rejectedDesign !== undefined ||
    !fontName.safeParse(c.text.font).success ||
    f.value.length > 20000
  )
    return 'titleInvalid'
  const families = [f.font, ...d.runs.map((v) => v.style.font), d.graphic.secondaryFont, d.graphic.numberFont]
  if (families.some((v) => v && !GlobalFonts.has(v))) return 'missingFont'
  if ([d.fill, ...d.runs.map((r) => r.style.fill)].some((fill) => fill?.mode === 'image' && !fill.image))
    return 'titleImage'
  if (layout(createCanvas(1, 1).getContext('2d') as unknown as CanvasRenderingContext2D, f, s).overflow)
    return 'titleOverflow'
}
export async function titleAssets(win: BrowserWindow, input: unknown) {
  try {
    if (input === 'fonts')
      return {
        fonts: GlobalFonts.families
          .map((v) => v.family)
          .filter((f) => fontName.safeParse(f).success)
          .sort()
      }
    if (input === 'data') {
      const d = await dialog.showOpenDialog(win, {
        filters: [{ name: 'CSV / JSON / TXT', extensions: ['csv', 'json', 'txt'] }],
        properties: ['openFile']
      })
      if (d.canceled) return 'cancelled'
      const file = d.filePaths[0],
        s = await lstat(file),
        ext = extname(file).toLowerCase()
      if (!s.isFile() || s.size > 2000000 || !['.csv', '.json', '.txt'].includes(ext)) return 'failed'
      return {
        data: (await readFile(file, 'utf8')).replace(/^\uFEFF/, ''),
        format: ext === '.csv' ? 'csv' : ext === '.json' ? 'json' : 'plain'
      }
    }
    if (input === 'font') {
      const extensions = ['ttf', 'otf', 'woff', 'woff2']
      const choice = await dialog.showOpenDialog(win, {
        filters: [{ name: 'Fonts', extensions }],
        properties: ['openFile']
      })
      if (choice.canceled) return 'cancelled'
      const file = choice.filePaths[0],
        stat = await lstat(file)
      if (
        !stat.isFile() ||
        stat.size > 32 * 1024 * 1024 ||
        !extensions.includes(extname(file).slice(1).toLowerCase())
      )
        return 'failed'
      const buf = await readFile(file)
      if (
        !['00010000', '4f54544f', '774f4646', '774f4632', '74727565'].includes(
          buf.subarray(0, 4).toString('hex')
        )
      )
        return 'failed'
      const name = fontName.parse('BARA ' + basename(file, extname(file)))
      const cached = imports.get(name)
      if (cached && !cached.equals(buf)) return 'failed'
      if (!cached) {
        if (GlobalFonts.has(name) || buf.length + imported > 128 * 1024 * 1024) return 'failed'
        if (!GlobalFonts.register(buf, name)) return 'failed'
        imports.set(name, buf)
        imported += buf.length
      }
      resetLayout()
      return { name, bytes: new Uint8Array(buf) }
    }
    const filters = [{ name: 'BARA Brand Kit', extensions: ['json'] }]
    if (input === null) {
      const d = await dialog.showOpenDialog(win, { filters, properties: ['openFile'] })
      if (d.canceled) return 'cancelled'
      const file = d.filePaths[0],
        stat = await lstat(file)
      if (!stat.isFile() || stat.size > 256000 || extname(file).toLowerCase() !== '.json') return 'failed'
      return { brand: brand.parse(JSON.parse(await readFile(file, 'utf8'))) }
    }
    const data = brand.parse(input)
    const { filePath, canceled } = await dialog.showSaveDialog(win, {
      filters,
      defaultPath: 'BARA-Brand.json'
    })
    if (!filePath || canceled) return 'cancelled'
    if (extname(filePath).toLowerCase() !== '.json') return 'failed'
    await writeFile(filePath, JSON.stringify(data, null, 2), { flag: 'wx' })
    return 'saved'
  } catch {
    return 'failed'
  }
}
