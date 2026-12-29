import type { Book, Quality } from './model'
export type ProductionDeliverables = {
  projectId: string
  sourceRevision: string
  longFormVideo?: string
  previewVideo?: string
  shortsVideos: string[]
  thumbnailDocuments: string[]
  thumbnailVariants: {
    id: string
    sequenceId: string
    title: string
    variant: string
    sourceFrame?: number
  }[]
  selectedThumbnail?: string
  shortsCovers: string[]
  script: string
  narration?: string
  subtitleFiles: string[]
  sourceReferences: string[]
  publishingMetadata: { title: string; channel: string }
  qualityReports: Quality[]
  exportReports: string[]
  warnings: string[]
  unresolvedIssues: string[]
}
export function delivery(
  b: Book,
  reports: { id: string; quality: Quality; file: string }[],
  errors: string[]
): ProductionDeliverables[] {
  const docs = b.documents.filter((d) => reports.some((r) => r.id === d.id))
  return Array.from(new Set(docs.map((d) => d.source.projectId))).map((projectId) => {
    const list = docs.filter((d) => d.source.projectId === projectId),
      src = list[0].source,
      rows = reports.filter((r) => list.some((d) => d.id === r.id))
    return {
      projectId,
      sourceRevision: src.revision,
      longFormVideo: list.find((d) => !d.source.short)?.source.video || undefined,
      shortsVideos: [
        ...new Set(
          list
            .filter((d) => d.source.short)
            .map((d) => d.source.video)
            .filter(Boolean)
        )
      ],
      thumbnailDocuments: list.map((d) => d.id),
      thumbnailVariants: list.map((d) => ({
        id: d.id,
        sequenceId: d.source.sequenceId,
        title: d.source.title,
        variant: d.variant,
        sourceFrame: d.sourceFrame
      })),
      selectedThumbnail: list.find((d) => d.id === b.active)?.id,
      shortsCovers: list.filter((d) => d.source.short).map((d) => d.id),
      script: src.script,
      subtitleFiles: [],
      sourceReferences: [...new Set(list.flatMap((d) => d.source.references))],
      publishingMetadata: { title: src.title, channel: src.channel },
      qualityReports: rows.map((r) => r.quality),
      exportReports: rows.map((r) => r.file),
      warnings: [...new Set(rows.flatMap((r) => r.quality.findings.map((f) => f.code)))],
      unresolvedIssues: [...errors, ...new Set(rows.flatMap((r) => r.quality.notChecked))]
    }
  })
}
