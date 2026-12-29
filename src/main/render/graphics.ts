import { createCanvas, SvgExportFlag } from '@napi-rs/canvas'
import { writeFile, mkdir, copyFile, constants, unlink } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { drawGraphic } from '../../shared/graphics/render'
import { documentSchema, type GraphicDocument } from '../../shared/graphics/model'
import { run } from '../engine/runner'
export async function alphaSupport(ff: string) {
  try {
    return /\byuva444p10le\b/.test(
      (await run(ff, ['-hide_banner', '-h', 'encoder=prores_ks'], { timeout: 10000 })).out
    )
  } catch {
    return false
  }
}
export async function exportGraphic(
  input: GraphicDocument,
  file: string,
  format: 'png' | 'svg' | 'sequence' | 'mov',
  n: number,
  assets = new Map<string, CanvasImageSource>(),
  ff?: string
) {
  const d = documentSchema.parse(input),
    w = d.width,
    h = d.height,
    total = d.endFrame - d.startFrame
  if (
    w * h > 16777216 ||
    d.layers.some(
      (l) =>
        l.visible &&
        (l.space !== 'screen' || l.type === 'lens' || (l.type === 'image' && !assets.has(l.asset ?? '')))
    ) ||
    n >= total
  )
    throw Error('unsupported')
  if (format === 'svg') {
    if (
      d.layers.some(
        (l) => l.blur || l.effect === 'Blur Reveal' || l.effect === 'Focus Text' || l.blend !== 'source-over'
      )
    )
      throw Error('unsupported')
    const surface = createCanvas(w, h, SvgExportFlag.ConvertTextToPaths)
    drawGraphic(
      surface.getContext('2d') as unknown as CanvasRenderingContext2D,
      d,
      n + d.offset,
      d,
      d.startFrame + n,
      assets
    )
    await writeFile(file, surface.getContent(), { flag: 'wx' })
    return
  }
  const surface = createCanvas(w, h),
    ctx = surface.getContext('2d')
  function paint(i: number) {
    ctx.clearRect(0, 0, w, h)
    drawGraphic(ctx as unknown as CanvasRenderingContext2D, d, i + d.offset, d, d.startFrame + i, assets)
    return surface
  }
  if (format === 'png') {
    await writeFile(file, await paint(n).encode('png'), { flag: 'wx' })
    return
  }
  if (total > 3600 || w * h * total > 4e9) throw Error('unsupported')
  if (format === 'mov') {
    if (!ff || !(await alphaSupport(ff))) throw Error('unsupported')
    const tmp = join(dirname(file), crypto.randomUUID() + '.mov')
    try {
      await run(
        ff,
        [
          '-hide_banner',
          '-loglevel',
          'error',
          '-n',
          '-f',
          'rawvideo',
          '-pix_fmt',
          'rgba',
          '-s',
          w + 'x' + h,
          '-r',
          String(d.fps),
          '-i',
          'pipe:0',
          '-an',
          '-c:v',
          'prores_ks',
          '-profile:v',
          '4',
          '-pix_fmt',
          'yuva444p10le',
          '-alpha_bits',
          '16',
          tmp
        ],
        {
          input: async (pipe, signal) => {
            for (let i = 0; i < total; i++) {
              signal.throwIfAborted()
              const pixels = paint(i).getContext('2d').getImageData(0, 0, w, h).data
              await new Promise<void>((ok, no) =>
                pipe.write(Buffer.from(pixels.buffer, pixels.byteOffset, pixels.length), (e) =>
                  e ? no(e) : ok()
                )
              )
            }
            pipe.end()
          }
        }
      )
      await copyFile(tmp, file, constants.COPYFILE_EXCL)
    } finally {
      await unlink(tmp).catch(() => {})
    }
    return
  }
  await mkdir(file)
  for (let i = 0; i < total; i++)
    await writeFile(
      join(file, 'Frame_' + String(i).padStart(5, '0') + '.png'),
      await paint(i).encode('png'),
      { flag: 'wx' }
    )
}
