import { z } from 'zod'
import { run, useAI } from '../ai/state'
import { asRef } from '../../../shared/ai/models'
import { points, researchRequest } from '../../../shared/research/evidence'
import { valid, semantic, budget, type Hit } from '../../../shared/research/retrieve'
import { job, selected, get, set, patch, local } from './state'
export const models = () =>
  useAI
    .getState()
    .info.providers.flatMap((p) => p.models)
    .filter((m) => m.online)
const fresh = () => ({
  template: undefined,
  attachment: undefined,
  messages: undefined,
  policy: 'refresh' as const,
  options: { ...useAI.getState().draft.options, stream: false }
})
export function ask(mode: string, hits: Hit[]) {
  return job(async (check) => {
    const s = selected(),
      v = get()
    const m =
      models().find((x) => x.provider + '/' + x.model === v.model) ??
      models().find((x) => x.local && x.capabilities.includes('json') && x.capabilities.includes('summary'))
    if (!m) throw Error('model')
    if (!m.local && (local() || s.depth === 'Local' || !v.model)) throw Error('privacy')
    if (!hits.length || hits.some((h) => !valid(h, s, v.lib))) throw Error('missing')
    const p = run({
      ...fresh(),
      ...researchRequest(hits, mode + ' · ' + v.query, s.language),
      model: asRef(m)
    })
    set({ request: useAI.getState().current })
    const r = await p
    check()
    if (!r?.text || r.status !== 'completed') throw Error(r?.error ?? 'invalid')
    const values = points(r.text, hits, mode, m.model)
    patch({ answers: [...values, ...s.answers] })
    set({ tab: 'Analysis', usage: r.usage.total + ' tokens · USD ≈ ' + (r.usage.estimated ?? 0).toFixed(5) })
  })
}
const cache = new Map<string, number[]>()
export function vector(hits: Hit[], hybrid: boolean) {
  return job(async (check) => {
    const m = models().find((x) => x.local && x.provider === 'ollama' && x.capabilities.includes('embedding'))
    if (!m) throw Error('model')
    const version = m.model + '/' + (m.version ?? '')
    const embed = async (text: string) => {
      const key = version + ' ' + text
      if (m.version && cache.has(key)) return cache.get(key)!
      check()
      const p = run({
        ...fresh(),
        task: 'EMBEDDING',
        model: asRef(m),
        format: 'text',
        context: [],
        prompt: text,
        system: ''
      })
      set({ request: useAI.getState().current })
      const r = await p
      check()
      if (
        !r?.text ||
        r.status !== 'completed' ||
        models().find((x) => x.provider === 'ollama' && x.model === m.model)?.version !== m.version
      )
        throw Error('invalid')
      const out = z.array(z.number()).min(1).max(32768).parse(JSON.parse(r.text))
      if (cache.size >= 256) cache.clear()
      if (m.version) cache.set(key, out)
      return out
    }
    const sample = hits.slice(0, budget(selected()).calls - 1),
      q = await embed(get().query),
      vectors: number[][] = []
    for (const h of sample) {
      vectors.push(await embed(h.quote))
      set({ done: vectors.length })
    }
    const order = semantic(vectors, q, sample, version, version)
    set({ marks: (hybrid ? [...new Set([...order.slice(0, 4), ...sample])] : order).slice(0, 12) })
  })
}

export function planWithAI() {
  return job(async (check) => {
    const s = selected()
    if (!s.topic.trim()) throw Error('topic')
    const model = models().find((x) => x.local && x.capabilities.includes('chat'))
    if (!model) throw Error('model')
    const p = run({
      ...fresh(),
      task: 'CHAT',
      format: 'text',
      model: asRef(model),
      context: [],
      system:
        'Suggest six search queries only, three in Korean and three in English. Each on a new line. Include official statistics, sources and counterevidence. No answers or URLs.',
      prompt: [s.topic, s.description, s.country, s.types, s.keywords].filter(Boolean).join(' · ')
    })
    set({ request: useAI.getState().current })
    const r = await p
    check()
    if (!r?.text || r.status !== 'completed') throw Error(r?.error ?? 'invalid')
    const lines = r.text
      .split(/\r?\n/)
      .map((x) => x.replace(/^[-*\s0-9.)]+/, '').trim())
      .filter((x) => x && !/https?:|www\./i.test(x) && x.length < 500)
      .slice(0, 12)
    if (!lines.length) throw Error('invalid')
    patch({ queries: [...new Set([...s.queries.split('\n').filter(Boolean), ...lines])].join('\n') })
    set({ usage: r.usage.total + ' tokens · ' + model.model, query: lines[0] })
  })
}
