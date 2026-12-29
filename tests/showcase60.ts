import { version } from '../package.json'
import { join, resolve } from 'node:path'
import { mkdir, readFile, writeFile, stat, copyFile } from 'node:fs/promises'
import { active, newProject, contentLength, type TimelineClip, type MediaAsset } from '../src/shared/project'
import { emptyBook, makeCue } from '../src/shared/subtitles/model'
import { upsert } from '../src/shared/animation/commands'
import { empty } from '../src/shared/animation/model'
import { preset } from '../src/shared/camera/presets'
import { makePlane } from '../src/shared/camera/model'
import { template } from '../src/shared/titles/templates'
import { titleClip } from '../src/shared/titles/plan'
import { freshGrade } from '../src/shared/color/model'
import { standard } from '../src/shared/transitions/registry'
import { cuts, place as dissolve } from '../src/shared/transitions/timing'
import { place } from '../src/renderer/src/timeline/factory'
import { inspectMedia } from '../src/main/media/analysis'
import { encode, decode, rebase } from '../src/main/services/files'
import type { ExampleId } from '../src/shared/starters'
import { graphic60, type Layer } from './art60'
import { run59 } from './validate59'

export async function make60(parent: string, name: ExampleId | 'Demo') {
  const root = join(parent, name),
    dir = join(root, 'Media')
  await mkdir(dir, { recursive: true })
  const p = newProject(name === 'Demo' ? 'BARA STUDIO 1.0 — Production Demo' : name),
    s = active(p),
    short = name === 'Shorts'
  if (short) Object.assign(p.settings, { width: 1080, height: 1920 })
  p.settings.background = '#0a1025'
  const assets = new Map<string, MediaAsset>()
  const media = async (layer: Layer | 'Gears' | 'Pulse') => {
    const old = assets.get(layer)
    if (old) return old
    const file = join(dir, layer + (layer === 'Gears' ? '.mp4' : layer === 'Pulse' ? '.wav' : '.png'))
    if (layer === 'Gears' || layer === 'Pulse') {
      const kinetic = decode(
        await readFile(resolve('test-output/Studio57-FKKpUO/Kinetic.barastudio'), 'utf8')
      )
      const src = kinetic.mediaAssets.find((a) => a.type === (layer === 'Gears' ? 'video' : 'audio'))!
      if (layer === 'Gears')
        run59('ffmpeg', [
          '-n',
          '-i',
          src.absolutePath,
          '-t',
          '30',
          '-map',
          '0:v',
          '-c:v',
          'copy',
          '-an',
          file
        ])
      else await copyFile(src.absolutePath, file, 1)
    } else await graphic60(file, layer, name === 'Demo')
    const a = await inspectMedia(file)
    a.preview = 'supported'
    if (layer === 'Gears')
      Object.assign(a.metadata, {
        duration: 30,
        width: 1920,
        height: 1080,
        frameRate: 30,
        hasAudio: false,
        codec: 'h264'
      })
    if (layer === 'Pulse')
      Object.assign(a.metadata, {
        duration: 60,
        sampleRate: 48000,
        channels: 2,
        hasAudio: true,
        codec: 'pcm_s16le'
      })
    a.modifiedAt = (await stat(file)).mtime.toISOString()
    assets.set(layer, a)
    p.mediaAssets = [...assets.values()]
    return a
  }
  const track = (id: string) => s.tracks.find((t) => t.id === id)!
  const clip = async (layer: Parameters<typeof media>[0], at: number, sec: number, t = 'V1') => {
    const a = await media(layer)
    const c = place(p, {
      payload: { kind: 'bara-media', projectId: p.id, assetIds: [a.id] },
      video: t,
      audio: t,
      mode: t.startsWith('A') ? 'audioOnly' : 'videoOnly',
      start: at * 30,
      seconds: sec
    })[0]
    c.durationFrames = c.sourceOutFrame = sec * 30
    if (c.sourceSeconds) c.sourceSeconds.end = sec
    track(t).clips.push(c)
    return c
  }
  function title(value: string, at: number, duration: number, style = 1) {
    const face = template(style, value, 30)
    if (short) face.size = 66
    const c = titleClip(face, 'V4', at * 30, duration * 30)
    track('V4').clips.push(c)
    return face
  }
  const cue = (value: string, start: number, end: number) => {
    s.captions ??= emptyBook(s)
    const t = s.captions.tracks[0]
    t.languageCode = short ? 'en' : 'ko'
    t.cues.push(makeCue(t.id, value, start * 30, end * 30))
  }
  const zoom = (c: TimelineClip, a = 100, b = 116) => {
    c.animation = empty()
    for (const k of ['scaleX', 'scaleY'] as const) {
      upsert(c.animation, k, 0, a)
      upsert(c.animation, k, c.durationFrames - 1, b)
    }
  }
  const turn = () => {
    s.transitions = cuts(s)
      .filter((v) => v.track.id === 'V1' && v.into && v.out)
      .map((v) => dissolve(p, v, standard(1, 30)))
  }
  const chart = async (id: string, start: number) => {
    const f = resolve('test-output/Data44', id, id + '.barastudio')
    const original = decode(await readFile(f, 'utf8'))
    const c = active(original).tracks.find((t) => t.id === 'V3')!.clips[0]
    c.startFrame = start * 30
    if (c.type !== 'text' || !c.text?.motionGraphic) throw Error('Chart unavailable')
    Object.assign(c.transform, { scaleX: 81, scaleY: 81, y: -80 })
    const motion = c.text.motionGraphic
    motion.projectId = p.id
    motion.sequenceId = s.id
    if (motion.visualization) motion.visualization.data.projectId = p.id
    track('V3').clips.push(c)
  }
  async function travel(start: number, duration: number) {
    const c = await clip('Dawn', start, duration)
    const sky = c.assetId!,
      a = await media('Air'),
      b = await media('Ridges')
    c.camera = preset(30, c.durationFrames, p.settings, 30, 'flight', 'normal')
    c.camera.layers = [
      makePlane(a.id, 'Balloon', 0.54),
      makePlane(b.id, 'Hills', 1),
      makePlane(sky, 'Sky', 1.85)
    ]
    c.camera.quality = false
    const grade = freshGrade(c.id)
    grade.basic.saturation = 115
    c.grades = [grade]
  }
  async function news(at: number) {
    await chart('Data_BarChart', at)
    await chart('Data_NumberCounter', at + 10)
    cue('가상 데이터를 사용한 그래픽 예제입니다', at, at + 20)
  }
  async function gears(start: number, duration: number) {
    // Leave the existing lower third in the source clear of the new captions.
    const scene = await clip('Gears', start, duration)
    Object.assign(scene.transform, { scaleX: 80, scaleY: 80, y: -81 })
    title('동력 전달  /  Gear train', start, 4, 41)
    track('V4').clips.at(-1)!.transform.y = -560
    cue('입력 기어와 출력 기어의 방향을 비교하세요', start + 5, start + 11)
    cue('중간 기어가 회전 방향을 바꿉니다', start + 12, start + 18)
  }
  switch (name) {
    case 'Welcome':
      zoom(await clip('Studio', 0, 7))
      title('BARA STUDIO', 0, 7, 2)
      zoom(await clip('Day', 7, 8), 115, 100)
      title('Your first cut', 7, 8, 3)
      turn()
      break
    case 'News':
      await clip('Studio', 0, 10)
      title('DATA  /  NEWS', 0, 5, 21)
      title('경제 브리핑', 5, 5, 41)
      await news(10)
      break
    case 'Cinematic':
      await travel(0, 30)
      title('Across the ridge', 0, 6, 7)
      break
    case 'Education':
      zoom(await clip('Study', 0, 30), 100, 104)
      title('01    /    중심별', 0, 6, 41)
      title('02    /    공전', 10, 6, 41)
      title('03    /    궤도', 20, 6, 41)
      cue('노란색 중심별을 찾아보세요', 4, 9)
      cue('행성은 중심별 주위를 돕니다', 14, 19)
      cue('선은 각각의 궤도를 나타냅니다', 24, 30)
      break
    case 'Studio3D':
      await gears(0, 30)
      break
    case 'Shorts':
      for (const [i, k] of (['Dawn', 'Day', 'Night'] as const).entries()) {
        zoom(await clip(k, i * 5, 5), 320, 345)
        const header = ['DAWN', 'DAY', 'DUSK'][i]
        title(header, i * 5, 5, 11)
        cue(['First light', 'Up in the sky', 'After sunset'][i], i * 5, (i + 1) * 5)
      }
      turn()
      break
    case 'Demo': {
      zoom(await clip('Studio', 0, 10))
      title('BARA STUDIO', 0, 10, 2)
      cue('Production Demo  /  1.0  ·  ' + version, 2, 9)
      zoom(await clip('Day', 10, 10))
      zoom(await clip('Night', 20, 10), 118, 100)
      turn()
      await clip('Studio', 30, 20)
      title('한 장면의 시작', 30, 10, 5)
      title('From a single frame', 40, 10, 3)
      await news(50)
      await clip('Studio', 70, 20)
      for (let i = 0; i < 3; i++) {
        const f = title(['03     편집', '02     사운드', '01     연출'][i], 70 + i * 5, 5, 32)
        f.design.graphic.accent = ['#98b6ff', '#75e9cb', '#ffd982'][i]
      }
      const n = title('프레임', 85, 5, 24)
      if (n.design.counter) n.design.counter.to = '5400'
      await travel(90, 20)
      await clip('Night', 110, 20)
      const dots = await clip('Clear', 110, 20, 'V2')
      zoom(dots, 86, 124)
      const grade = freshGrade(dots.id)
      grade.basic.saturation = 45
      grade.mask = {
        kind: 'ellipse',
        operation: 'blur',
        w: 0.35,
        h: 0.5,
        x: 0.5,
        y: 0.5,
        invert: true,
        feather: 0.12,
        opacity: 1,
        reviewed: true
      }
      dots.grades = [grade]
      title('마스크   /   Color & alpha', 111, 6, 41)
      await gears(130, 20)
      await clip('Studio', 150, 20)
      await clip('Pulse', 150, 20, 'A1')
      for (const t of [155, 165]) {
        cue('동기 신호   /   SYNC   ' + t + ' s', t, t + 2)
        title('●', t, 1, 2)
      }
      await clip('Night', 170, 10)
      title('BARA STUDIO', 170, 10, 1)
      cue('편집에서 완성까지   /   Final cut', 171, 179)
      break
    }
  }
  const n = contentLength(s)
  if (n !== (name === 'Demo' ? 5400 : name === 'Welcome' || short ? 450 : 900))
    throw Error('duration ' + name + ' ' + n)
  const file = join(root, name + '.barastudio')
  const data = encode(rebase(p, file))
  decode(data)
  await writeFile(file, data, { flag: 'wx' })
  return { p, file, n, root }
}
