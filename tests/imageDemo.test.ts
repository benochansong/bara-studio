import { test, expect } from 'vitest'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { newProject, type Project, active } from '../src/shared/project'
import { inspectMedia } from '../src/main/media/analysis'
import {
  defaults,
  blank,
  type Job,
  type Progress,
  type Result,
  type Params
} from '../src/shared/imageGen/model'
import { make, register, approve } from '../src/shared/imageGen/plan'
import { store, readImage, resize } from '../src/main/imageGen/storage'
import { finish, prepare, decode as pixels } from '../src/main/imageGen/pixels'
import { Comfy } from '../src/main/imageGen/comfy'
import { encode, decode } from '../src/main/services/files'
import { example } from './examplePipeline'
import { inputs } from '../src/shared/imageGen/plan'
import { sources } from '../src/shared/visualPrompt/direction'
import { generate } from '../src/shared/storyboard/generate'
import { defaults as storyboard } from '../src/shared/storyboard/model'
import { analyze } from '../src/shared/storyboard/source'
import { bridge, commit } from '../src/renderer/src/storyboard/bridge'
const prompt =
  'A quiet modern study room at night, a wooden desk, an open book, a warm desk lamp and soft city lights through a window, cinematic composition, warm oil painting texture, natural shadows, landscape framing.'
const name = 'BARA_IMAGE_38',
  root = resolve('test-output', name)
const model = 'v1-5-pruned-emaonly.safetensors'
const cfg: Params = { ...defaults(), model, steps: 20, width: 768, height: 432, seed: 381239 }
const actual = test.runIf(process.env.BARA_COMFY_TEST === '1')
async function real(p: Project, j: Job) {
  const client = new Comfy(j.settings.server),
    signal = AbortSignal.timeout(420000),
    start = Date.now(),
    s = await client.inspect(signal)
  console.log(
    'server',
    s.version,
    s.device,
    s.backend,
    s.total,
    s.available,
    s.models.CheckpointLoaderSimple,
    s.nodes.length
  )
  const events: Progress[] = [],
    source = p.mediaAssets.find((x) => x.id === j.ref)
  const input = source ? await prepare(await readImage(source.absolutePath), j) : undefined
  let peak = s.total - s.available
  const raw =
    j.settings.tool === 'Resize'
      ? await resize(resolve('resources/ffmpeg/win32-x64/ffmpeg.exe'), input!.upload, j, signal)
      : await client.generate(
          j,
          input?.upload,
          s,
          signal,
          (x) => {
            if (x.available !== undefined) peak = Math.max(peak, s.total - x.available)
            events.push(x)
          },
          async (remote) => {
            j.remote = remote
            console.log('submitted', remote)
          }
        )
  const im = await finish(raw, j, input)
  expect(im.flags).not.toContain('black')
  const { file, card } = await store(root, j, im, Date.now() - start, s.version, peak)
  const asset = await inspectMedia(file)
  asset.id = card.media
  asset.source.type = 'aiGenerated'
  asset.preview = 'supported'
  if (j.mask?.protect && input && j.settings.tool === 'Inpaint') {
    const a = (await pixels(im.data)).getContext('2d').getImageData(0, 0, 15, 15)
    expect(a.data).toEqual(input.original.getContext('2d').getImageData(0, 0, 15, 15).data)
  }
  console.log(
    j.settings.tool,
    JSON.stringify({
      ms: card.ms,
      file,
      width: card.width,
      height: card.height,
      steps: events.filter((e) => e.step).length,
      preview: events.filter((e) => e.preview).length,
      peak,
      flags: card.flags
    })
  )
  await writeFile(join(root, card.id + '-thumb.png'), Buffer.from(im.thumbnail.split(',')[1], 'base64'))
  return { p: register(p, j, { result: card, asset }), card, file }
}
function stage(p: Project) {
  p.name = 'BARA STUDIO — Local Image Generation Test'
  const k = { ...storyboard('Documentary', 4, 'ko'), input: 'Direct' as const, mode: 'Chapter' as const }
  const b = generate(p, k, analyze(p, k, '밤의 조용한 서재에서 책을 펼칩니다.'))
  b.scenes[0].shots[0].visual = 'AI Image'
  p.ai = { v: 1, versions: [], routes: [], storyboard: b }
  return sources(b)[0]
}
actual(
  'A actual study',
  async () => {
    await mkdir(join(root, 'Media'), { recursive: true })
    const p = newProject(),
      v = stage(p)
    const j = make(
      p,
      { params: cfg, prompt, negative: 'text, watermark, collage, people, signature', parent: '', ref: '' },
      v
    )
    const out = await real(p, j)
    const a = approve(out.p, out.card.id, 'Slow Zoom In')
    expect(decode(encode(a)).ai?.images?.results[0].status).toBe('Approved')
    await writeFile(join(root, 'study.barastudio'), encode(a))
  },
  540000
)
actual(
  'A approved render',
  async () => {
    const a = decode(await readFile(join(root, 'study.barastudio'), 'utf8'))
    await example(
      name,
      () => {},
      [['Studio38', { width: 1280, height: 720 }, 120]],
      false,
      () => {
        const next = a
        const b = next.ai!.storyboard!
        const result = commit(next, bridge(next, b, { mode: 'Add Selection', ids: [b.scenes[0].id] }))
        expect(active(result).tracks.some((t) => t.clips.some((c) => c.type === 'image' && !!c.camera))).toBe(
          true
        )
        return result
      }
    )
  },
  420000
)
actual(
  'A real edits and resize',
  async () => {
    let p = decode(await readFile(join(root, 'study.barastudio'), 'utf8'))
    const first: Result = p.ai!.images!.results[0]
    for (const [i, tool] of (['Variation', 'Inpaint', 'Outpaint', 'Resize'] as const).entries()) {
      const mask = blank(first.width, first.height)
      mask.paths = [
        {
          kind: 'Rectangle',
          radius: 14,
          points: [
            [220, 240],
            [430, 355]
          ]
        }
      ]
      const params: Params = {
        ...cfg,
        tool,
        seed: cfg.seed + 1 + i,
        denoise: tool === 'Variation' ? 0.35 : 0.88,
        steps: 14,
        ...(tool === 'Resize'
          ? { width: 1280, height: 720, provider: 'Resize', model: 'Lanczos' }
          : tool === 'Outpaint'
            ? { width: 896, height: 504 }
            : {})
      }
      const j = make(p, {
        params,
        prompt:
          tool === 'Inpaint' ? 'an open illustrated book on a wooden desk, warm light, oil painting' : prompt,
        negative: 'watermark, people',
        parent: first.id,
        ref: first.media,
        mask: tool === 'Inpaint' || tool === 'Outpaint' ? mask : undefined
      })
      p = (await real(p, j)).p
      await writeFile(join(root, 'edits.barastudio'), encode(p))
    }
  },
  1200000
)
actual(
  'B C representative images',
  async () => {
    for (const [i, name] of ['A', 'B'].entries()) {
      let p = decode(await readFile('test-output/Visual37/' + name + '.barastudio', 'utf8'))
      const rows = sources(p.ai!.storyboard!).filter((v) => inputs(p, v).a)
      const v =
        rows.find((x) => (!i ? /office/.test(inputs(p, x).a!.en) : /electrical/.test(inputs(p, x).a!.en))) ??
        rows[0]
      const a = inputs(p, v).a!
      const prompt = i
        ? 'Industrial documentary illustration, a distant view of industrial equipment in a training hall, worker in protective workwear, safe observation area, realistic materials, no technical diagram, broad subtitle margin'
        : 'Warm oil painting of a 48-year-old Korean man with short black hair, silver temples, black-framed glasses and natural wrinkles, a slate jacket, sitting thoughtfully by a quiet office window, warm amber palette, lower subtitle margin'
      const j = make(
        p,
        { params: { ...cfg, seed: 381250 + i }, prompt, negative: a.negative, parent: '', ref: '' },
        v
      )
      const out = await real(p, j)
      p = out.p
      await writeFile(join(root, (i ? 'Industrial' : 'Growth') + '.barastudio'), encode(p))
    }
  },
  900000
)
actual(
  'night alternative',
  async () => {
    const p = decode(await readFile(join(root, 'study.barastudio'), 'utf8'))
    const v = sources(p.ai!.storyboard!)[0]
    const j = make(
      p,
      {
        params: { ...cfg, steps: 24, seed: 382470 },
        prompt:
          'Oil painting, night scene, cozy dark study room at midnight. A single glowing amber desk lamp lights an open book in the foreground on a dark wooden desk, deep midnight blue sky and distant tiny golden city lights outside the window, dark moody chiaroscuro, visible brush strokes on canvas.',
        negative:
          'daylight, sunshine, bright sky, daytime, overexposed, people, letters, signature, text, watermark',
        parent: p.ai!.images!.results[0].id,
        ref: ''
      },
      v
    )
    const out = await real(p, j)
    await writeFile(join(root, 'night.barastudio'), encode(out.p))
  },
  420000
)

