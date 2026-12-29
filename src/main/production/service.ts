import { dialog, type BrowserWindow } from 'electron'
import { cpus, freemem } from 'node:os'
import { statfs, lstat } from 'node:fs/promises'
import { basename, dirname } from 'node:path'
import type { MediaSession } from '../media/session'
import type { Job } from '../../shared/engine'
import type { Charge } from '../../shared/ai/cloud'
import type { Request, Response } from '../../shared/production/ipc'
import { outputKey } from '../../shared/production/pipeline'
import { active, contentLength } from '../../shared/project'
import { bundle } from './bundle'
import { encode } from '../services/files'

export async function deliver(
  win: BrowserWindow,
  q: Request,
  media: MediaSession,
  path: string,
  jobs: Job[],
  costs: Charge[]
): Promise<Response> {
  if (!q.project.ai?.production) throw Error('invalid')
  encode(q.project)
  const disk = await statfs(path ? dirname(path) : process.cwd()).catch(() => undefined)
  const status: Response = {
    ram: freemem(),
    free: disk ? disk.bavail * disk.bsize : undefined,
    cores: cpus().length
  }
  const revision = outputKey(q.project),
    frames = contentLength(active(q.project))
  const job = jobs.find(
    (j) =>
      j.project === q.project.id &&
      j.kind === 'render' &&
      j.status === 'completed' &&
      j.report?.productionRevision === revision &&
      j.report.frames === frames &&
      j.output &&
      j.result?.streams.some((x) => x.type === 'video')
  )
  const file = job?.output
  if (job && file) {
    const data = await lstat(file).catch(() => undefined)
    if (data?.isFile() && data.size === job.result?.bytes)
      status.output = { file: basename(file), revision, frames, at: job.finished ?? job.created }
  }
  if (q.action === 'inspect') return status
  if (!q.include.length) throw Error('empty')
  if (q.include.includes('Media')) {
    const { response } = await dialog.showMessageBox(win, {
      type: 'question',
      message: q.ko
        ? '복사할 로컬 원본 전체에 보관 권한이 있습니까? 스톡·AI 원본은 제외합니다.'
        : 'Do you have permission to store copies of all local originals? Stock and AI originals are excluded.',
      buttons: q.ko ? ['취소', '복사 허용'] : ['Cancel', 'Allow copy'],
      defaultId: 0,
      cancelId: 0
    })
    if (response !== 1) throw Error('cancelled')
  }
  const selected = await dialog.showOpenDialog(win, {
    title: q.ko ? '제작 결과 저장 위치' : 'Production package location',
    properties: ['openDirectory', 'createDirectory']
  })
  if (!selected.filePaths.length || selected.canceled) throw Error('cancelled')
  return {
    ...status,
    ...(await bundle(selected.filePaths[0], q, media, costs, status.output ? file : undefined))
  }
}
