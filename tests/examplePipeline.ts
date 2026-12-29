import { expect } from 'vitest'
import { join, resolve, basename, extname } from 'node:path'
import { readdir, mkdir, writeFile, readFile } from 'node:fs/promises'
import { existsSync, appendFileSync } from 'node:fs'
import { active, newProject, type Transform } from '../src/shared/project'
import { encode, decode, rebase } from '../src/main/services/files'
import { inspectMedia, cacheKey } from '../src/main/media/analysis'
import { applyCommand } from '../src/renderer/src/timeline/commands'
import { snapshotForRender } from '../src/shared/render'
import { type Options, options, type Job } from '../src/shared/engine'
import { engineRoot, detect, testHardware } from '../src/main/engine/binary'
import { Queue } from '../src/main/engine/queue'
import { prefs } from '../src/shared/engine'
import { prepare, render, report, reportText } from '../src/main/render/engine'
import { probe, selectStream } from '../src/main/engine/probe'
import { run } from '../src/main/engine/runner'
export type Put = (
  name: string,
  track: string,
  at: number,
  duration: number,
  from?: number,
  speed?: number,
  hold?: boolean,
  tr?: Partial<Transform>
) => import('../src/shared/project').TimelineClip
export type Spec = [
  string,
  Partial<Options>,
  number,
  string[]?,
  number?,
  import('../src/shared/subtitles/model').Book['mode']?,
  Pick<import('../src/shared/render').RenderInput, 'mixerTap' | 'ignoreSolo' | 'tail' | 'autoMode'>?
][]
let benchmarkCaps: Awaited<ReturnType<typeof detect>> | undefined
export async function example(
  id: string,
  layout: (put: Put) => void,
  spec: Spec,
  gains = false,
  finalize?: (
    p: import('../src/shared/project').Project
  ) => import('../src/shared/project').Project | Promise<import('../src/shared/project').Project>,
  parent = 'test-output',
  benchmark?: { hardware: boolean; onPrepared?: (ms: number) => void; interruptAfterMs?: number }
) {
  const root = resolve(parent, id),
    dir = join(root, 'Media'),
    folder = join(root, 'Exports'),
    reports = join(root, 'Reports')
  const file = join(root, id + '.barastudio')
  async function buildProject(fp: string) {
    if (existsSync(file)) return decode(await readFile(file, 'utf8'))
    let p = newProject(id.replaceAll('_', ' ').trim(), { ...newProject().settings, background: '#080e1d' })
    for (const f of await readdir(dir)) {
      const asset = await inspectMedia(join(dir, f))
      if (asset.type !== 'image') {
        const meta = await probe(fp, asset.absolutePath),
          v = selectStream(meta, 'video'),
          a = selectStream(meta, 'audio')
        Object.assign(asset.metadata, {
          duration: meta.duration,
          width: v?.width ?? null,
          height: v?.height ?? null,
          hasAudio: !!a,
          channels: a?.channels ?? null,
          sampleRate: a?.sample ?? null,
          frameRate: v ? 30 : null,
          codec: v?.codec ?? a?.codec ?? null
        })
      }
      asset.preview = 'supported'
      p.mediaAssets.push(asset)
    }
    active(p).tracks.unshift({ ...active(p).tracks[0], id: 'V5', name: 'Sync', clips: [] })
    function put(
      name: string,
      track: string,
      at: number,
      duration: number,
      from = 0,
      speed = 1,
      hold = false,
      tr: Partial<Transform> = {}
    ) {
      const asset = p.mediaAssets.find((a) => basename(a.name, extname(a.name)) === name)!
      const head = at * 30
      const clipTime = hold ? 1 / 30 : duration * speed
      const input = {
        payload: { kind: 'bara-media' as const, projectId: p.id, assetIds: [asset.id] },
        video: track,
        audio: track,
        mode: asset.type === 'audio' ? ('audioOnly' as const) : ('videoOnly' as const),
        start: head,
        seconds: duration,
        selection: {
          assetId: asset.id,
          sourceInFrame: Math.round(30 * from),
          sourceOutFrame: Math.round(30 * (from + clipTime)),
          frameRate: p.settings.frameRate
        }
      }
      const result = applyCommand(p, { type: 'place', input })
      p = result.project
      const item = active(p)
        .tracks.find((t) => t.id === track)!
        .clips.find((c) => c.startFrame === head)!
      item.transform = { ...item.transform, ...tr }
      item.durationFrames = Math.round(duration * 30)
      if (speed !== 1) item.playbackRate = speed
      if (hold) {
        item.holdSeconds = from
        item.holdMode = 'replace'
      }
      return item
    }
    layout(put)
    if (finalize) p = await finalize(p)
    if (gains) {
      active(p)
        .tracks.filter((t) => t.kind === 'audio')
        .forEach((t, i) => {
          t.volume = [-3, -6, -4, -9][i]
          t.pan = [-10, 0, 12, 20][i]
        })
    }
    await writeFile(file, encode(rebase(p, file)), { flag: 'wx' })
    return decode(await readFile(file, 'utf8'))
  }

  const caps = (benchmark && benchmarkCaps) || (await detect(engineRoot(process.cwd(), false)))
  await mkdir(folder, { recursive: true })
  await mkdir(reports, { recursive: true })
  const project = await buildProject(caps.ffprobe!.path)
  const work = resolve(
    benchmark
      ? join(parent, 'Work')
      : parent.startsWith('test-output/Phase50')
        ? '.tools/phase50-' + id
        : parent.startsWith('test-output/Shorts48')
          ? '.tools/short48-' + id
          : parent.startsWith('test-output/OneClick47')
            ? '.tools/one47-' + id
            : parent.startsWith('test-output/Editing46')
              ? '.tools/edit46-' + id
              : parent.startsWith('test-output/Ranking45')
                ? '.tools/rank45-' + id
                : parent.startsWith('test-output/Data44')
                  ? '.tools/data44-' + id
                  : parent.startsWith('test-output/Graphics43')
                    ? '.tools/g43-' + id
                    : parent.startsWith('test-output/Camera42')
                      ? '.tools/cam42-' + id
                      : parent.startsWith('test-output/Director41')
                        ? '.tools/dir41-' + id
                        : id === 'AI_Shorts_60'
                          ? '.tools/shorts40'
                          : '.tools/first-render'
  )
  await mkdir(join(work, 'jobs'), { recursive: true })
  if (benchmark?.hardware && !benchmarkCaps)
    await testHardware(caps, work, join(work, 'jobs'), new AbortController().signal, () => {})
  if (benchmark) benchmarkCaps = caps
  const ctx = {
    caps,
    prefs: prefs.parse(
      benchmark ? { probes: 4, decodeMode: benchmark.hardware ? 'auto' : 'cpu', cpuFallback: false } : {}
    ),
    folder,
    root: work,
    journal: join(work, 'jobs'),
    check: true,
    protect: project.mediaAssets.map((a) => a.absolutePath),
    confirm: async () => false,
    beforeCommit: async () => {}
  }
  const lookup = async (id: string) => {
    const a = project.mediaAssets.find((a) => a.id === id)!
    return { path: a.absolutePath, revision: cacheKey(a) }
  }
  const settings = spec
  const tasks = new Map<string, Awaited<ReturnType<typeof prepare>>['task']>()
  const q = new Queue(
    prefs.parse({}),
    async (j, s, u) => {
      const task = tasks.get(j.id)!
      await render(task, ctx, j, s, u)
    },
    () => {}
  )
  for (const [name, settingsPart, end, tracks = [], start = 0, captionMode, extra] of settings) {
    const output = options.parse({ ...settingsPart, name, collision: 'stop' })
    if (existsSync(join(folder, name + '.' + output.format))) continue
    const selected = captionMode ? structuredClone(project) : project
    if (captionMode && active(selected).captions) active(selected).captions!.mode = captionMode
    const input = snapshotForRender({
      ...extra,
      project: selected,
      output,
      range: { start, end },
      tracks,
      thorough: true
    })
    const began = performance.now()
    const { check, task } = await prepare(input, lookup, ctx, new AbortController().signal)
    benchmark?.onPrepared?.(performance.now() - began)
    expect(check.errors).toEqual([])
    const j = q.enqueue(
      {
        op: 'add',
        kind: 'conversion',
        project: project.id,
        session: 'first',
        settings: output,
        asset: project.id,
        start: false,
        ko: false
      },
      name,
      '1',
      true
    )
    tasks.set(j.id, task)
  }
  q.resume()
  if (benchmark?.interruptAfterMs) {
    await new Promise((r) => setTimeout(r, benchmark.interruptAfterMs))
    expect(q.running.size).toBe(1)
    q.stop()
    while (q.running.size) await new Promise((r) => setTimeout(r, 200))
    expect(q.jobs[0].status).toBe('cancelled')
    return
  }
  const print = (j: Job) => {
    const row = [j.name, j.status, j.segment, j.frame, j.percent, j.error, j.detail?.slice(-1500)]
    if (id.startsWith('Production_Demo_'))
      appendFileSync(join(reports, 'Progress.log'), new Date().toISOString() + ' ' + row.join(' ') + '\n')
    console.log(...row)
  }
  while (q.running.size) {
    await new Promise((r) => setTimeout(r, 3000))
    for (const j of q.jobs) if (q.running.has(j.id)) print(j)
  }
  for (const j of q.jobs) {
    print(j)
    const data = report(tasks.get(j.id)!, j, ctx)
    if (j.output) {
      const name =
        j.name === id
          ? j.output.endsWith('.wav') && settings.some(([n, o]) => n === id && o.format !== 'wav')
            ? 'WAV_Report'
            : 'Render_Report'
          : j.name
      await writeFile(join(reports, name + '.json'), JSON.stringify(data, null, 2))
      if (name === 'Render_Report') {
        await writeFile(join(reports, name + '.txt'), reportText(data))
        const info = await run(caps.ffprobe!.path, [
          '-v',
          'error',
          '-show_format',
          '-show_streams',
          '-of',
          'json',
          j.output
        ])
        await writeFile(join(reports, 'FFprobe_Result.json'), info.out)
      }
    }
  }
  expect(q.jobs.filter((j) => j.status !== 'completed').map((j) => [j.name, j.error, j.detail])).toEqual([])
}
