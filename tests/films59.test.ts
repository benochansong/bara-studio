import { test } from 'vitest'
import { createCanvas } from '@napi-rs/canvas'
import { join } from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { active, newProject, type Project } from '../src/shared/project'
import { upsert } from '../src/shared/animation/commands'
import { empty } from '../src/shared/animation/model'
import { inspectMedia } from '../src/main/media/analysis'
import { place } from '../src/renderer/src/timeline/factory'
import { captions } from './fixture53'
import { directory59, read59, produce } from './validate59'
async function card(p: Project, root: string, i: number, news = false) {
  const ctx = createCanvas(1920, 1080).getContext('2d')
  const color = ['#f47452', '#bb6bd9', '#248cce', '#008478', '#ed5477', '#6062cd'][i % 6]
  const circle = (x: number, y: number, r: number, c: string) => {
    ctx.fillStyle = c
    ctx.beginPath()
    ctx.arc(x, y, r, 0, 2 * Math.PI)
    ctx.fill()
  }
  if (!news) {
    ctx.fillStyle = ['#fff2c3', '#d8f6ea', '#c4e8ff'][i % 3]
    ctx.fillRect(0, 0, 1920, 1080)
    circle(1700, 100, 420, '#ffffff88')
    circle(250, 1090, 500, '#ffffff88')
    ctx.fillStyle = '#29324a'
    ctx.font = 'bold 52px Arial'
    ctx.fillText('KIDO    /    THE COUNTING GARDEN', 122, 152)
    ctx.font = 'bold 180px Arial'
    ctx.fillText(String(i + 1).padStart(2, '0'), 132, 425)
    for (let k = 0; k <= i; k++) {
      const x = 280 + 120 * (k % 6),
        y = 570 + 170 * Math.floor(k / 6)
      circle(x, y, 43, color)
      circle(x - 12, y - 14, 10, '#fff8')
    }
  }
  ctx.translate(news ? 1680 : 1380, news ? 170 : 510)
  ctx.scale(news ? 0.28 : 1, news ? 0.28 : 1)
  circle(-135, -152, 100, color)
  circle(135, -152, 100, color)
  circle(0, 110, 210, color)
  circle(0, 0, 250, color)
  circle(0, 12, 196, '#fff8e3')
  for (const x of [-78, 78]) {
    circle(x, -16, 27, '#213146')
    circle(x - 9, -25, 8, 'white')
    circle(x * 1.6, 44, 24, '#ffad98')
  }
  ctx.strokeStyle = '#213146'
  ctx.lineWidth = 14
  ctx.beginPath()
  ctx.arc(0, 38, 52, 0.28, Math.PI - 0.28)
  ctx.stroke()
  const f = join(root, 'Media', (news ? 'Presenter' : 'Garden') + i + '.png')
  await mkdir(join(root, 'Media'), { recursive: true })
  await writeFile(f, ctx.canvas.toBuffer('image/png'))
  const a = await inspectMedia(f)
  a.preview = 'supported'
  p.mediaAssets = [...p.mediaAssets, a]
  const s = active(p),
    t = s.tracks.find((t) => t.id === (news ? 'V3' : 'V1'))!
  const c = place(p, {
    video: t.id,
    audio: '',
    mode: 'videoOnly',
    start: news ? 0 : i * 450,
    seconds: news ? 900 : 15,
    payload: { kind: 'bara-media', projectId: p.id, assetIds: [a.id] }
  })[0]
  if (!news) {
    c.animation = empty()
    for (let j = 0; j < 16; j++) upsert(c.animation, 'rotation', Math.min(449, j * 30), j % 2 ? 0.85 : -0.85)
    c.transform.scaleX = c.transform.scaleY = 105
  }
  t.clips.push(c)
}
test('Kido counting exercises with a moving illustrated character', async () => {
  const root = directory59('Kido'),
    p = newProject('Kido'),
    s = active(p)
  captions(s, 12, 5400)
  s.captions!.tracks[0].languageCode = 'en'
  for (let i = 0; i < 12; i++) {
    await card(p, root, i)
    s.captions!.tracks[0].cues[i].text = 'Can you count ' + (i + 1) + (i === 0 ? ' seed?' : ' seeds?')
  }
  s.markers = Array.from({ length: 180 }, (_, i) => ({
    id: randomUUID(),
    name: 'Count ' + (i + 1),
    frame: i * 30
  }))
  await produce(root, 'Kido', p, 5400)
}, 10800000)
test('five chapters of a kinetic teaching model', async () => {
  const root = directory59('Mechanics'),
    p = read59('Studio57-FKKpUO/Kinetic'),
    s = active(p)
  const t = s.tracks[0],
    clip = t.clips[0]
  for (const a of s.tracks) if (a.kind === 'audio') a.clips = []
  p.mediaAssets = p.mediaAssets.filter((a) => a.type === 'video')
  const names = [
    '기어의 이가 만나는 곳을 살펴보세요',
    '입력 축의 회전 방향을 따라가 보세요',
    '중간 기어가 바꾸는 방향에 주목하세요',
    '두 끝의 기어를 비교하세요',
    '기어의 잇수와 회전 속도는 어떤 관계일까요?'
  ]
  captions(s, 5, 9000)
  names.forEach((name, i) => {
    s.captions!.tracks[0].cues[i].text = name
    if (i) t.clips.push({ ...structuredClone(clip), id: randomUUID(), startFrame: 1800 * i })
  })
  await produce(root, 'Mechanics', p, 9000)
}, 10800000)
test('economics charts with a presenter, simulated data', async () => {
  const root = directory59('Newssue'),
    p = read59('Phase53/Newssue_Economic_Test/Newssue_Economic_Test'),
    s = active(p)
  const t = s.tracks.find((t) => t.id === 'V4')!
  s.tracks[0].clips = []
  delete s.instances
  delete s.chapters
  p.sequences = [s]
  const v = s.tracks.find((t) => t.id === 'V1')!
  v.clips = t.clips.map((c, i) => ({
    ...c,
    trackId: 'V1',
    startFrame: i * 900,
    durationFrames: 900,
    sourceOutFrame: 900,
    sourceSeconds: { start: 0, end: 30 }
  }))
  t.clips = []
  await card(p, root, 2, true)
  captions(s, 30, 27000)
  const sectors = [
    '스마트 공장',
    '에너지 저장',
    '반도체',
    '교역로',
    '로봇',
    '식품',
    '물류',
    '데이터 센터',
    '신소재',
    '미래 직무'
  ]
  s.captions!.tracks[0].cues.forEach((c, i) => {
    c.text =
      sectors[Math.floor(i / 3)] +
      ' · ' +
      [
        '가상의 산업별 지표를 비교합니다.',
        '가장 높은 값과 낮은 값의 차이를 살펴보세요.',
        '강조된 항목은 평균보다 높을까요?'
      ][i % 3]
  })
  await produce(root, 'Newssue', p, 27000)
}, 10800000)
