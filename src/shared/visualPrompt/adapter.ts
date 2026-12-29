import { stable } from '../sync/model'
import { type Target, type Book, type Doc, type Params, current } from './model'
import { references } from './profiles'
import { measure } from './compiler'
import type { Issue } from './validate'
import { sourceKey, type Source } from './direction'
type Capability = {
  provider: string
  model: string
  format: 'Natural' | 'Keywords' | 'Structured'
  negative: boolean
  reference: boolean
  params: (keyof Params)[]
  max?: number
  guide?: number
  verified: boolean
}
const natural = { format: 'Natural' as const, negative: false, reference: false, params: [], verified: true }
const diffusion: Capability = {
  ...natural,
  provider: 'diffusers',
  model: 'StableDiffusionPipeline',
  format: 'Keywords',
  negative: true,
  params: ['width', 'height', 'steps', 'guidance', 'seed'],
  guide: 77
}
export const capabilities: Record<Target, Capability> = {
  Generic: { ...natural, provider: 'text', model: 'generic' },
  OpenAI: {
    ...natural,
    provider: 'openai',
    model: 'gpt-image-2.6-flare',
    max: 32000,
    params: ['quality', 'format']
  },
  Imagen: { ...natural, provider: 'google', model: 'imagen-4.0-generate-001' },
  Gemini: { ...natural, provider: 'google', model: 'gemini-3.1-flash-image', reference: true },
  'Stable Diffusion': diffusion,
  SDXL: { ...diffusion, model: 'StableDiffusionXLPipeline' },
  FLUX: { ...diffusion, format: 'Natural', model: 'FluxPipeline / FLUX.1-dev', negative: false, guide: 512 },
  ComfyUI: { ...natural, format: 'Structured', provider: 'comfyui', model: 'workflow', verified: false },
  Local: { ...natural, provider: 'local', model: 'unspecified', verified: false },
  Custom: { ...natural, provider: 'custom', model: 'unspecified', verified: false }
}
export function adapt(book: Book, d: Doc) {
  const { target, params: p } = book.config,
    cap = capabilities[target],
    v = current(d)
  if (!v) throw Error('missing')
  const parameters: Record<string, string | number> = {},
    notes: string[] = [],
    refs = references(book, d).assets
  const aspect = d.intent.ratio?.[0] ?? '16:9',
    text = v.en.trim(),
    negative = v.negative.trim()
  const positive =
    (cap.format === 'Keywords' ? text.replace(/\.\s+/g, ', ') : text) +
    (!cap.negative && negative ? ' Avoid ' + negative + '.' : '')
  const count = measure(positive)
  if (!cap.verified) notes.push('unsupported')
  if ((cap.max && count.characters > cap.max) || (cap.guide && count.tokens > cap.guide)) notes.push('limit')
  if (p.seed >= 0 && !cap.params.includes('seed')) notes.push('seed')
  if (refs.length && !cap.reference) notes.push('textOnly')
  if (target === 'OpenAI') {
    parameters.quality = p.quality
    parameters.output_format = p.format
    parameters.size =
      aspect === '16:9'
        ? '1536x864'
        : aspect === '9:16'
          ? '864x1536'
          : aspect === '1:1'
            ? '1024x1024'
            : 'auto'
  }
  if (target === 'Imagen' || target === 'Gemini') {
    const ratios =
      target === 'Imagen'
        ? ['1:1', '16:9', '9:16', '3:4', '4:3']
        : ['1:1', '16:9', '9:16', '3:4', '4:3', '3:2', '2:3', '4:5', '5:4', '21:9']
    if (ratios.includes(aspect)) parameters.aspectRatio = aspect
    else notes.push('ratio')
  }
  if (cap.provider === 'diffusers') {
    parameters.num_inference_steps = p.steps
    parameters.guidance_scale = p.guidance
    if (p.width % 16 || p.height % 16) notes.push('resolution')
    else {
      parameters.width = p.width
      parameters.height = p.height
    }
    if (cap.negative && p.guidance <= 1 && negative) notes.push('guidance')
  }
  return {
    providerId: cap.provider,
    modelId: cap.model,
    format: cap.format,
    positivePrompt: positive,
    negativePrompt: cap.negative ? negative : undefined,
    seed: cap.params.includes('seed') && p.seed >= 0 ? p.seed : undefined,
    parameters,
    referenceImageIds: cap.reference ? refs : [],
    remaining: cap.max ? cap.max - count.characters : cap.guide ? cap.guide - count.tokens : undefined,
    notes,
    count
  }
}
export function job(book: Book, d: Doc, v: Source, issues: Issue[], localOnly: boolean, rank = 0) {
  const version = current(d)
  if (!version) throw Error('missing')
  const a = adapt(book, d),
    refs = references(book, d),
    external = ['openai', 'google', 'custom'].includes(a.providerId)
  const saved = book.jobs.find((j) => j.shot === d.shot)
  const hash = stable(sourceKey(book, d, v), version.id, a, refs.assets)
  const codes = issues.filter((i) => i.shot === d.shot && i.level !== 'Suggestion').map((i) => i.code)
  const approved = d.approved === version.id && !codes.length && version.source === sourceKey(book, d, v)
  const status = codes.includes('reference')
    ? 'Missing Reference'
    : !capabilities[book.config.target].verified
      ? 'Unsupported Model'
      : !approved || (external && localOnly)
        ? 'Needs Review'
        : saved?.approved && saved.hash === hash
          ? 'Approved For Generation'
          : 'Ready'
  return {
    id: stable(book.projectId, d.id, hash),
    projectId: book.projectId,
    storyboardId: d.storyboard,
    sceneId: d.scene,
    shotId: d.shot,
    promptDocumentId: d.id,
    promptRevision: d.revision,
    selectedPromptVersion: version.id,
    createdAt: version.at,
    ...a,
    aspectRatio: d.intent.ratio?.[0],
    width: book.config.params.width,
    height: book.config.params.height,
    referenceLinks: refs.refs,
    imageCount: saved?.count ?? book.config.params.count,
    priority: saved?.rank ?? rank,
    enabled: saved?.enabled ?? true,
    estimatedCost: null,
    privacyPolicy: localOnly ? 'Local Only' : 'Approval required',
    approvalStatus: status,
    engine: 'Waiting For Image Engine',
    warnings: codes,
    hash
  }
}
export function storePlan(book: Book, list: ReturnType<typeof job>[], approve = false): Book {
  const shots = new Set(list.map((j) => j.shotId))
  return {
    ...book,
    jobs: [
      ...book.jobs.filter((j) => !shots.has(j.shot)),
      ...list.map((j) => ({
        rank: j.priority,
        shot: j.shotId,
        version: j.selectedPromptVersion,
        enabled: j.enabled,
        count: j.imageCount,
        approved:
          j.enabled &&
          (j.approvalStatus === 'Approved For Generation' || (approve && j.approvalStatus === 'Ready')),
        hash: j.hash
      }))
    ]
  }
}
