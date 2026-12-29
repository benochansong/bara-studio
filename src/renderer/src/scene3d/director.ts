import { context } from '../../../shared/director/context'
import { plan } from '../../../shared/director/plan'
import { pathCamera } from '../../../shared/scene3d/motion'
import type { Edit, Shot } from '../../../shared/scene3d/model'
import type { Project } from '../../../shared/project'
import type { Stage } from './stage'
import { Vector3 } from 'three'
export const programs = [
  'Physics Simulation',
  'Architecture Visualization',
  'Industrial Education',
  'Mechanical Explanation',
  'Automotive Simulation',
  'Space Documentary',
  'Scientific Visualization',
  'Product Showcase',
  'City Flythrough',
  'Construction Process',
  'Educational Animation',
  'Engineering Visualization',
  'Scale Comparison',
  'Before and After',
  'Cinematic Storytelling'
]
export const programsKo = [
  '물리 시뮬레이션',
  '건축 시각화',
  '산업 설비 교육',
  '기계 작동 원리',
  '자동차 시뮬레이션',
  '우주 다큐멘터리',
  '과학 시각화',
  '제품 소개',
  '도시 항공 영상',
  '건축 시공 과정',
  '교육용 애니메이션',
  '공학 시각화',
  '크기 비교',
  '변화 과정 비교',
  '시네마틱 스토리텔링'
]
const plans = [
  [13, 10, 24, 28],
  [4, 21, 6, 7],
  [13, 22, 24, 23],
  [2, 19, 28, 23],
  [4, 10, 15, 11],
  [26, 25, 24, 27],
  [24, 14, 19, 2],
  [13, 20, 15, 28],
  [4, 5, 27, 18],
  [14, 6, 2, 21],
  [12, 19, 24, 2],
  [13, 23, 24, 19],
  [14, 26, 1, 13],
  [13, 19, 13, 19],
  [13, 5, 16, 17]
]
export function recommend(p: Project, stage: Stage, e: Edit, style: number, id: string) {
  const { w, b } = stage,
    s = b.scene
  const x = context(p),
    v = p.ai?.director?.versions.at(-1)
  const d = v ? plan(x, v) : undefined
  const target = w.map.get(id) ?? w.map.get(s.simulationCaches[0]?.target ?? s.animations[0]?.target)
  const name = [...w.map].find(([, o]) => o === target)?.[0]
  const r = w.radius,
    sequence = [
      ...plans[style],
      ...(target ? [11] : []),
      ...(s.simulationCaches.length ? [24] : []),
      29
    ].slice(0, Math.min(s.endFrame, 8))
  const shots: Shot[] = []
  const cameras = sequence.map((index, i) => {
    const start = Math.floor((i * s.endFrame) / sequence.length),
      end = Math.floor(((i + 1) * s.endFrame) / sequence.length)
    const track = i > 0 && i !== sequence.length - 1 && target
    const cam = pathCamera(
      index,
      track ? track.getWorldPosition(new Vector3()).toArray() : w.center.toArray(),
      track ? r * 0.55 : r,
      start,
      end - start,
      'C' + (i + 1),
      track ? name : undefined
    )
    const text = x.rows[i]?.script ?? ''
    shots.push({
      id: crypto.randomUUID(),
      name: cam.name,
      start,
      cameraId: cam.id,
      transition: i ? Math.min(10, Math.floor((end - start) / 6)) : 0,
      subtitle: '',
      notes: [d?.version.name, x.rows[i]?.chapterName, track ? target.name : '']
        .filter(Boolean)
        .join(' / ')
        .slice(0, 900),
      narration: text.slice(0, 960)
    })
    return cam
  })
  return { ...e, plan: programs[style], cameras: [...e.cameras, ...cameras], shots }
}
