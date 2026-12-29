import { createCanvas } from '@napi-rs/canvas'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { defaults, type Status, blank, type Tool } from '../../src/shared/imageGen/model'
import { make } from '../../src/shared/imageGen/plan'
import { newProject } from '../../src/shared/project'
import { generate } from '../../src/shared/storyboard/generate'
import { analyze } from '../../src/shared/storyboard/source'
import { defaults as board } from '../../src/shared/storyboard/model'
import { sources } from '../../src/shared/visualPrompt/direction'
export const status: Status = {
  version: 'test',
  backend: 'fixture',
  device: 'fixture',
  total: 100,
  available: 50,
  ram: 100,
  free: 50,
  running: 0,
  pending: 0,
  samplers: ['euler'],
  schedulers: ['normal'],
  nodes: [
    'LoadImage',
    'SaveImage',
    'KSampler',
    'VAEDecode',
    'VAEEncode',
    'VAEEncodeForInpaint',
    'CheckpointLoaderSimple',
    'CLIPTextEncode',
    'EmptyLatentImage',
    'UpscaleModelLoader',
    'ImageUpscaleWithModel'
  ],
  models: { CheckpointLoaderSimple: ['test.safetensors'], UpscaleModelLoader: ['up.safetensors'] }
}
export function sample(tool: Tool = 'Generate') {
  const p = newProject(),
    k = { ...board('Documentary', 4, 'ko'), input: 'Direct' as const, mode: 'Chapter' as const }
  const b = generate(p, k, analyze(p, k, '창가에 앉아 낡은 책을 펼칩니다.'))
  p.ai = { v: 1, routes: [], versions: [], storyboard: b }
  const params = {
    ...defaults(),
    model: tool === 'Upscale' ? 'up.safetensors' : 'test.safetensors',
    seed: 100,
    tool,
    width: 128,
    height: 128
  }
  const v = sources(b)[0],
    mask = blank(128, 128)
  mask.paths = [
    {
      kind: 'Rectangle',
      radius: 3,
      points: [
        [28, 28],
        [70, 70]
      ]
    }
  ]
  const f = {
    params,
    prompt: 'Book on a table',
    negative: 'text',
    ref: tool === 'Generate' ? '' : 'input',
    parent: '',
    mask: tool === 'Inpaint' || tool === 'Outpaint' ? mask : undefined
  }
  const j = make(p, f, v)
  return { p, v, b, j, params }
}
export function png(i = 0) {
  const c = createCanvas(128, 128),
    x = c.getContext('2d')
  x.fillStyle = 'rgb(' + (i % 255) + ',150,' + Math.floor(i / 255) * 120 + ')'
  x.fillRect(0, 0, 128, 128)
  x.fillStyle = 'white'
  x.fillRect(i % 60, 30, 25, 60)
  return c.toBuffer('image/png')
}
export async function mock() {
  const ids = new Map<string, string>(),
    posts: string[] = [],
    files = new Map<string, Buffer>()
  const app = createServer(async (req, res) => {
    const url = new URL(req.url!, 'http://127.0.0.1'),
      path = url.pathname.replace(/^\/api/, '')
    const data: Buffer[] = []
    for await (const chunk of req) data.push(chunk)
    function reply(obj: unknown) {
      res.setHeader('content-type', 'application/json')
      res.end(JSON.stringify(obj))
    }
    if (req.method === 'POST') posts.push(path)
    if (path === '/system_stats')
      reply({
        system: { comfyui_version: 'fixture', ram_total: 100, ram_free: 50 },
        devices: [{ type: 'fixture', name: 'fixture', vram_total: 100, vram_free: 50 }]
      })
    else if (path === '/object_info')
      reply(
        Object.fromEntries(
          status.nodes.map((k) => [
            k,
            {
              input: {
                required: {
                  ckpt_name: [status.models.CheckpointLoaderSimple],
                  sampler_name: [status.samplers],
                  scheduler: [status.schedulers]
                }
              }
            }
          ])
        )
      )
    else if (path === '/queue') reply({ queue_running: [[0, 'other']], queue_pending: [] })
    else if (path === '/prompt') {
      const body = JSON.parse(Buffer.concat(data).toString()),
        name = body.prompt.out.inputs.filename_prefix + '_00001_.png'
      const id = crypto.randomUUID()
      ids.set(id, name)
      files.set(name, png(files.size))
      reply({ prompt_id: id })
    } else if (path.startsWith('/history/')) {
      const id = path.split('/')[2],
        filename = ids.get(id)
      reply(
        filename
          ? {
              [id]: {
                status: { status_str: 'success', completed: true },
                outputs: { out: { images: [{ filename, type: 'output', subfolder: '' }] } }
              }
            }
          : {}
      )
    } else if (path === '/view') res.end(files.get(url.searchParams.get('filename')!))
    else {
      res.statusCode = 404
      res.end()
    }
  })
  app.on('upgrade', (_req, socket) => socket.destroy())
  await new Promise<void>((r) => app.listen(0, '127.0.0.1', r))
  return {
    address: { host: '127.0.0.1' as const, port: (app.address() as AddressInfo).port },
    ids,
    posts,
    close: () => {
      app.closeAllConnections()
      app.close()
    }
  }
}