actual(
  'B character reference and second composition',
  async () => {
    const { update } = await import('../src/shared/visualPrompt/profiles')
    const p = decode(await readFile(join(root, 'Growth.barastudio'), 'utf8'))
    p.name = 'BARA STUDIO — Balanced Growth Image Demo'
    const book = p.ai!.visualPrompts!,
      actor = book.profiles.find((x) => x.kind === 'Character')!,
      base = p.ai!.images!.results[0]
    p.ai!.visualPrompts = update(book, {
      ...actor,
      refs: [{ id: base.media, type: 'Character', primary: true }, ...actor.refs]
    })
    const rows = sources(p.ai!.storyboard!)
    const v =
      rows.find((x) => inputs(p, x).a?.en.includes('evening commute') && x.s.footage !== 'Required') ??
      rows[1]
    const j = make(
      p,
      {
        params: { ...cfg, tool: 'Variation', seed: 382517, denoise: 0.48 },
        prompt:
          'Warm impressionist oil painting. A tired 48-year-old Korean man with short black hair, silver temples, black glasses, a slate jacket, seated next to a bus window at dusk. Soft amber streetlights outside. Medium shot and natural expression.',
        negative: 'text, watermark, signature, duplicate face',
        ref: base.media,
        parent: base.id,
        character: actor.id
      },
      v
    )
    const out = await real(p, j)
    const linked = approve(out.p, out.card.id, 'Pan Left')
    const restored = decode(encode(linked))
    expect(restored.ai!.visualPrompts!.profiles.find((x) => x.id === actor.id)!.refs[0].id).toBe(base.media)
    expect(restored.ai!.images!.results).toHaveLength(2)
    await writeFile(join(root, 'GrowthReference.barastudio'), encode(linked))
  },
  420000
)
