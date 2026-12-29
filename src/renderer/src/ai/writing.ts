import { create } from 'zustand'
import { active } from '../../../shared/project'
import { useProjectStore as project, modify } from '../stores/editor'
import { groups, assemble } from '../../../shared/ai/long'
import type { Result } from '../../../shared/ai/ipc'
import { openAI, useAI, set, run, update, stale, prepare } from './state'
export const actions =
  'Suggest topics|Title options|Opening|Main draft|Closing|Rewrite naturally|Simplify|Shorten|Expand|Remove repetition|Summarize|Chapter titles|Keywords|Proofread|Translate into English|Translate into Korean|Suggest scenes|Search terms|Outline|Improve flow|Professional tone|Review terminology|Suggest line breaks'.split(
    '|'
  )
export const actionsKo =
  '주제 추천|제목 후보|도입부|본문 초안|마무리|자연스럽게 다듬기|쉽게 풀기|줄이기|늘리기|중복 정리|요약|챕터 제목|키워드|맞춤법 검토|영어 번역|한국어 번역|장면 분석|검색어 제안|영상 기획|흐름 개선|전문적인 문체|용어 검토|줄바꿈 제안'.split(
    '|'
  )
export const instructions =
  'Preserve names, figures, units and supplied sources. Mark unverified claims. Use short natural narration. Explain jargon. Avoid emoji and repetition. Output only the requested content.'
const empty = () => ({
  text: '',
  action: 5,
  fields: ['', '', '', '', '', '', ''],
  origin: undefined as { raw: string; start: number; end: number; revision: number } | undefined,
  running: false,
  results: new Map<string, Result>(),
  progress: ''
})
export const useWriting = create(empty)
export const write = useWriting.setState
project.subscribe((a, b) => {
  if (a.history.sessionId !== b.history.sessionId) write(empty())
})
export function quick(box: HTMLTextAreaElement, action: number, original = false) {
  const raw = box.value,
    selected = box.selectionStart !== box.selectionEnd,
    start = selected ? box.selectionStart : 0,
    end = selected ? box.selectionEnd : raw.length
  write({
    ...empty(),
    action,
    text: raw.slice(start, end),
    origin: original ? { raw, start, end, revision: project.getState().revision } : undefined
  })
  set({ current: '', compare: '' })
  openAI('assistant')
}
export function insert(mode: number, value: string) {
  const { origin } = useWriting.getState(),
    s = project.getState(),
    seq = active(s.project),
    n = seq.narration
  if (!n || !origin || n.original !== origin.raw || origin.revision !== s.revision) {
    set({ error: 'stale' })
    return
  }
  const { raw, start, end } = origin
  const original =
    mode === 0
      ? raw.slice(0, start) + value + raw.slice(end)
      : mode === 1
        ? raw.slice(0, end) + '\n' + value + raw.slice(end)
        : raw + '\n' + value
  if (
    modify(
      (p) => ({
        sequences: p.sequences.map((x) =>
          x === seq ? { ...x, narration: { ...n, original, pendingSplit: true } } : x
        )
      }),
      { type: 'ai', label: 'aiScript' }
    )
  )
    write({ origin: undefined })
}
export async function processLong(prompt: string) {
  const { text, results } = useWriting.getState(),
    s = useAI.getState(),
    src = prepare(s.draft)
  const key = JSON.stringify([text, prompt, src.model, src.options, src.sourceRevision])
  const sections = groups(
    text,
    Math.min(10000, src.options.contextLimit - src.options.maxOutputTokens - 1400)
  )
  if (!sections.length) throw Error('invalid')
  const done = new Map<string, Result>()
  write({ running: true })
  try {
    for (const [i, x] of sections.entries()) {
      const id = key + x.id
      write({ progress: i + 1 + ' / ' + sections.length })
      if (stale(src) || !useWriting.getState().running) return
      const result =
        results.get(id) ??
        (await run({
          task: 'SCRIPT_REWRITE',
          prompt: prompt + '\nPart ' + (i + 1) + '/' + sections.length + '\n' + x.text,
          context: i
            ? [
                {
                  label: 'Prior paragraph ending for continuity',
                  text: sections[i - 1].text.slice(-150),
                  important: true
                }
              ]
            : [],
          format: 'text',
          system: instructions
        }))
      if (!result || result.status !== 'completed' || stale(src)) return
      results.set(id, result)
      done.set(x.id, result)
    }
    const full = assemble(sections, done)
    const last = done.get(sections.at(-1)!.id)!
    update(last.id, () => ({ text: full }))
    set({ current: last.id, compare: text })
  } finally {
    write({ running: false })
  }
}
