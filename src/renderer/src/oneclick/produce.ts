import { type Project } from '../../../shared/project'
import { outputKey } from '../../../shared/production/pipeline'
import { request, type Request } from '../../../shared/oneclick/model'
import { assemble } from '../../../shared/oneclick/assemble'
import { ranked, type Services } from '../../../shared/oneclick/rank'
import { existing } from '../../../shared/oneclick/finish'
import { ready } from '../../../shared/oneclick/plan'
import { post } from './post'
export async function produce(p: Project, input: Request, svc: Services) {
  const r = request.parse(input),
    key = outputKey(p),
    start = Date.now()
  if (r.sourceId && r.sourceId !== p.id) throw Error('stale')
  if (r.productionMode === 'Planning') throw Error('plan')
  const errors = ready(r, p, svc.offline)
  if (errors.length) throw Error(errors[0])
  if (r.inputType === 'Existing') return post(existing(p, r), r, key, start, svc.offline)
  if (r.inputType === 'Ranking') return post(await ranked(p, r, svc), r, key, start, svc.offline)
  const out = await assemble(p, r, svc)
  return post(out.p, r, key, start, svc.offline, out.shots)
}
