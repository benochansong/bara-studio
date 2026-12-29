import { modelLanguage } from '../../../shared/i18n/model'
import { run, useAI } from '../ai/state'
import { asRef, same } from '../../../shared/ai/models'
import { estimateCost } from '../../../shared/ai/cloud'
import { choices, alternatives, fill, plan, type Ask } from '../../../shared/script/generate'
import {
  change,
  checkpoint,
  rewrite,
  commands,
  resetChapter,
  targets,
  type Scope
} from '../../../shared/script/revise'
import { type Doc, uid } from '../../../shared/script/model'
import { count, complete, protectedText } from '../../../shared/script/chapters'
import { book, ui, current, useWriter, models, persist } from './session'
export type Action =
  'quick' | 'outline' | 'resume' | 'ideas' | 'titles' | 'hooks' | 'again' | (typeof commands)[number]
export function scope(d: Doc): Scope {
  const { checked, chapter, paragraph, sentence } = useWriter.getState()
  return checked.length
    ? { chapters: checked }
    : {
        chapters: chapter ? [chapter] : d.chapters.map((c) => c.id),
        paragraph: paragraph || undefined,
        sentence: sentence || undefined
      }
}
export function budget(d: Doc, action: Action, n: number) {
  const s = d.settings
  const model = s.model ? models().find((m) => same(m, s.model)) : models().find((m) => m.local)
  const info = useAI.getState().info
  const price = info.settings.cloud
    .find((e) => e.id === model?.provider)
    ?.profiles.find((p) => p.model === model?.model)?.pricing
  const fixed = d.chapters.reduce(
    (a, c) => a + (c.locked ? 0 : Math.max(0, c.parts - c.paragraphs.length)),
    0
  )
  const total =
    action === 'quick'
      ? Math.ceil(s.target / 64) + count(s) + Math.ceil(count(s) / 5) + 11
      : action === 'resume'
        ? fixed
        : action === 'outline'
          ? Math.ceil(count(s) / 5)
          : action === 'again'
            ? Math.ceil((d.chapters.find((c) => c.id === useWriter.getState().chapter)?.target ?? 0) / 64)
            : action === 'ideas'
              ? Math.ceil(n / 3)
              : action === 'titles' || action === 'hooks'
                ? Math.ceil(n / 5) + 2
                : d.chapters.reduce((a, c) => a + targets(c, scope(d)).length, 0)
  const { maxOutputTokens, contextLimit } = useAI.getState().draft.options
  return {
    total,
    model,
    cost: model?.local ? 0 : price ? estimateCost(price, contextLimit, maxOutputTokens) * total : undefined
  }
}
export async function produce(action: Action, l: (en: string, ko: string) => string, n = 5) {
  const state = useWriter.getState()
  if (state.busy) return
  let b = book(),
    d = b.draft
  const { model, cost, total } = budget(d, action, n)
  const s = d.settings,
    selection = scope(d)
  if (!model || modelLanguage(model.languages, s.language) === 'unsupported') throw Error('model')
  if (!s.topic.trim() && action !== 'ideas') throw Error('topic')
  if (!total) throw Error('locked')
  if (
    !model.local &&
    (cost === undefined ||
      !window.confirm(
        l('Estimated maximum requests / full context USD', '최대 예상 요청 수 / 전체 문맥 USD') +
          ' · ' +
          total +
          ' / ' +
          cost.toFixed(4)
      ))
  ) {
    if (cost === undefined) throw Error('budget')
    return
  }
  const overwrite = (action === 'quick' || action === 'outline') && d.chapters.length
  if (overwrite) {
    if (d.chapters.some((c) => protectedText(c) || c.fixed)) throw Error('locked')
    if (
      !window.confirm(
        l(
          'Save a version and replace the outline and draft?',
          '현재 버전을 보관하고 구성안과 초안을 교체할까요?'
        )
      )
    )
      return
    b = checkpoint(b, l('Before regeneration', '재생성 전'))
  }
  const key = uid(),
    session = current().history.sessionId
  let revision = current().revision
  ui({ busy: key, error: '', status: '', done: 0, total, request: '', cost: 0, tokens: 0, cancel: false })
  function check() {
    if (current().history.sessionId !== session || revision !== current().revision) throw Error('stale')
    if (useWriter.getState().cancel) throw Error('cancelled')
  }
  const options = useAI.getState().draft.options
  const ask: Ask = async (request) => {
    check()
    if (useWriter.getState().done >= total) throw Error('budget')
    const result = run({
      ...request,
      options: {
        ...options,
        language: action === 'Translate' ? (s.language === 'ko' ? 'en' : 'ko') : s.language,
        stream: options.stream && model!.capabilities.includes('stream')
      },
      model: asRef(model!),
      template: undefined,
      policy: 'refresh',
      attachment: undefined,
      messages: undefined
    })
    ui({ request: useAI.getState().current })
    const r = await result
    check()
    ui((v) => ({
      request: '',
      done: v.done + 1,
      tokens: v.tokens + (r?.usage.total ?? 0),
      cost: v.cost + (r?.usage.estimated ?? 0)
    }))
    if (!r || r.status !== 'completed' || !r.text)
      throw Error(r?.error || useAI.getState().error || 'invalid')
    return r.text
  }
  const save = (v: Doc) => {
    check()
    d = change(b.draft, { ...v, settings: { ...v.settings, model: asRef(model) } })
    b = { ...b, draft: d }
    persist(b, key)
    revision = current().revision
  }
  try {
    if (action === 'ideas') {
      for (let i = 0; i < n; i += 3) {
        const out = await choices(s, 'ideas', Math.min(3, n - i), ask)
        const known = new Set(b.ideas.map((x) => x.topic.trim().toLowerCase()))
        const ideas = out.flatMap((x) => {
          if (
            typeof x === 'string' ||
            known.has(x.topic.trim().toLowerCase()) ||
            s.previous.includes(x.topic)
          )
            return []
          known.add(x.topic.trim().toLowerCase())
          return [{ ...x, favorite: false }]
        })
        b = { ...b, ideas: [...ideas.slice(0, Math.min(3, n - i)), ...b.ideas] }
        save(d)
      }
      ui({ panel: 'candidates' })
    } else if (action === 'titles' || action === 'hooks') {
      save({ ...d, [action]: await alternatives(s, action, n, ask) })
      ui({ panel: 'candidates' })
    } else if (action === 'again' || commands.some((x) => x === action)) {
      const proposed =
        action === 'again'
          ? await fill(resetChapter(d, state.chapter), ask, () => {}, state.chapter)
          : await rewrite(d, selection, action as (typeof commands)[number], ask)
      check()
      ui({ pending: { doc: proposed, base: revision }, panel: 'versions' })
    } else {
      if (action === 'quick') {
        save({ ...d, titles: await alternatives(s, 'titles', 5, ask) })
        save({ ...d, hooks: await alternatives(s, 'hooks', 3, ask) })
      }
      if (action !== 'resume') save(await plan(d, ask))
      ui({ panel: 'editor', chapter: '', checked: [], sentence: '', paragraph: '' })
      if (action !== 'outline') {
        await fill(d, ask, save)
        if (!complete(d)) throw Error('incomplete')
        persist(checkpoint(b, l('Generated draft', '생성한 초안'), 'AI'), key)
      }
    }
  } finally {
    if (useWriter.getState().busy === key) ui({ busy: '', request: '' })
  }
}
