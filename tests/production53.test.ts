import { test, expect } from 'vitest'
import { join, resolve } from 'node:path'
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { createCanvas } from '@napi-rs/canvas'
import { active, newProject, contentLength, type Project } from '../src/shared/project'
import { inspectMedia } from '../src/main/media/analysis'
import { decode, encode, rebase } from '../src/main/services/files'
import { nest } from '../src/renderer/src/large/sequences'
import { makeSequence } from '../src/renderer/src/timeline/commands'
import { place } from '../src/renderer/src/timeline/factory'
import { captions } from './fixture53'
import { example } from './examplePipeline'
const parent = 'test-output/Phase53'
async function save(p: Project) {
  const dir = resolve(parent, p.name)
  await mkdir(dir, { recursive: true })
  const file = join(dir, p.name + '.barastudio')
  if (!existsSync(file)) await writeFile(file, encode(rebase(p, file)), { flag: 'wx' })
  const q = decode(await readFile(file, 'utf8'))
  expect(contentLength(active(q))).toBe(contentLength(active(p)))
  console.log(file, contentLength(active(q)), q.sequences.length)
}
function chapters(p: Project, count: number) {
  const size = contentLength(active(p)) / count
  active(p).chapters = Array.from({ length: count }, (_, i) => ({
    name: 'Chapter ' + (i + 1),
    id: 'm' + i,
    frame: Math.floor(i * size),
    durationFrames: Math.floor(size)
  }))
}
function still(p: Project, i: number, j: number, frames: number) {
  const seq = active(p)
  const video = seq.tracks.find((t) => t.kind === 'video')!
  const clip = place(p, {
    video: video.id,
    audio: '',
    mode: 'videoOnly',
    start: j * frames,
    seconds: frames / 30,
    payload: { kind: 'bara-media', projectId: p.id, assetIds: [p.mediaAssets[i].id] }
  })[0]
  video.clips.push(clip)
  return clip
}
test('economic test cards, 60 minute photo library, independent episodes and full Newssue', async () => {
  const a = newProject('Newssue_Economic_Test'),
    dir = resolve(parent, a.name, 'Media')
  await mkdir(dir, { recursive: true })
  const labels = [
    'Smart factories',
    'Energy storage',
    'Semiconductors',
    'Trade routes',
    'Robotics',
    'Food systems',
    'Logistics',
    'Data centers',
    'New materials',
    'Future skills'
  ]
  for (let i = 0; i < 30; i++) {
    const file = join(dir, 'Chart' + i + '.png')
    if (!existsSync(file)) {
      const ctx = createCanvas(1920, 1080).getContext('2d')
      ctx.fillStyle = '#0a1728'
      ctx.fillRect(0, 0, 1920, 1080)
      ctx.fillStyle = '#38e4c0'
      ctx.font = 'bold 32px Arial'
      ctx.fillText('NEWSSUE    /    SIMULATED DATA    •    TEST ONLY', 128, 118)
      ctx.fillStyle = 'white'
      ctx.font = 'bold 80px Arial'
      ctx.fillText(
        String(Math.floor(i / 3) + 1).padStart(2, '0') + '   ' + labels[Math.floor(i / 3)],
        128,
        237
      )
      for (let j = 0; j < 8; j++) {
        const v = 20 + (((i + 11) * (j + 4) * 13) % 80)
        ctx.fillStyle = j === i % 8 ? '#38e4c0' : '#4386e9'
        ctx.fillRect(130 + 210 * j, 817 - 4.6 * v, 165, 4.6 * v)
        ctx.font = 'bold 32px Arial'
        ctx.fillStyle = 'white'
        ctx.fillText(String(v), 130 + 210 * j, 790 - 4.6 * v)
        ctx.fillStyle = '#95adc4'
        ctx.fillText('S' + (j + 1), 130 + 210 * j, 865)
      }
      await writeFile(file, ctx.canvas.toBuffer('image/png'), { flag: 'wx' })
    }
    const asset = await inspectMedia(file)
    asset.preview = 'supported'
    a.mediaAssets = [...a.mediaAssets, asset]
    still(a, i, i, 1800)
  }
  captions(active(a), 30, 54000, '미래 산업과 세계 경제의 변화 · 가상 데이터')
  chapters(a, 10)
  const intro = makeSequence('Newssue • opening', a.settings, 1, 1)
  a.sequences.push(intro)
  const v = { ...a, activeSequenceId: intro.id }
  still(v, 0, 0, 90)
  await save(nest(a, intro.id, 0))
  const b = newProject('Balanced_Growth_LongForm_Test')
  for (let i = 0; i < 100; i++) {
    const asset = await inspectMedia(
      resolve('test-output/Phase52/BARA_IMAGE_PROXY_TEST/Media/UHD-' + String(i).padStart(3, '0') + '.png')
    )
    asset.preview = 'supported'
    b.mediaAssets.push(asset)
  }
  for (let j = 0; j < 500; j++) {
    const c = still(b, j % 100, j, 216)
    c.animation = {
      version: 1,
      channels: [
        {
          id: 'cx',
          field: 'scaleX',
          enabled: true,
          keys: Array.from({ length: 20 }, (_, k) => ({
            frame: k * 11,
            value: 100 + k / 2,
            mode: 'linear',
            id: 'k' + k
          }))
        }
      ]
    }
  }
  captions(active(b), 1000, 108000, '균형잡힌 성장 · 테스트')
  chapters(b, 20)
  await save(b)
  let c = newProject('KidoSong_Multi_Sequence_Test')
  c.mediaAssets = b.mediaAssets.slice(0, 12)
  let at = 0
  for (let i = 0; i < 12; i++) {
    const seq = makeSequence(i === 0 ? 'Opening' : i === 11 ? 'Ending' : 'Episode ' + i, c.settings, 1, 1)
    c.sequences.push(seq)
    const ep = { ...c, activeSequenceId: seq.id },
      length = i === 0 || i === 11 ? 180 : 5400
    still(ep, i, 0, length)
    captions(seq, length === 180 ? 1 : 30, length, seq.name + ' • Scene')
    seq.captions!.tracks[0].languageCode = 'en'
    c = nest(c, seq.id, at)
    at += length
  }
  chapters(c, 12)
  await save(c)
  if (process.env.BARA_FULL53 === '1') {
    for (const [project, name, from, to] of [
      [a, 'Newssue_Economic_30min', 0, 54000],
      [b, 'Growth_Sample', 107820, 108000],
      [c, 'Episodes_Sample', 5490, 5670]
    ] as const) {
      await example(
        project.name,
        () => {},
        [[name, { width: 1920, height: 1080, fps: '30', speed: 'veryfast' }, to, [], from]],
        false,
        undefined,
        parent,
        { hardware: false }
      )
    }
  }
}, 14400000)
