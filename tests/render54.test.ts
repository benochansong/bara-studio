import { test, expect } from 'vitest'
import { resolve, join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { readFile, writeFile, mkdir, mkdtemp } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
import { decode, encode, rebase } from '../src/main/services/files'
import { defaults, type Internal, type Save } from '../src/shared/recovery/model'
import { save, restore } from '../src/main/recovery/vault'
import { fingerprint } from '../src/main/recovery/operations'
import { example } from './examplePipeline'
const root = 'test-output/Phase54'
test('interrupt a real production job then render restored projects and compare complete MP4', async () => {
  const vault = await mkdtemp(join(tmpdir(), 'render54-'))
  const reports = []
  const base = await mkdtemp(resolve(root) + '-render-')
  for (const [src, name, duration] of [
    ['Phase50', 'BARA_CAREER_TOP10_QA', 90],
    ['Phase53', 'Nested_Sequence_Test', 360]
  ] as const) {
    const p = decode(await readFile(resolve('test-output', src, name, name + '.barastudio'), 'utf8'))
    const q: Save = {
      op: 'store',
      session: randomUUID(),
      kind: 'export',
      project: p,
      settings: defaults,
      changes: {
        revision: 2,
        state: randomUUID(),
        last: null,
        full: true,
        dirtyEntities: [],
        dirtySequences: [],
        dirtyRanges: []
      }
    }
    const ctx: Internal = {
      q,
      instance: randomUUID(),
      live: [],
      unclean: [],
      time: Date.now(),
      jobs: [{ id: randomUUID(), kind: 'render', status: 'running' }],
      original: ''
    }
    const e = await save(vault, q, ctx)
    const dir = join(base, name),
      file = join(dir, name + '.barastudio')
    await mkdir(dir, { recursive: true })
    await writeFile(file, encode(rebase(p, file)), { flag: 'wx' })
    const settings = { width: 1920, height: 1080, fps: '30', speed: 'veryfast' } as const
    if (src === 'Phase50') {
      await example(name, () => {}, [['Interrupted', settings, 27000]], false, undefined, base, {
        hardware: false,
        interruptAfterMs: 1200
      })
      expect(existsSync(join(dir, 'Exports', 'Interrupted.mp4'))).toBe(false)
    }
    const restored = (await restore(vault, e.id)).project
    expect(restored).toEqual(p)
    const restoredName = name + '_Recovered',
      outDir = join(base, restoredName),
      outFile = join(outDir, restoredName + '.barastudio')
    await mkdir(outDir)
    await writeFile(outFile, encode(rebase(restored, outFile)), { flag: 'wx' })
    await example(restoredName, () => {}, [['Recovery', settings, duration]], false, undefined, base, {
      hardware: false
    })
    const output = join(outDir, 'Exports', 'Recovery.mp4')
    const fp = resolve('resources/ffmpeg/win32-x64/ffprobe.exe')
    const streams = JSON.parse(
      execFileSync(fp, ['-v', 'error', '-count_frames', '-show_streams', '-of', 'json', output], {
        encoding: 'utf8',
        windowsHide: true
      })
    ).streams
    expect(Number(streams[0].nb_read_frames)).toBe(duration)
    expect(Number(streams[1].duration)).toBeCloseTo(duration / 30, 1)
    const digest = await fingerprint(output)
    if (src === 'Phase53')
      expect(digest).toBe(
        await fingerprint(join('test-output', src, name, 'Exports', 'Nested_Sequence_Render_Test.mp4'))
      )
    reports.push({
      name,
      path: output.slice(process.cwd().length + 1),
      duration,
      frames: streams[0].nb_read_frames,
      audio: streams[1].duration,
      digest,
      interrupted: src === 'Phase50',
      compared: src === 'Phase53'
    })
    await mkdir('reports', { recursive: true })
    await writeFile('reports/recovery-render.json', JSON.stringify(reports, null, 2))
  }
}, 1200000)
