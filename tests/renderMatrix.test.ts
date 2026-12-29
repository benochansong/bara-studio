import { beforeAll, it, expect, afterAll } from 'vitest'
import { resolve, join } from 'node:path'
import { readFile, writeFile, mkdir, mkdtemp } from 'node:fs/promises'
import { active, type Project } from '../src/shared/project'
import { decode } from '../src/main/services/files'
import { cacheKey } from '../src/main/media/analysis'
import { snapshotForRender } from '../src/shared/render'
import { prefs, options, type Options, type Capabilities } from '../src/shared/engine'
import { detect, engineRoot } from '../src/main/engine/binary'
import { prepare, render, report } from '../src/main/render/engine'
import { Queue } from '../src/main/engine/queue'
let caps: Capabilities, project: Project, folder: string
const root = resolve('.tools/render-validation')
const results: Record<string, unknown>[] = []
beforeAll(async () => {
  await mkdir(root, { recursive: true })
  folder = await mkdtemp(join(root, 'matrix-'))
  caps = await detect(engineRoot(process.cwd(), false))
  const tested = JSON.parse(await readFile('verification/engine/capabilities.json', 'utf8'))
  if (tested.ffmpeg.hash === caps.ffmpeg?.hash) caps.runtime = tested.runtime
  project = decode(
    await readFile('test-output/BARA_STUDIO_FIRST_RENDER/BARA_STUDIO_FIRST_RENDER.barastudio', 'utf8')
  )
}, 30000)
afterAll(async () => {
  await writeFile('verification/render/matrix.json', JSON.stringify(results, null, 2))
})
async function run(name: string, settings: Partial<Options>, start = 810, end = 870, p = project) {
  const output = options.parse({ width: 1280, height: 720, ...settings, name, collision: 'stop' })
  const input = snapshotForRender({ project: p, range: { start, end }, output, thorough: true })
  const ctx = {
    root,
    folder,
    caps,
    journal: join(root, 'jobs'),
    protect: project.mediaAssets.map((a) => a.absolutePath),
    check: true,
    confirm: async () => false,
    beforeCommit: async () => {}
  }
  const { task, check } = await prepare(
    input,
    async (id: string) => {
      const a = p.mediaAssets.find((a) => a.id === id)!
      return { path: a.absolutePath, revision: cacheKey(a) }
    },
    ctx,
    new AbortController().signal
  )
  expect(check.errors).toEqual([])
  const q = new Queue(
    prefs.parse({}),
    (j, s, u) => render(task, ctx, j, s, u),
    () => {}
  )
  const j = q.enqueue(
    {
      op: 'add',
      kind: 'conversion',
      project: p.id,
      asset: p.id,
      settings: output,
      session: 'matrix',
      start: true,
      ko: false
    },
    name,
    '1',
    true
  )
  while (q.running.size) await new Promise((r) => setTimeout(r, 150))
  const data = report(task, j, ctx)
  results.push(data)
  console.log(name, j.encoder, j.status, j.error, j.detail?.slice(-500), data.elapsedMs, j.frame, j.bytes)
  expect(j.status).toBe('completed')
  expect(j.frame).toBe(task.plan.frames)
  expect(j.result!.streams.some((x) => x.type === 'audio')).toBe(true)
  return j
}
const cases: [string, Partial<Options>][] = [
  ['H264 CPU 1080p60', { fps: '60', width: 1920, height: 1080 }],
  ['H265 CPU', { video: 'libx265' }],
  ['ProRes MOV', { format: 'mov', video: 'prores_ks', pixel: 'yuv422p10le', audio: 'pcm_s24le' }],
  ['VP9 WebM', { format: 'webm', video: 'libvpx-vp9', audio: 'libopus' }],
  ['H264 two pass', { quality: 'twoPass', kb: 4200 }],
  ['H264 square', { fit: 'fill', width: 1080, height: 1080 }],
  ['H264 NVENC', { device: 'nvenc' }],
  ['H264 AMD', { device: 'amf' }],
  ['H264 NTSC', { fps: '30000/1001' }]
]
it.each(cases)(
  '%s timeline',
  async (n, o) => {
    await run(n, o)
  },
  75000
)
it('one frame only', async () => {
  await run('one frame', {}, 900, 901)
}, 30000)
it('15 minutes, 120 image clips, segmented video and aligned PCM silence', async () => {
  const p = structuredClone(project),
    seq = active(p),
    image = seq.tracks.flatMap((t) => t.clips).find((c) => c.type === 'image' && c.name.includes('Intro'))!
  p.settings = { ...p.settings, width: 160, height: 90 }
  seq.settings = p.settings
  seq.tracks = seq.tracks.filter((t) => t.id === 'V1')
  seq.tracks[0].clips = Array.from({ length: 120 }, (_, i) => ({
    ...image,
    id: 'segment-' + i,
    trackId: 'V1',
    startFrame: i * 225,
    durationFrames: 225
  }))
  const j = await run('15min', { width: 160, height: 90, speed: 'ultrafast' }, 0, 27000, p)
  expect(j.segments).toBeGreaterThan(4)
  expect(j.result!.duration).toBeCloseTo(900, 1)
}, 240000)
