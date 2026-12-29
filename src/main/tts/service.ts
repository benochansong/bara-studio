import { dictionaryFile } from '../korean/files'
import { dialog, shell, type BrowserWindow } from 'electron'
import { mkdir, copyFile, constants, unlink } from 'node:fs/promises'
import { extname, join, dirname } from 'node:path'
import { z } from 'zod'
import { query, formats, type Reply } from '../../shared/tts/ipc'
import { bounded, localPath } from '../services/files'
import type { MediaSession } from '../media/session'
import { Azure, Piper } from './providers'
import { TTSEngine } from './engine'
import { concatenate } from './audio'
export function parseScript(text: string, ext: string) {
  if (ext === '.json')
    return z
      .array(z.union([z.string(), z.object({ text: z.string() })]))
      .parse(JSON.parse(text))
      .map((x) => (typeof x === 'string' ? x : x.text))
      .join('\n')
  if (ext === '.csv')
    return text
      .split(/\r?\n/)
      .map(
        (row) =>
          row
            .match(/(?:^|,)("(?:[^"]|"")*"|[^,]*)$/)?.[1]
            ?.replace(/^"|"$/g, '')
            .replaceAll('""', '"') ?? ''
      )
      .join('\n')
  if (['.vtt', '.srt'].includes(ext))
    return text
      .split(/\r?\n\s*\n/)
      .map((b) => b.split(/-->[^\n]*\n/)[1]?.replace(/<[^>]+>/g, ''))
      .filter(Boolean)
      .join('\n')
  return text
}
export class SpeechService {
  private e?: TTSEngine
  private azure?: Azure
  private piper?: Piper
  private export?: AbortController
  private generating?: AbortController
  constructor(
    private win: BrowserWindow,
    private root: string,
    private media: MediaSession
  ) {}
  close() {
    this.generating?.abort()
    this.e?.close()
    this.export?.abort()
  }
  async localVoices(ff?: string) {
    if (!ff) throw Error('ffmpeg')
    return (this.e ??= new TTSEngine(this.root, ff)).voices(true)
  }
  private async approve(message: string, ko = false) {
    return (
      (
        await dialog.showMessageBox(this.win, {
          type: 'warning',
          message,
          buttons: ko ? ['취소', '승인'] : ['Cancel', 'Approve'],
          cancelId: 0,
          defaultId: 0
        })
      ).response === 1
    )
  }
  async handle(value: unknown, ff: string | undefined, encoders: string[]): Promise<Reply> {
    const parsed = query.safeParse(value)
    if (!parsed.success) return { error: 'invalid' }
    const q = parsed.data
    try {
      if (
        q.op === 'getDictionary' ||
        q.op === 'saveDictionary' ||
        q.op === 'importDictionary' ||
        q.op === 'exportDictionary'
      )
        return await dictionaryFile(this.win, this.root, q)
      if (!ff) return { error: 'ffmpeg' }
      const e = (this.e ??= new TTSEngine(this.root, ff))
      if (q.op === 'cancel') {
        this.generating?.abort()
        e.cancel()
        this.export?.abort()
        return {}
      }
      if (q.op === 'localVoices') return { voices: await e.voices(true) }
      if (q.op === 'clear') return { bytes: await e.usage(true) }
      if (q.op === 'open' || q.op === 'folder') {
        const path = q.op === 'folder' && this.piper ? dirname(this.piper.model) : e.cache
        await mkdir(path, { recursive: true })
        if (await shell.openPath(path)) throw Error('path')
        return {}
      }
      if (q.op === 'import') {
        const r = await dialog.showOpenDialog(this.win, {
          properties: ['openFile'],
          filters: [{ name: 'Script', extensions: ['txt', 'srt', 'vtt', 'json', 'csv'] }]
        })
        if (r.canceled) return {}
        const path = r.filePaths[0]
        if (!localPath(path)) throw Error('path')
        return { text: parseScript(await bounded(path, 500000), extname(path).toLowerCase()) }
      }
      if (q.op === 'azure') {
        const ko = q.ko
        if (
          !(await this.approve(
            ko
              ? 'Azure에 인증 정보를 보내 음성 목록을 요청할까요?'
              : 'Send credentials to Azure for the voice list?',
            ko
          ))
        )
          return {}
        const p = new Azure(q.region, q.key, q.price, q.budget, (i, c) =>
          this.approve(
            (ko
              ? 'Azure에 다음 대본을 보내 합성합니다. 요금이 부과될 수 있습니다. 예상 비용 '
              : 'Send script to Azure. Charges may apply. Estimate ') +
              c.toFixed(6) +
              ' USD\n' +
              i.spoken,
            ko
          )
        )
        await p.initialize()
        e.register(p)
        this.azure = p
      }
      if (q.op === 'piper') {
        const pick = async (name: string, extensions: string[]) => {
          const r = await dialog.showOpenDialog(this.win, {
            title: name,
            filters: [{ name, extensions }],
            properties: ['openFile']
          })
          if (r.canceled || !localPath(r.filePaths[0])) throw Error('model')
          return r.filePaths[0]
        }
        const model = await pick('Piper ONNX', ['onnx']),
          exe = await pick('Piper · python.exe', ['exe'])
        if (
          !(await this.approve(
            (q.ko ? '신뢰하는 가상환경과 모델만 실행하세요.' : 'Only run trusted environments and models.') +
              '\n' +
              exe +
              '\n' +
              model,
            q.ko
          ))
        )
          return {}
        const p = new Piper(model, exe)
        await p.initialize()
        e.register(p)
        this.piper = p
      }
      if (q.op === 'disconnect') {
        this.azure?.dispose()
        this.azure = undefined
        e.providers.delete('azure')
      }
      if (q.op === 'unload') {
        this.piper?.dispose()
        this.piper = undefined
        e.providers.delete('piper')
      }
      if (q.op === 'generate') {
        const generation = this.media.generation
        if (this.generating) throw Error('busy')
        const controller = (this.generating = new AbortController())
        const r = await heavy
          .run(controller.signal, () => {
            if (generation !== this.media.generation) throw Error('stale')
            return e.generate(q.input, q.force, q.preview)
          })
          .finally(() => {
            this.generating = undefined
          })
        controller.signal.throwIfAborted()
        if (generation !== this.media.generation) throw Error('stale')
        const audio = await this.media.grantAudio(r.audio, false)
        const raw = q.preview ? audio : await this.media.grantAudio(r.raw, false)
        if (!q.preview) await this.media.saveAudioGrants()
        return {
          take: { ...r.take, asset: audio.id, raw: raw.id },
          assets: q.preview ? [] : [audio, raw],
          remaining: this.azure?.remaining
        }
      }
      if (q.op === 'export') {
        const codec = formats[q.format],
          ext = q.format.startsWith('wav') ? 'wav' : q.format
        if (this.export || !encoders.includes(codec)) throw Error('format')
        const r = await dialog.showSaveDialog(this.win, {
          defaultPath: 'Narration.' + ext,
          filters: [{ name: ext, extensions: [ext] }]
        })
        if (r.canceled || !r.filePath) return {}
        const path = r.filePath
        if (!localPath(path) || extname(path).toLowerCase() !== '.' + ext) throw Error('path')
        const controller = (this.export = new AbortController()),
          tmp = join(this.root, crypto.randomUUID() + '.' + ext)
        try {
          await mkdir(this.root, { recursive: true })
          const items = []
          for (const row of q.items) {
            const src = await this.media.source(row.id)
            if (src.asset.type !== 'audio' || src.asset.extension !== '.wav') throw Error('wav')
            items.push({ before: row.before, after: 0, path: src.path })
          }
          await concatenate(ff, items, tmp, controller.signal, codec, q.rate)
          await copyFile(tmp, path, constants.COPYFILE_EXCL)
          return { path }
        } finally {
          this.export = undefined
          await unlink(tmp).catch(() => {})
        }
      }
      return {
        voices: await e.voices(),
        bytes: await e.usage(),
        formats: (Object.keys(formats) as (keyof typeof formats)[]).filter((f) =>
          encoders.includes(formats[f])
        ),
        price: this.azure?.price,
        remaining: this.azure?.remaining,
        modelBytes: this.piper?.bytes
      }
    } catch (error) {
      return {
        error:
          error instanceof Error &&
          ['voice', 'consent', 'silent', 'model', 'stale', 'sapi', 'busy'].includes(error.message)
            ? error.message
            : q.op
      }
    }
  }
}

import { heavy } from '../engine/workload'
