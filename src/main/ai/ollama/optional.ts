import { dialog, nativeImage, type BrowserWindow } from 'electron'
import { z } from 'zod'
import { stat, readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import type { Client } from './client'
import type { Model } from '../../../shared/ai/models'
import { cosine } from '../../../shared/ai/ollama'
import { localPath } from '../../services/files'
import { guard } from '../security'
const vectors = new Map<string, number[][]>()
export async function related(client: Client, signal: AbortSignal, m: Model, input: string[]) {
  if (!m.capabilities.includes('embedding')) throw Error('capability')
  const hash = createHash('sha256')
    .update(guard([m.version, input]))
    .digest('hex')
  let rows = vectors.get(hash)
  if (!rows) {
    const data = await client.json('embed', signal, { model: m.model, input, truncate: false })
    rows = z
      .object({ embeddings: z.array(z.array(z.number()).min(1).max(32768)).length(input.length) })
      .parse(data).embeddings
    if (rows.some((x) => x.length !== rows![0].length)) throw Error('invalid')
    if (vectors.size >= 4) vectors.clear()
    vectors.set(hash, rows)
  }
  const [first, ...rest] = rows
  return rest.map((row) => cosine(first, row))
}
export async function image(win: BrowserWindow, client: Client, signal: AbortSignal, m: Model, ko: boolean) {
  if (!m.capabilities.includes('vision')) throw Error('capability')
  const files = await dialog.showOpenDialog(win, {
    properties: ['openFile'],
    filters: [{ name: 'PNG', extensions: ['png'] }]
  })
  if (files.canceled) throw Error('cancelled')
  const path = files.filePaths[0]
  if (!localPath(path) || !path.toLowerCase().endsWith('.png') || (await stat(path)).size > 8000000)
    throw Error('size')
  const bytes = await readFile(path)
  if (
    bytes.length < 32 ||
    bytes.toString('hex', 0, 8) !== '89504e470d0a1a0a' ||
    bytes.toString('ascii', 12, 16) !== 'IHDR' ||
    Math.max(bytes.readUInt32BE(16), bytes.readUInt32BE(20)) > 4096
  )
    throw Error('invalid')
  const raw = nativeImage.createFromBuffer(bytes)
  if (raw.isEmpty()) throw Error('invalid')
  const { width, height } = raw.getSize()
  const preview =
    Math.max(width, height) <= 1280 ? raw : raw.resize(width > height ? { width: 1280 } : { height: 1280 })
  const prompt = ko
    ? '주요 사물, 보이는 글자, 활용 장면과 영상 검색 키워드를 한국어로 설명하세요.'
    : 'Describe objects, visible text, scene ideas and video search keywords.'
  const data = await client.json('generate', signal, {
    model: m.model,
    prompt,
    images: [preview.toPNG().toString('base64')],
    stream: false,
    options: { num_predict: 512 }
  })
  const description = z
    .object({
      response: z.string().trim().min(1).max(64000),
      done: z.literal(true),
      done_reason: z.literal('stop').optional()
    })
    .parse(data).response
  return { thumbnail: preview.toDataURL(), description }
}
