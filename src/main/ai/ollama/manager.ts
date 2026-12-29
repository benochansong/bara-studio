import { dialog, type BrowserWindow } from 'electron'
import { z } from 'zod'
import { setTimeout as delay } from 'node:timers/promises'
import { heavy } from '../../engine/workload'
import { type LocalQuery, type LocalStatus } from '../../../shared/ai/ollama'
import type { Settings } from '../../../shared/ai/config'
import type { Ollama } from './provider'
import { ps, discover, remoteTag } from './discovery'
import { locate, start } from './runtime'
import { lines, parse } from './client'
import { related, image } from './optional'
export class Manager {
  private file?: string
  private pending?: AbortController
  private state: LocalStatus = { installed: false }
  constructor(
    private win: BrowserWindow,
    private ollama: Ollama
  ) {}
  get busy() {
    return !!this.pending
  }
  close() {
    this.pending?.abort()
  }
  private async approve(ko: boolean, message: string) {
    const r = await dialog.showMessageBox(this.win, {
      type: 'warning',
      message,
      buttons: ko ? ['취소', '승인'] : ['Cancel', 'Approve'],
      cancelId: 0,
      defaultId: 0
    })
    if (r.response !== 1) throw Error('cancelled')
  }
  async handle(q: LocalQuery, c: Settings, busy: boolean): Promise<LocalStatus> {
    const { action, model, ko } = q,
      client = this.ollama.client
    if (action === 'stop') {
      this.close()
      return this.state
    }
    if (action === 'check') {
      this.file ??= await locate()
      return { ...this.state, installed: !!this.file, busy: !!this.pending }
    }
    if (this.pending || busy) throw Error('busy')
    if (c.off.includes('ollama')) throw Error('offline')
    this.pending = new AbortController()
    const signal = AbortSignal.any([
      this.pending.signal,
      AbortSignal.timeout(action === 'pull' ? 14400000 : 600000)
    ])
    try {
      if (action === 'browse') {
        const d = await dialog.showOpenDialog(this.win, {
          properties: ['openFile'],
          filters: [{ name: 'Ollama', extensions: ['exe'] }]
        })
        if (d.canceled) throw Error('cancelled')
        this.file = await locate(d.filePaths[0])
        if (!this.file) throw Error('missing')
        return { installed: true }
      }
      this.file ??= await locate()
      if (action === 'start') {
        if (!this.file) throw Error('missing')
        await start(client, this.file)
        return { installed: true }
      }
      if (!model || remoteTag(model)) throw Error('model')
      this.state = { model, installed: !!this.file }
      const label = 'Ollama · ' + model + '\n'
      if (action === 'pull') {
        if (c.privacy === 'localOnly' || c.mode === 'localOnly') throw Error('privacy')
        if (!/^(?:[a-z0-9_-]+\/)?[a-z0-9_-]+(?:\.[a-z0-9_-]+)*(?::[a-z0-9_.-]+)?$/i.test(model))
          throw Error('model')
        await this.approve(
          ko,
          label +
            'registry.ollama.ai\n' +
            (ko
              ? '인터넷에서 다운로드합니다. 용량, 디스크, 라이선스 및 시스템 요구사항 미확인. 같은 태그가 갱신될 수 있습니다.'
              : 'Download over the Internet? Size, disk space, license and system requirements unknown. May update the existing tag.')
        )
        const res = await client.open('pull', signal, { model, stream: true })
        for await (const line of lines(res, signal)) {
          const v = z
            .object({ status: z.string().max(512), completed: z.int().optional(), total: z.int().optional() })
            .parse(parse(line))
          this.state = { ...this.state, ...v, completed: v.completed, total: v.total }
        }
        if (this.state.status !== 'success') throw Error('truncated')
        return this.state
      }
      const [m] = await discover(client, signal, model)
      if (!m?.local || !m.installed) throw Error('model')
      if (action === 'delete' || action === 'unload') {
        const refs = (q.references ?? []).join(', ') || '—'
        await this.approve(
          ko,
          label +
            (ko
              ? 'BARA 실행 작업 없음. 다른 프로그램과 닫힌 프로젝트의 사용 여부는 알 수 없습니다. 현재 프로젝트 참조 · '
              : 'No active BARA job. Other apps and closed projects unknown. Current references · ') +
            refs +
            '\n' +
            (action === 'delete'
              ? ko
                ? '삭제 후 다시 다운로드해야 합니다. 삭제할까요?'
                : 'Delete? Recovery requires a new download.'
              : ko
                ? '공유 모델을 메모리에서 해제할까요?'
                : 'Unload shared model?')
        )
      }
      return await heavy.run(signal, async () => {
        if (action === 'image') return { ...this.state, ...(await image(this.win, client, signal, m, ko)) }
        if (action === 'related' && q.inputs)
          return { ...this.state, related: await related(client, signal, m, q.inputs) }
        if (action === 'delete') {
          await client.json('delete', signal, { model })
          if ((await discover(client, signal, model)).length) throw Error('failed')
          return this.state
        }
        if (!['load', 'unload'].includes(action)) throw Error('invalid')
        await client.json('generate', signal, {
          model,
          stream: false,
          keep_alive: action === 'unload' ? 0 : 300
        })
        for (let i = 0; i < 15; i++) {
          if ((await ps(client, signal)).some((x) => x.name === model) === (action === 'load'))
            return this.state
          await delay(300)
        }
        throw Error('timeout')
      })
    } finally {
      this.pending = undefined
      this.state = { installed: !!this.file }
    }
  }
}
