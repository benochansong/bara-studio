import type { ExampleId } from '../../../shared/starters'
export const samples = [
  ['Welcome', 'Welcome to BARA STUDIO', 'BARA STUDIO 시작하기', 15],
  ['News', 'News Graphics', '뉴스 그래픽', 30],
  ['Cinematic', 'Cinematic Motion', '시네마틱 모션', 30],
  ['Education', 'Educational Video', '교육 영상', 30],
  ['Studio3D', '3D Studio', '3D 스튜디오', 30],
  ['Shorts', 'YouTube Shorts', '유튜브 쇼츠', 15]
] as const satisfies readonly [ExampleId, string, string, number][]
