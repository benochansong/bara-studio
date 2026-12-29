import type { MediaAsset, Project } from '../project'

export const origins = [
  'User Imported Footage',
  'User Imported Image',
  'AI Generated Image',
  'AI Edited Image',
  'Stock Video',
  'Stock Image',
  'Motion Graphic',
  '3D Simulation',
  'Document Reference',
  'Missing Asset'
] as const
const kr = [
  '사용자 촬영·가져온 영상',
  '가져온 이미지',
  'AI 생성 이미지',
  'AI 편집 이미지',
  '스톡 영상',
  '스톡 이미지',
  '모션 그래픽',
  '3D 시뮬레이션',
  '참고 문서',
  '누락된 미디어'
]
export type Origin = (typeof origins)[number]
export function originLabel(k: Origin, ko: boolean) {
  return ko ? kr[origins.indexOf(k)] : k
}

export function traceMedia(
  p: Project,
  id: string,
  offline: readonly string[] = [],
  seen = new Set<string>()
): { kind: Origin; link?: string; job?: string } {
  const file: MediaAsset | undefined = p.mediaAssets.find((m) => m.id === id)
  if (!file || offline.includes(id) || seen.has(id)) return { kind: 'Missing Asset' }
  seen.add(id)
  const lib = p.ai?.images,
    r = lib?.results.find((r) => r.media === id),
    j = lib?.jobs.find((j) => j.id === r?.job)
  if (j) {
    const prior = j.ref && p.mediaAssets.find((a) => a.id === j.ref)
    const kind: Origin =
      j.settings.provider === 'Resize'
        ? prior && seen.size < 64
          ? traceMedia(p, j.ref, [], seen).kind
          : 'Missing Asset'
        : j.ref
          ? 'AI Edited Image'
          : 'AI Generated Image'
    return { kind, link: j.ref || undefined, job: j.id }
  }
  const src = file.source
  if (src.type === 'aiGenerated' && file.type === 'image') return { kind: 'AI Generated Image' }
  if (src.type === 'stock') return { kind: file.type === 'image' ? 'Stock Image' : 'Stock Video' }
  if (src.role) return { kind: src.role }
  return { kind: file.type === 'image' ? 'User Imported Image' : 'User Imported Footage' }
}
