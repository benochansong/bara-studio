import { z } from 'zod'
import { setTimeout as sleep } from 'node:timers/promises'
import type { Job, Server, Status, Progress } from '../../shared/imageGen/model'
import { build } from '../../shared/imageGen/workflow'
export const base = (s: Server) => 'http://' + s.host + ':' + s.port
export async function bytes(r: Response, cap = 32 * 1024 * 1024) {
  if (!r.ok || !r.body || Number(r.headers.get('content-length')) > cap) {
    await r.body?.cancel()
    throw Error(
      r.status === 401 || r.status === 403 ? 'auth' : r.status === 429 ? 'rate' : r.ok ? 'size' : 'response'
    )
  }
  const reader = r.body.getReader(),
    list: Buffer[] = []
  let n = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    n += value.byteLength
    if (n > cap) {
      await reader.cancel()
      throw Error('size')
    }
    list.push(Buffer.from(value))
  }
  return Buffer.concat(list)
}
const json = (value: unknown) => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(value)
})
const token = z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/)
const stats = z.object({
  system: z.object({ comfyui_version: z.string().default(''), ram_total: z.number(), ram_free: z.number() }),
  devices: z.array(
    z.object({ name: z.string(), type: z.string(), vram_total: z.number(), vram_free: z.number() })
  )
})
const nodes = z.record(
  z.string(),
  z.object({ input: z.object({ required: z.record(z.string(), z.unknown()).optional() }).optional() })
)
const queue = z.object({
  queue_running: z.array(z.array(z.unknown())),
  queue_pending: z.array(z.array(z.unknown()))
})
const file = z.object({
  filename: z.string().regex(/^[^\\/:]{1,200}\.(png|jpe?g|webp)$/i),
  subfolder: z
    .string()
    .max(255)
    .refine((t) => !/(\\|\.\.|^\/|:)/.test(t)),
  type: z.literal('output')
})
const record = z.object({
  outputs: z.record(z.string(), z.object({ images: z.array(file).optional() })),
  status: z.object({
    status_str: z.string(),
    completed: z.boolean(),
    messages: z.array(z.unknown()).optional()
  })
})
const loaders: Record<string, string> = {
  CheckpointLoaderSimple: 'ckpt_name',
  LoraLoader: 'lora_name',
  ControlNetLoader: 'control_net_name',
  UpscaleModelLoader: 'model_name',
  VAELoader: 'vae_name',
  CLIPLoader: 'clip_name',
  DualCLIPLoader: 'clip_name1',
  UNETLoader: 'unet_name',
  IPAdapterModelLoader: 'ipadapter_file'
}
const list = (x: unknown) => {
  const v = z.array(z.unknown()).safeParse(x).data ?? []
  return (
    z
      .array(z.string().max(255))
      .max(5000)
      .safeParse(v[0] === 'COMBO' ? (v[1] as { options?: unknown })?.options : v[0]).data ?? []
  )
}
export type Notify = (p: Progress) => void
export class Comfy {
  constructor(readonly server: Server) {}
  private async req(path: string, signal: AbortSignal, opt: RequestInit = {}, timeout = 15000) {
    const r = await fetch(base(this.server) + '/api' + path, {
      ...opt,
      redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(timeout)])
    }).catch(() => {
      throw Error(signal.aborted ? 'cancelled' : 'offline')
    })
    return r
  }
  async data(path: string, signal: AbortSignal, opt?: RequestInit): Promise<unknown> {
    const r = await this.req(path, signal, opt)
    if (path === '/prompt' && r.status === 400) {
      await r.body?.cancel()
      throw Error('workflow')
    }
    return JSON.parse((await bytes(r)).toString())
  }
  async info(signal: AbortSignal) {
    const a = stats.parse(await this.data('/system_stats', signal)),
      d = a.devices[0]
    return {
      version: a.system.comfyui_version,
      ram: a.system.ram_total,
      free: a.system.ram_free,
      device: d?.name ?? '',
      backend: d?.type ?? '',
      total: d?.vram_total ?? 0,
      available: d?.vram_free ?? 0
    }
  }
  async inspect(signal: AbortSignal): Promise<Status> {
    const info = await this.info(signal),
      data = nodes.parse(await this.data('/object_info', signal)),
      q = queue.parse(await this.data('/queue', signal))
    return {
      ...info,
      nodes: Object.keys(data),
      models: Object.fromEntries(
        Object.entries(loaders).map(([k, n]) => [k, list(data[k]?.input?.required?.[n])])
      ),
      samplers: list(data.KSampler?.input?.required?.sampler_name),
      schedulers: list(data.KSampler?.input?.required?.scheduler),
      running: q.queue_running.length,
      pending: q.queue_pending.length
    }
  }
  private async upload(j: Job, source: Buffer, signal: AbortSignal) {
    const name = 'BARA_' + j.id + '.png',
      form = new FormData()
    form.append('image', new Blob([new Uint8Array(source)], { type: 'image/png' }), name)
    form.append('type', 'input')
    const out = z
      .object({
        name: z.string().regex(/^BARA_[0-9a-f-]+( \(\d+\))?\.png$/),
        subfolder: z.literal(''),
        type: z.literal('input')
      })
      .parse(await this.data('/upload/image', signal, { method: 'POST', body: form }))
    if (!out.name.startsWith('BARA_' + j.id)) throw Error('reference')
    return out.name
  }
  async cancel(remote: string) {
    const signal = AbortSignal.timeout(5000)
    const q = queue.parse(await this.data('/queue', signal))
    if (q.queue_pending.some((x) => x[1] === remote))
      await this.data('/queue', signal, json({ delete: [remote] })).catch(() => {})
    if (q.queue_running.some((x) => x[1] === remote) && (await this.info(signal)).version === '0.50.0') {
      const response = await this.req('/interrupt', signal, json({ prompt_id: remote }))
      await response.body?.cancel()
    }
  }
  async generate(
    j: Job,
    source: Buffer | undefined,
    status: Status,
    signal: AbortSignal,
    notify: Notify,
    track: (id: string) => Promise<void>
  ) {
    let remote = j.remote,
      filename = 'input.png',
      ws: WebSocket | undefined,
      active = false,
      finished = false
    const send = (p: Omit<Progress, 'id'>) => notify({ id: j.id, ...p })
    const client = crypto.randomUUID()
    function connect(server: Server) {
      try {
        const w = new WebSocket(base(server).replace('http:', 'ws:') + '/api/ws?clientId=' + client)
        ws = w
        w.binaryType = 'arraybuffer'
        w.onmessage = (e) => {
          if (finished || !remote) return
          try {
            if (typeof e.data === 'string') {
              const v = JSON.parse(e.data)
              if (v.data?.prompt_id !== remote) return
              active = (v.type === 'executing' && !!v.data.node) || v.type === 'progress'
              if (v.type === 'progress' && Number.isFinite(v.data.value) && Number.isFinite(v.data.max))
                send({ phase: 'Generating', remote, step: v.data.value, total: v.data.max })
            } else if (
              active &&
              e.data instanceof ArrayBuffer &&
              e.data.byteLength > 12 &&
              e.data.byteLength < 1500000
            ) {
              const buf = Buffer.from(e.data)
              if (buf.readUInt32BE(0) === 1 && buf.readUInt16BE(8) === 0xffd8)
                send({
                  phase: 'Generating',
                  remote,
                  preview: 'data:image/jpeg;base64,' + buf.subarray(8).toString('base64')
                })
            }
          } catch {
            /* Polling remains authoritative. */
          }
        }
        w.onerror = () => {}
        w.onclose = () => {
          active = false
          if (!finished)
            setTimeout(() => {
              if (!finished && !signal.aborted) connect(server)
            }, 2500)
        }
      } catch {
        /* Status polling also works without WebSocket support. */
      }
    }
    try {
      if (!remote) {
        build(j, status)
        if (source) {
          send({ phase: 'Uploading' })
          filename = await this.upload(j, source, signal)
        }
      }
      const { graph, output } = build(j, status, filename)
      connect(this.server)
      if (!remote) {
        try {
          remote = z
            .object({ prompt_id: token })
            .parse(await this.data('/prompt', signal, json({ prompt: graph, client_id: client }))).prompt_id
        } catch (e) {
          if (e instanceof Error && e.message === 'workflow') throw e
          throw Error('unknown')
        }
        await track(remote)
      }
      send({ phase: 'Generating', remote })
      let errors = 0
      for (let i = 0; i < 3600; i++) {
        signal.throwIfAborted()
        let raw: unknown
        try {
          raw = await this.data('/history/' + token.parse(remote), signal)
          errors = 0
        } catch {
          if (++errors >= 4) throw Error('unknown')
          await sleep(1100, undefined, { signal })
          continue
        }
        const x = z.record(z.string(), z.unknown()).parse(raw)[remote]
        if (x) {
          const h = record.parse(x)
          if (h.status.status_str === 'error')
            throw Error(
              /out of memory|OutOfMemory/i.test(JSON.stringify(h.status.messages)) ? 'oom' : 'execution'
            )
          if (h.status.completed) {
            const asset = h.outputs[output]?.images?.[0]
            if (!asset || !asset.filename.startsWith('BARA_' + j.id)) throw Error('output')
            send({ phase: 'Downloading', remote })
            return await bytes(await this.req('/view?' + new URLSearchParams(asset), signal, {}, 60000))
          }
        }
        if (i % 4 === 1) {
          const info = await this.info(signal).catch(() => undefined)
          if (info) send({ phase: 'Generating', remote, available: info.available })
          const q = await this.data('/queue', signal)
            .then((x) => queue.parse(x))
            .catch(() => undefined)
          if (q && i >= 9 && ![...q.queue_running, ...q.queue_pending].some((r) => r[1] === remote))
            throw Error('unknown')
        }
        await sleep(800, undefined, { signal })
      }
      throw Error('unknown')
    } finally {
      finished = true
      ws?.close()
      if (signal.aborted && remote) await this.cancel(remote).catch(() => {})
    }
  }
}
