import { ui55 } from '../i18n/labels'
import { useEffect, useState, useRef } from 'react'
import { type Draft, type Segment, getSpeaker, type Take } from '../../../shared/tts/model'
import { defaults, type Entry, type Config, type Reading } from '../../../shared/korean/model'
import { applyPronunciationPlan, type PronunciationPlan } from '../../../shared/korean/plan'
import { names, english, koreanProfile } from '../../../shared/korean/prosody'
import { analyze, directions } from '../../../shared/korean/analyze'
import { DictionaryIndex } from '../../../shared/korean/dictionary'
import { request } from '../../../shared/tts/script'
import { digest } from '../../../shared/duck/model'
import { useLabel } from '../components/engine/state'
import { send } from '../tts/jobs'
import { Player } from '../tts/Player'
import { Dictionary } from './Dictionary'
import { Results } from './Results'
import './ko.css'
const labels: Record<string, string> = {
  Counter: '수량',
  automatic: '자동',
  auto: '자동',
  sino: '한자어',
  native: '고유어',
  digits: '한 자리씩',
  keep: '원문',
  Version: '버전',
  InvalidDate: '날짜 확인',
  Timecode: '타임코드',
  Product: '제품',
  Time: '시각',
  Date: '날짜',
  Number: '숫자',
  Currency: '통화',
  Unit: '단위',
  Range: '범위',
  Percentage: '퍼센트',
  Formula: '수식',
  Industry: '산업',
  Technology: '기술',
  Finance: '경제',
  Brand: '브랜드',
  Symbol: '기호',
  English: '영어',
  Email: '이메일',
  Protected: '보호',
  Custom: '사용자',
  Text: '원문',
  manual: '직접 지정',
  project: '프로젝트',
  global: '전역',
  sentence: '문장',
  voice: '화자',
  statement: '평서문',
  exclamation: '감탄문',
  question: '의문문',
  ranking: '순위',
  quote: '인용',
  comparison: '비교',
  list: '열거',
  info: '안내',
  listen: '청취 필요',
  review: '검토 필요',
  error: '오류',
  warning: '주의',
  value: '수치',
  pause: '휴식',
  number: '숫자',
  mapping: '원문 연결',
  length: '길이'
}
type Props = {
  projectId: string
  d: Draft
  s: Segment
  edit: (d: Draft, key?: string) => void
  select: (i: number) => void
  price?: number
}
export function Panel(p: Props) {
  const l = useLabel(),
    [show, toggle] = useState(false)
  return (
    <div className="ko-pane">
      <button type="button" data-testid="ko-open" aria-pressed={show} onClick={() => toggle(!show)}>
        한 · {l(...ui55.korean.uiKoreanPronunciation)}
      </button>
      {show && <Inspect {...p} />}
    </div>
  )
}
function Inspect({ projectId, d, s, edit, select, price }: Props) {
  const l = useLabel(),
    ko = l('en', 'ko') === 'ko',
    speaker = getSpeaker(d, s)
  const [global, save] = useState<Entry[]>([]),
    [plan, review] = useState<PronunciationPlan>(),
    [baseline, remember] = useState<Entry[]>(),
    [index, pick] = useState(0),
    [dict, show] = useState(false),
    [message, msg] = useState(''),
    [loading, wait] = useState(false),
    [takes, play] = useState<Take[]>([]),
    [custom, type] = useState(''),
    worker = useRef<Worker | null>(null)
  const label = (v: string) =>
    ko ? v.replace(/[a-zA-Z]+/g, (k) => labels[k] ?? k) : v.replace(/[:@]/g, ' · ')
  const cfg = d.korean ?? defaults(),
    o = cfg.options
  useEffect(() => {
    void send({ op: 'getDictionary' })
      .then((r) => save(r.entries ?? []))
      .catch(() => msg(l(...ui55.korean.uiDictionaryUnavailable)))
    return () => worker.current?.terminate()
  }, [])
  useEffect(() => {
    pick(0)
    type('')
    play([])
  }, [s.id])
  function set(c: Config) {
    review(undefined)
    edit({ ...d, korean: c })
  }
  const analyzed = plan?.rows.find((x) => x.id === s.id)?.reading
  const r = analyzed ?? (s.reading?.original === s.text ? s.reading : undefined)
  const token = r?.tokens[index]
  const run = async (f: () => Promise<void>) => {
    msg('')
    wait(true)
    try {
      await f()
    } catch {
      msg(l(...ui55.korean.uiReviewTheScriptAndDictionaryAgain))
    } finally {
      wait(false)
    }
  }
  const preview = (all: boolean, previous?: Entry[]) => {
    worker.current?.terminate()
    const w = (worker.current = new Worker(new URL('./analysis.worker.ts', import.meta.url), {
      type: 'module'
    }))
    wait(true)
    msg('')
    pick(0)
    type('')
    const done = () => {
      w.terminate()
      wait(false)
    }
    w.onmessage = (e) => {
      done()
      if (!e.data.plan) msg(l(...ui55.common.uiAnalysisFailed))
      else review(e.data.plan)
    }
    w.onerror = () => {
      done()
      msg(l(...ui55.korean.uiWorkerUnavailable))
    }
    w.postMessage([projectId, d, cfg, global, all ? undefined : [s.id], previous])
  }
  function change(reading: Reading, key?: string) {
    review(undefined)
    const updated = { ...s, spoken: undefined, reading, reviewed: false }
    edit({ ...d, korean: cfg, segments: d.segments.map((a) => (a.id === s.id ? updated : a)) }, key)
  }
  function patch(value: string, before?: number, after?: number, emphasize = false) {
    if (!token || !r || !value.trim()) return
    const updated = {
      ...token,
      emphasis: emphasize || (before === undefined && after === undefined && token.emphasis) || undefined,
      rule: 'manual',
      locked: true,
      spoken: value,
      before: before ?? token.before,
      after: after ?? token.after
    }
    const next = analyze(s.text, o, new DictionaryIndex([...cfg.entries, ...global]), s.id, s.speaker, {
      ...r,
      tokens: r.tokens.with(index, updated)
    })
    if (next.flags.some((f) => f.startsWith('error:'))) {
      msg(l(...ui55.korean.uiCheckNumericValueAndUnits))
      return
    }
    change(next)
    type('')
  }
  const listen = (texts: string[]) =>
    run(async () => {
      const list: Take[] = []
      for (const spoken of texts) {
        const input = { ...request(d, s), spoken, cacheSalt: digest(['preview-ko', spoken]) }
        const result = await send({ op: 'generate', input, preview: true, force: false, ko })
        if (result.take) list.push(result.take)
      }
      play(list)
    })
  const spoken = r && directions(r, o, speaker.settings.provider !== 'piper')
  return (
    <fieldset disabled={loading} className="k-inspect">
      <div className="v-line">
        <button data-testid="ko-analyze" onClick={() => preview(false)}>
          {l(...ui55.korean.uiAnalyzeSentence)}
        </button>
        <button data-testid="ko-all" onClick={() => preview(true)}>
          {l(...ui55.common.uiAnalyzeAll)}
        </button>
        {baseline && (
          <button data-testid="ko-changed" onClick={() => preview(true, baseline)}>
            {l(...ui55.korean.uiAnalyzeDictionaryChanges)}
          </button>
        )}
        <button data-testid="ko-dict" onClick={() => show(!dict)}>
          {l(...ui55.korean.uiDictionary2)}
        </button>
        <button
          onClick={() => {
            review(undefined)
            edit({
              ...d,
              segments: d.segments.map((a) => (a === s ? { ...a, reading: undefined, spoken: undefined } : a))
            })
          }}
        >
          {l(...ui55.korean.uiResetSentence)}
        </button>
      </div>
      {loading && <progress />}
      {dict && (
        <Dictionary
          key={token?.original}
          s={s}
          cfg={cfg}
          set={(c) => {
            remember(baseline ?? [...cfg.entries, ...global])
            set(c)
          }}
          global={global}
          save={save}
          focus={token ? [token.original, custom || token.spoken] : undefined}
          close={() => show(false)}
        />
      )}
      {!dict && (
        <>
          <details>
            <summary>{l(...ui55.korean.uiReadingRulesStylePauses)}</summary>
            <label>
              {l(...ui55.common.uiStyle)}
              <select
                value={o.profile}
                onChange={(e) => {
                  const profile = +e.target.value
                  review(undefined)
                  edit({
                    ...d,
                    korean: { ...cfg, options: { ...o, profile, smart: true } },
                    speakers: d.speakers.map((a) =>
                      a.id === s.speaker
                        ? { ...a, settings: { ...a.settings, ...koreanProfile(profile) } }
                        : a
                    )
                  })
                }}
              >
                {(ko ? names : english).map((name, i) => (
                  <option key={i} value={i}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <div className="v-line">
              <select
                value={o.numbers}
                onChange={(e) =>
                  set({ ...cfg, options: { ...o, numbers: e.target.value as typeof o.numbers } })
                }
              >
                {['auto', 'sino', 'native', 'digits', 'keep'].map((a, i) => (
                  <option key={a} value={a}>
                    {l(a, ['자동 수사', '한자어', '고유어', '한 자리씩', '숫자 원문'][i])}
                  </option>
                ))}
              </select>
              <select
                value={o.english}
                onChange={(e) =>
                  set({ ...cfg, options: { ...o, english: e.target.value as typeof o.english } })
                }
              >
                {['dictionary', 'letters', 'keep'].map((a, i) => (
                  <option key={a} value={a}>
                    {l(a, ['약어 사전', '알파벳', '영어 원문'][i])}
                  </option>
                ))}
              </select>
              {(['units', 'g2p', 'smart'] as const).map((k, i) => (
                <label key={k}>
                  <input
                    type="checkbox"
                    checked={o[k]}
                    onChange={(e) => set({ ...cfg, options: { ...o, [k]: e.target.checked } })}
                  />
                  {[l(...ui55.common.uiUnits), l(...ui55.korean.uiG2pHints), l(...ui55.korean.uiPauses)][i]}
                </label>
              ))}
            </div>
            <div className="v-line">
              {(['rank', 'amount', 'important'] as const).map((k, i) => (
                <label key={k}>
                  {l(k, ['순위', '금액', '감탄'][i])} ms
                  <input
                    type="number"
                    min="0"
                    max="5000"
                    value={o[k]}
                    onChange={(e) =>
                      set({
                        ...cfg,
                        options: { ...o, [k]: Math.max(0, Math.min(5000, Math.round(+e.target.value))) }
                      })
                    }
                  />
                </label>
              ))}
            </div>
            <small>{l(...ui55.korean.uiStyleChangesSpeakerSettingsReviewReadings)}</small>
          </details>
          {!speaker.settings.locale.startsWith('ko') && (
            <small>{l(...ui55.korean.uiChooseAKoreanVoiceFirst)}</small>
          )}
          {plan && (
            <div className="v-card" data-testid="ko-plan">
              <small>
                {plan.rows.length} {l(plan.rows.length === 1 ? 'sentence' : 'sentences', '문장')} ·{' '}
                {plan.rows.filter((a) => a.changed).length} {l(...ui55.korean.uiChanged)} ·{' '}
                {plan.conflicts.length} {l(plan.conflicts.length === 1 ? 'error' : 'errors', '오류')} ·{' '}
                {plan.warnings.length} {l(...ui55.korean.uiReview)} ·{' '}
                {plan.cost.paid && price
                  ? '$' + ((plan.cost.paid * price) / 1e6).toFixed(5)
                  : plan.cost.paid
                    ? '?'
                    : '$0'}
              </small>
              <button
                className="v-blue"
                data-testid="ko-apply"
                disabled={!!plan.conflicts.length || !plan.rows.length}
                onClick={() =>
                  run(async () => {
                    const fresh = (await send({ op: 'getDictionary' })).entries ?? []
                    edit(applyPronunciationPlan(projectId, d, plan, fresh))
                    if (plan.scope !== 'selection') remember(undefined)
                    review(undefined)
                  })
                }
              >
                {l(...ui55.korean.uiApplyReadings)}
              </button>
              <button onClick={() => review(undefined)}>{l(...ui55.common.uiCancel)}</button>
              <Results
                key={plan.planId}
                rows={[...new Set([...plan.conflicts, ...plan.warnings])]}
                render={(issue) => {
                  const prefix = issue.match(/^(language|value):/)?.[0] ?? ''
                  const i = d.segments.findIndex((a) => a.id === issue.slice(prefix.length))
                  if (i < 0) return null
                  const status =
                    prefix === 'language:'
                      ? l(...ui55.korean.uiVoiceLanguage)
                      : prefix === 'value:'
                        ? l(...ui55.korean.uiValue)
                        : plan.conflicts.includes(issue)
                          ? l(...ui55.common.uiError)
                          : l(...ui55.common.uiReview)
                  return (
                    <button
                      className={plan.conflicts.includes(issue) ? 'k-fault' : 'k-warning'}
                      title={d.segments[i].text}
                      onClick={() => select(i)}
                    >
                      {i + 1} · {status} · {d.segments[i].text.slice(0, 36)}
                    </button>
                  )
                }}
              />
            </div>
          )}
          {r && spoken && (
            <>
              <small>{l(...ui55.korean.uiOriginalSelectAWord)}</small>
              <div className="k-tokens">
                {r.tokens.map((t, i) =>
                  t.original.trim() ? (
                    <button
                      key={i}
                      aria-pressed={i === index}
                      data-kind={t.type}
                      title={t.original + ' → ' + t.spoken + ' · ' + label(t.rule)}
                      onClick={() => {
                        pick(i)
                        type('')
                      }}
                    >
                      {t.original}
                    </button>
                  ) : (
                    t.original
                  )
                )}
              </div>
              <div className="k-spoken" data-testid="ko-spoken">
                {r.spoken}
              </div>
              {r.phonetic && (
                <small>
                  {l(...ui55.korean.uiG2pHintOnly)} · {r.phonetic}
                </small>
              )}
              <label>
                {l(...ui55.korean.uiDisplay)}
                <input
                  value={r.display}
                  maxLength={2000}
                  disabled={!!plan}
                  onChange={(e) => change({ ...r, display: e.target.value }, 'display-' + s.id)}
                />
              </label>
              <div className="v-line">
                <button onClick={() => listen([s.text])}>{l(...ui55.common.uiOriginal2)} ▶</button>
                <button data-testid="ko-compare" onClick={() => listen([s.text, spoken])}>
                  A / B ▶
                </button>
                <button onClick={() => listen([spoken])}>{l(...ui55.korean.uiCorrected)} ▶</button>
                {token && (
                  <button onClick={() => listen([token.spoken])}>{l(...ui55.common.uiWord)} ▶</button>
                )}
              </div>
              <Player key={takes[0]?.id} takes={takes} />
              {token && (
                <div className="v-card">
                  <small>
                    {token.original} → {token.spoken} · {label(token.type)} / {label(token.rule)} ·{' '}
                    {token.value} {token.locked ? '🔒' : ''}
                  </small>
                  <fieldset disabled={!!plan}>
                    <div className="v-line">
                      {token.alternatives?.map((a) => (
                        <button key={a} onClick={() => patch(a)}>
                          {a}
                        </button>
                      ))}
                      <input
                        placeholder={token.spoken}
                        value={custom}
                        onChange={(e) => type(e.target.value)}
                        maxLength={160}
                      />
                      <button onClick={() => patch(custom || token.spoken)}>
                        {l(...ui55.korean.uiPinReading)}
                      </button>
                      <button onClick={() => show(true)}>{l(...ui55.korean.uiAddRule)}</button>
                    </div>
                    <div className="v-line">
                      {(['before', 'after'] as const).map((k, i) => (
                        <label key={k}>
                          {l(k, i ? '뒤' : '앞')} ms
                          <input
                            type="number"
                            min="0"
                            max="5000"
                            value={token[k] ?? 0}
                            onChange={(e) => {
                              const ms = Math.min(5000, Math.max(0, Math.round(+e.target.value)))
                              patch(token.spoken, i ? undefined : ms, i ? ms : undefined)
                            }}
                          />
                        </label>
                      ))}
                      <button onClick={() => patch(token.spoken, 250, 150, true)}>
                        {l(...ui55.korean.uiEmphasize)}
                      </button>
                    </div>
                  </fieldset>
                </div>
              )}
              <small>
                {l(...ui55.korean.uiCheck)} · {label(r.prosody)} · {r.flags.map(label).join(' · ')}
              </small>
            </>
          )}
        </>
      )}
      {message && <small role="alert">{message}</small>}
    </fieldset>
  )
}
