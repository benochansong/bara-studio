import { ui55 } from '../i18n/labels'
import { useLabel } from '../components/engine/state'
import { useAI, run, set, call, stale } from './state'
import { actions, actionsKo, instructions, processLong, useWriting, write, insert } from './writing'
import { changes } from '../../../shared/ai/long'
import { Review } from './Review'
export function Assistant() {
  const l = useLabel(),
    { text, fields, action, origin, running, progress } = useWriting(),
    { current, entries } = useAI()
  const row = entries.find((e) => e.r.id === current),
    v = row?.text ?? ''
  const labels = 'Topic|Audience|Duration|Style|Content type|Keywords|Instructions'.split('|')
  const prompt =
    actions[action] +
    '. ' +
    fields
      .map((x, i) => (x ? labels[i] + ' = ' + x : ''))
      .filter(Boolean)
      .join('\n')
  const blocked = running || (!!row && !row.result && row.stage !== 'failed')
  const generate = async () => {
    const format =
      action === 12
        ? 'keywords'
        : action === 16
          ? 'analysis'
          : action === 17
            ? 'terms'
            : action === 18
              ? 'outline'
              : 'text'
    const task =
      action === 12
        ? 'KEYWORD_EXTRACTION'
        : action === 10
          ? 'SCRIPT_SUMMARY'
          : action === 14 || action === 15
            ? 'TRANSLATION'
            : action === 16
              ? 'SCENE_PLANNING'
              : action < 5
                ? 'SCRIPT_GENERATION'
                : 'SCRIPT_REWRITE'
    const content =
      action === 16 || action === 17
        ? text
            .split(/(?<=[.!?])\s+/)
            .map((x, i) => 'S' + (i + 1) + ' ' + x)
            .join('\n')
        : text
    const pending = run({
      task,
      format,
      system: instructions,
      prompt:
        prompt +
        '\n' +
        (action === 14 ? 'Output English.' : action === 15 ? 'Output Korean.' : '') +
        '\n' +
        content,
      context: []
    })
    set({ compare: text })
    await pending
  }
  return (
    <>
      <h2>{l(...ui55.ai.uiScriptAssistant)}</h2>
      <div className="ai-grid">
        {labels.map((k, i) => (
          <label key={k}>
            {l(k, '주제|시청자|길이|문체|콘텐츠 유형|키워드|추가 지시'.split('|')[i])}
            <input
              value={fields[i]}
              onChange={(e) => write({ fields: fields.map((x, j) => (i === j ? e.target.value : x)) })}
            />
          </label>
        ))}
      </div>
      <textarea
        rows={5}
        value={text}
        placeholder={l(...ui55.ai.uiOriginalOrReferenceText)}
        onChange={(e) => write({ text: e.target.value, origin: undefined, results: new Map() })}
      />
      <div className="ai-row">
        <select value={action} onChange={(e) => write({ action: +e.target.value })}>
          {actions.map((v, i) => (
            <option value={i} key={i}>
              {l(v, actionsKo[i])}
            </option>
          ))}
        </select>
        <button
          className="primary"
          disabled={blocked || !(text.trim() || fields[0].trim())}
          onClick={generate}
        >
          {l(...ui55.common.uiGenerate)}
        </button>
        <button
          disabled={blocked || !text.trim()}
          onClick={() => processLong(prompt).catch(() => set({ error: 'context' }))}
        >
          {l(...ui55.ai.uiProcessResumeBySection)} {progress}
        </button>
        {blocked && (
          <button
            onClick={() => {
              write({ running: false })
              void call({ op: 'cancel', id: current })
            }}
          >
            {l(...ui55.common.uiStop)}
          </button>
        )}
      </div>
      {row && <Review key={current} />}
      {v && text && changes(text, v).length > 0 && (
        <strong>
          {l(...ui55.ai.uiCheckChangedFiguresAndNames)} · {changes(text, v).join(' · ').slice(0, 500)}
        </strong>
      )}
      {origin && row?.result?.status === 'completed' && row.r.format === 'text' && (
        <div className="ai-row">
          {l(...ui55.ai.uiApplyToNarrationSource)}
          {l('Replace selection|Insert below|Append', '선택 교체|아래 삽입|끝에 추가')
            .split('|')
            .map((k, i) => (
              <button key={i} disabled={stale(row.r) || !v.trim()} onClick={() => insert(i, v)}>
                {k}
              </button>
            ))}
        </div>
      )}
    </>
  )
}
