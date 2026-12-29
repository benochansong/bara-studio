import { type Project } from '../project'
import { evaluate } from '../research/evidence'
import { createStudy } from '../research/model'
import { plan } from '../research/directory'
import { claims } from '../script/review'
import { authorized } from '../stock/plan'
import { type Request } from './model'
export function researchPlan(p: Project, r: Request) {
  const study = createStudy(p.id, r.topic)
  study.language = r.language
  study.description = r.description.slice(0, 250)
  return plan(study)
}
export function evidence(p: Project) {
  const d = p.ai?.writer?.draft,
    studies = p.ai?.research?.studies ?? []
  if (!d) return []
  return d.chapters.flatMap((ch) =>
    ch.paragraphs.flatMap((a) =>
      a.sentences.flatMap((v) => {
        if (
          !v.sources.length &&
          !claims(v.text).length &&
          !/전망|연봉|시장 규모|통계|순위|salary|statistics|ranking/i.test(v.text)
        )
          return []
        const checks = studies.map((t) => evaluate(t, d, v))
        const status = checks.includes('conflict')
          ? 'Conflicting'
          : checks.includes('outdated')
            ? 'Outdated'
            : checks.includes('supported')
              ? 'Verified'
              : checks.includes('stale')
                ? 'Stale'
                : p.ai?.production?.creator?.request.sample
                  ? 'Sample Data'
                  : 'Unverified'
        return [{ id: v.id, text: v.text, sources: v.sources, status }]
      })
    )
  )
}
export function restrictions(p: Project, ids: Set<string>) {
  const licenses = new Map(p.ai?.stock?.records.map((m) => [m.media, m.license]))
  const images = new Map(p.ai?.images?.results.map((m) => [m.media, m.status]))
  return p.mediaAssets
    .filter((m) => {
      if (!ids.has(m.id)) return false
      const license = licenses.get(m.id),
        image = images.get(m.id)
      return (license ? !authorized(license) : m.source.type === 'stock') || (!!image && image !== 'Approved')
    })
    .map((m) => m.id)
}
