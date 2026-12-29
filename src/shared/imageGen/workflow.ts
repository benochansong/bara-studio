import { z } from 'zod'
import type { Job, Status, Params } from './model'
const permitted = [
  'CheckpointLoaderSimple',
  'CLIPTextEncode',
  'EmptyLatentImage',
  'EmptySD3LatentImage',
  'VAEDecode',
  'VAEEncode',
  'VAEEncodeForInpaint',
  'SetLatentNoiseMask',
  'KSampler',
  'FluxGuidance',
  'CLIPSetLastLayer',
  'LoraLoader',
  'ControlNetLoader',
  'ControlNetApplyAdvanced',
  'SaveImage',
  'LoadImage',
  'UpscaleModelLoader',
  'ImageUpscaleWithModel',
  'ImageScale',
  'VAELoader',
  'DualCLIPLoader',
  'UNETLoader',
  'CLIPLoader',
  'ConditioningZeroOut'
]
const key = z
  .string()
  .regex(/^[a-zA-Z0-9_-]{1,80}$/)
  .refine((x) => !['__proto__', 'prototype', 'constructor'].includes(x))
const edge = z.tuple([key, z.int().min(0).max(16)])
const node = z.object({
  class_type: z.enum(permitted),
  inputs: z.record(key, z.union([edge, z.string().max(16000), z.number(), z.boolean()]))
})
const graph = z.record(key, node).refine((g) => Object.keys(g).length <= 80)
const wrapped = z.strictObject({ nodes: graph, bind: z.record(key, z.tuple([key, key])) })
type Graph = z.infer<typeof graph>
type Link = z.infer<typeof edge>
export const cloud = (p: Params) => p.provider === 'OpenAI' || p.provider === 'Gemini'
export function validate(j: Job, local = false) {
  const p = j.settings
  if (!p.model.trim() && p.provider !== 'Resize') throw Error('model')
  if (p.width * p.height > 16777216 || p.width % 2 || p.height % 2) throw Error('resolution')
  if (!j.prompt.trim() && !['Resize', 'Upscale'].includes(p.tool)) throw Error('prompt')
  if (['Variation', 'Inpaint', 'Outpaint', 'Upscale', 'Resize'].includes(p.tool) && !j.ref)
    throw Error('reference')
  if (p.tool === 'Inpaint' && (!j.mask || !j.mask.paths.length)) throw Error('mask')
  if (p.tool === 'Outpaint' && !j.mask) throw Error('mask')
  if (p.control && (!j.ref || p.from >= p.to)) throw Error('control')
  if (p.loras.some((x) => x.family !== p.family)) throw Error('lora')
  if ((p.provider === 'Resize' && p.tool !== 'Resize') || (p.tool === 'Resize' && p.provider !== 'Resize'))
    throw Error('provider')
  if (cloud(p)) {
    if (
      local ||
      !['Cloud Allowed', 'Manual'].includes(p.mode) ||
      j.ref ||
      p.workflow ||
      p.control ||
      p.loras.length
    )
      throw Error('privacy')
    if (
      !['Generate', 'Character'].includes(p.tool) ||
      (p.provider === 'OpenAI' && p.model !== 'gpt-image-2.6-flare') ||
      (p.provider === 'Gemini' && p.model !== 'gemini-3.1-flash-image')
    )
      throw Error('model')
    if (!p.unit || !p.ceiling || p.unit > p.ceiling || !p.budget) throw Error('budget')
    if (!['1536x864', '864x1536', '1024x1024'].includes(p.width + 'x' + p.height)) throw Error('resolution')
  } else if (p.provider === 'ComfyUI') {
    if (p.width % 8 || p.height % 8 || p.width * p.height > 4194304) throw Error('resolution')
    if (p.workflow && p.mode !== 'Custom Workflow') throw Error('workflow')
    if (p.family === 'FLUX' && !p.workflow) throw Error('workflow')
    if (p.tool !== 'Upscale' && p.seed < 0) throw Error('seed')
  }
}
export function readGraph(raw: string) {
  const obj = JSON.parse(raw)
  if (Array.isArray(obj?.nodes) || obj?.links) throw Error('uiWorkflow')
  const parsed = wrapped.safeParse(obj?.nodes ? obj : { nodes: obj, bind: {} })
  if (!parsed.success) throw Error('untrusted')
  return parsed.data
}
const sources: Record<string, string> = {
  ckpt_name: 'CheckpointLoaderSimple',
  lora_name: 'LoraLoader',
  control_net_name: 'ControlNetLoader',
  vae_name: 'VAELoader',
  unet_name: 'UNETLoader',
  clip_name: 'CLIPLoader',
  clip_name1: 'DualCLIPLoader',
  clip_name2: 'DualCLIPLoader',
  model_name: 'UpscaleModelLoader'
}
export function build(j: Job, s: Status, filename = 'input.png') {
  validate(j)
  const p = j.settings,
    g: Graph = {},
    link = (id: string, i = 0): Link => [id, i]
  const add = (id: string, class_type: string, inputs: Graph[string]['inputs']) => {
    g[id] = { class_type, inputs }
    return link(id)
  }
  const image = !!j.ref,
    masked = ['Inpaint', 'Outpaint'].includes(p.tool)
  const positive = [j.prompt, ...p.loras.map((l) => l.trigger)].filter(Boolean).join(', ')
  if (p.workflow) {
    const { nodes, bind } = readGraph(p.workflow)
    Object.assign(g, nodes)
    const values: Record<string, string | number> = {
      prompt: positive,
      negative: j.negative,
      seed: p.seed,
      steps: p.steps,
      cfg: p.cfg,
      sampler_name: p.sampler,
      scheduler: p.scheduler,
      width: p.width,
      height: p.height,
      denoise: p.denoise,
      checkpoint: p.model,
      image: filename
    }
    for (const [name, [id, k]] of Object.entries(bind)) {
      const node = g[id]
      if (!Object.hasOwn(values, name) || !node || !Object.hasOwn(node.inputs, k)) throw Error('mapping')
      node.inputs[k] = values[name]
    }
    const enc = Object.values(g).filter((v) => v.class_type === 'CLIPTextEncode')
    if (!bind.prompt && enc.length !== 1) throw Error('mapping')
    if (!bind.prompt) enc[0].inputs.text = positive
    for (const n of Object.values(g)) {
      const a = n.inputs
      if (n.class_type === 'KSampler')
        Object.assign(a, {
          seed: p.seed,
          steps: p.steps,
          cfg: p.cfg,
          sampler_name: p.sampler,
          scheduler: p.scheduler
        })
      if (n.class_type.startsWith('Empty'))
        Object.assign(a, { width: p.width, height: p.height, batch_size: 1 })
      if (n.class_type === 'CheckpointLoaderSimple') a.ckpt_name = p.model
      if (n.class_type === 'UNETLoader') a.unet_name = p.model
    }
    if (image || p.tool !== 'Generate' || p.loras.length || p.control) throw Error('workflow')
  } else {
    if (image) add('source', 'LoadImage', { image: filename })
    if (p.tool === 'Upscale') {
      const m = add('upscaler', 'UpscaleModelLoader', { model_name: p.model })
      add('decoded', 'ImageUpscaleWithModel', { upscale_model: m, image: link('source') })
    } else {
      let model = add('base', 'CheckpointLoaderSimple', { ckpt_name: p.model }),
        clip = link('base', 1)
      const vae = link('base', 2)
      for (const [i, l] of p.loras.entries()) {
        model = add('l' + i, 'LoraLoader', {
          model,
          clip,
          lora_name: l.name,
          strength_model: l.strength,
          strength_clip: l.strength
        })
        clip = link('l' + i, 1)
      }
      if (p.clipSkip) clip = add('last', 'CLIPSetLastLayer', { clip, stop_at_clip_layer: -p.clipSkip })
      let pos = add('positive', 'CLIPTextEncode', { text: positive, clip }),
        neg = add('negative', 'CLIPTextEncode', { text: j.negative, clip })
      if (p.control) {
        const control = add('cn', 'ControlNetLoader', { control_net_name: p.control })
        pos = add('apply', 'ControlNetApplyAdvanced', {
          positive: pos,
          negative: neg,
          control_net: control,
          image: link('source'),
          strength: p.strength,
          start_percent: p.from,
          end_percent: p.to
        })
        neg = link('apply', 1)
      }
      const edit = image && p.tool !== 'Generate'
      const latent = edit
        ? masked
          ? add('latent', 'VAEEncodeForInpaint', {
              pixels: link('source'),
              vae,
              mask: link('source', 1),
              grow_mask_by: 0
            })
          : add('latent', 'VAEEncode', { pixels: link('source'), vae })
        : add('latent', 'EmptyLatentImage', { width: p.width, height: p.height, batch_size: 1 })
      const samples = add('sample', 'KSampler', {
        model,
        positive: pos,
        negative: neg,
        latent_image: latent,
        seed: p.seed,
        steps: p.steps,
        cfg: p.cfg,
        sampler_name: p.sampler,
        scheduler: p.scheduler,
        denoise: edit ? p.denoise : 1
      })
      add('decoded', 'VAEDecode', { samples, vae })
    }
    add('out', 'SaveImage', { images: link('decoded'), filename_prefix: 'BARA' })
  }
  const output = Object.keys(g).filter((k) => g[k].class_type === 'SaveImage')
  if (output.length !== 1) throw Error('output')
  const reached = new Set<string>(),
    visiting = new Set<string>()
  function walk(id: string) {
    if (visiting.has(id) || !Object.hasOwn(g, id)) throw Error('mapping')
    if (reached.has(id)) return
    visiting.add(id)
    const node = g[id],
      a = node.inputs,
      t = node.class_type
    if (!s.nodes.includes(t)) throw Error('node ' + t)
    if (t === 'LoadImage' && (!image || a.image !== filename)) throw Error('reference')
    if (t === 'SaveImage') a.filename_prefix = 'BARA_' + j.id
    if (
      t === 'KSampler' &&
      (!s.samplers.includes(String(a.sampler_name)) || !s.schedulers.includes(String(a.scheduler)))
    )
      throw Error('sampler')
    if (
      p.workflow &&
      ['ImageScale', 'LoraLoader', 'ImageUpscaleWithModel', 'ControlNetApplyAdvanced'].includes(t)
    )
      throw Error('untrusted')
    for (const [k, v] of Object.entries(a)) {
      if (Array.isArray(v)) walk(v[0])
      else if (
        Object.hasOwn(sources, k) &&
        (!s.models[sources[k]]?.includes(String(v)) || /(^[/\\]|(^|[/\\])\.\.([/\\]|$)|:)/.test(String(v)))
      )
        throw Error('model ' + String(v).slice(0, 120))
    }
    visiting.delete(id)
    reached.add(id)
  }
  walk(output[0])
  if (
    reached.size !== Object.keys(g).length ||
    !Object.values(g).some(
      (n) => n.class_type === (p.tool === 'Upscale' ? 'ImageUpscaleWithModel' : 'KSampler')
    )
  )
    throw Error('mapping')
  return { graph: g, output: output[0] }
}
