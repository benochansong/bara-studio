import { options } from './engine'
import type { ProjectSettings } from './project'
export const full = (name: string) => options.parse({ name, quality: 'cq', crf: 18 })
const shapes: [string, number, number, number][] = [
  ['YouTube HD', 1280, 720, 30],
  ['YouTube Full HD', 1920, 1080, 30],
  ['YouTube Full HD 60', 1920, 1080, 60],
  ['YouTube QHD', 2560, 1440, 30],
  ['YouTube 4K', 3840, 2160, 30],
  ['YouTube 4K 60', 3840, 2160, 60],
  ['Cinematic Full HD', 1920, 1080, 24],
  ['YouTube Shorts', 1080, 1920, 30],
  ['Vertical 60', 1080, 1920, 60],
  ['Instagram Square', 1080, 1080, 30],
  ['Portrait', 1080, 1350, 30]
]
export function renderPresets(settings: ProjectSettings) {
  const r = settings.frameRate,
    base = full('BARA')
  const rows = new Map(
    shapes.map(([k, width, height, fps]) => [k, { ...base, width, height, fps: String(fps) }])
  )
  rows.set('Preview Draft', { ...base, width: 1280, height: 720, fps: '30', speed: 'ultrafast', crf: 26 })
  for (const key of ['Audio Master', 'Professional Audio Stems'])
    rows.set(
      key,
      options.parse({ name: 'BARA', format: 'wav', audio: 'pcm_s24le', channels: 2, sample: 48000 })
    )
  rows.set('High Quality Editing', {
    ...base,
    format: 'mov',
    video: 'prores_ks',
    pixel: 'yuv422p10le',
    quality: 'auto',
    audio: 'pcm_s24le'
  })
  rows.set('Web Optimized', { ...base, format: 'webm', video: 'libvpx-vp9', audio: 'libopus', crf: 28 })
  rows.set('match', {
    ...base,
    width: settings.width,
    height: settings.height,
    fps: r.den === 1 ? String(r.num) : r.num + '/' + r.den
  })
  rows.set('High Quality MP4', { ...rows.get('match')!, crf: 16 })
  return rows
}
