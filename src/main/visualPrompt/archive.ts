import { readFile, stat } from 'node:fs/promises'
import { z } from 'zod'
import { zipSync, strToU8 } from 'fflate'
import type { MediaSession } from '../media/session'
export async function archive(text: string, media?: MediaSession, images: string[] = []) {
  const data = z
    .array(
      z.tuple([
        z.string().regex(/^Chapter_\d{1,5}\/Scene_\d{1,5}_Shot_\d{1,4}_(?:EN|KO|Negative|Info)\.txt$/),
        z.string().max(100000)
      ])
    )
    .max(24000)
    .parse(JSON.parse(text))
  const files: Record<string, Uint8Array> = {}
  for (const [path, body] of data) files[path] = strToU8(body)
  let size = 0
  for (const [i, id] of images.entries()) {
    const file = await media?.source(id)
    if (!file || file.asset.type !== 'image' || !/^\.(png|jpe?g|webp)$/i.test(file.asset.extension))
      throw Error('invalid')
    size += (await stat(file.path)).size
    if (size > 64000000) throw Error('size')
    files['References/' + (i + 1) + file.asset.extension] = await readFile(file.path)
  }
  if (!data.length) throw Error('empty')
  return Buffer.from(zipSync(files, { level: 1 }))
}
