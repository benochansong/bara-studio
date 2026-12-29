import { nativeImage, dialog, type BrowserWindow } from 'electron'
import { randomUUID } from 'node:crypto'
import { readFile, stat, writeFile } from 'node:fs/promises'
import { extname } from 'node:path'
import type { CloudAction } from '../../../shared/ai/cloud'
import type { Reply } from '../../../shared/ai/ipc'
import type { Settings } from '../../../shared/ai/config'
import { bounded, localPath } from '../../services/files'
import type { Cloud } from './provider'
export async function handleCloud(
  win: BrowserWindow,
  cloud: Cloud,
  q: CloudAction,
  c: Settings
): Promise<Reply> {
  const { action, ko, provider: id } = q
  if (action === 'csv') {
    const file = await dialog.showSaveDialog(win, {
      defaultPath: 'AI-usage.csv',
      filters: [{ name: 'CSV', extensions: ['csv'] }]
    })
    if (file.canceled) return {}
    if (!file.filePath.toLowerCase().endsWith('.csv')) throw Error('invalid')
    const escape = (v: unknown) =>
      '"' +
      String(v ?? '')
        .replace(/^[\s]*[=+\-@]/, "'$&")
        .replaceAll('"', '""') +
      '"'
    const text = cloud.ledger.rows
      .map((x) =>
        [
          new Date(x.at).toISOString(),
          x.model.provider,
          x.model.model,
          x.project,
          x.task,
          x.input,
          x.output,
          x.amount,
          x.state
        ]
          .map(escape)
          .join(',')
      )
      .join('\r\n')
    await writeFile(
      file.filePath,
      '\ufeffUTC,Provider,Model,Project,Task,Input,Output,EstimateUSD,State\r\n' + text
    )
    return { saved: true }
  }
  if (action === 'file') {
    if (!c.uploads || c.privacy === 'localOnly' || c.mode === 'localOnly') throw Error('privacy')
    const x = await dialog.showOpenDialog(win, {
      properties: ['openFile'],
      filters: [{ name: 'PNG / TXT / Markdown', extensions: ['png', 'txt', 'md'] }]
    })
    if (x.canceled) return {}
    const path = x.filePaths[0],
      ext = extname(path).toLowerCase()
    if (!localPath(path)) throw Error('privacy')
    if (['.txt', '.md'].includes(ext)) return { file: { text: await bounded(path, 200000) } }
    if (ext !== '.png' || (await stat(path)).size > 8000000) throw Error('size')
    const b = await readFile(path)
    if (
      b.length < 32 ||
      b.toString('hex', 0, 8) !== '89504e470d0a1a0a' ||
      b.toString('ascii', 12, 16) !== 'IHDR' ||
      Math.max(b.readUInt32BE(16), b.readUInt32BE(20)) > 4096
    )
      throw Error('invalid')
    const raw = nativeImage.createFromBuffer(b)
    if (raw.isEmpty()) throw Error('invalid')
    const { width, height } = raw.getSize()
    const image = (
      Math.max(width, height) <= 1024 ? raw : raw.resize(width > height ? { width: 1024 } : { height: 1024 })
    )
      .toPNG()
      .toString('base64')
    const token = randomUUID()
    cloud.images.clear()
    cloud.images.set(token, image)
    return { file: { id: token, image: 'data:image/png;base64,' + image } }
  }
  if (action === 'connect') {
    await cloud.connect(
      id,
      async (url) =>
        (
          await dialog.showMessageBox(win, {
            message:
              (ko
                ? '모델 목록을 조회할까요? 설정한 인증 정보가 전송될 수 있습니다.'
                : 'Request the model list? This may transmit configured credentials.') +
              '\n' +
              url,
            buttons: ko ? ['취소', '한 번 허용'] : ['Cancel', 'Allow once'],
            defaultId: 0,
            cancelId: 0,
            type: 'warning'
          })
        ).response === 1
    )
    return {}
  }
  if (action === 'clear') {
    await cloud.vault.clear()
    cloud.reset()
    return {}
  }
  if (action === 'save') {
    const e = c.cloud.find((x) => x.id === id)
    if (!e || !q.key) throw Error('config')
    await cloud.vault.save(e, q.key, q.persist)
  }
  if (action === 'remove') await cloud.vault.clear(id)
  cloud.reset(id)
  return {}
}
