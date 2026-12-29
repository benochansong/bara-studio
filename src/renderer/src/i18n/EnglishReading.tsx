import { useState } from 'react'
import { useLabel } from '../components/engine/state'
import type { Draft } from '../../../shared/tts/model'
import { englishSpeech } from '../../../shared/i18n/english'
export function EnglishReading({
  draft,
  tag,
  text,
  edit,
  apply
}: {
  draft: Draft
  tag: string
  text: string
  edit: (next: Draft) => void
  apply: (value: string) => void
}) {
  const l = useLabel(),
    [source, term] = useState(''),
    [spoken, set] = useState('')
  const terms = draft.englishTerms ?? []
  const result = englishSpeech(text, tag, terms)
  return (
    <details>
      <summary>
        {l('English pronunciation', '영어 발음')} · {tag}
      </summary>
      <p>
        {l(
          'Check dates, amounts and abbreviations before applying to this sentence. The original is preserved.',
          '날짜, 금액, 약어를 확인한 뒤 이 문장의 발화문에 적용하세요. 원문은 보존됩니다.'
        )}
      </p>
      <div className="v-line">
        <label>
          {l('Word', '단어')}
          <input maxLength={64} value={source} onChange={(e) => term(e.target.value)} />
        </label>
        <label>
          {l('Pronunciation', '발음')}
          <input maxLength={128} value={spoken} onChange={(e) => set(e.target.value)} />
        </label>
        <button
          disabled={
            !/^[A-Za-z][A-Za-z'-]*$/.test(source) ||
            !spoken.trim() ||
            terms.length >= 100 ||
            terms.some((v) => v.source === source)
          }
          onClick={() => {
            edit({ ...draft, englishTerms: [...terms, { source, spoken: spoken.trim() }] })
            term('')
            set('')
          }}
        >
          {l('Add word', '단어 추가')}
        </button>
      </div>
      {terms.map((v, i) => (
        <div key={v.source}>
          {v.source} → {v.spoken}{' '}
          <button onClick={() => edit({ ...draft, englishTerms: terms.filter((_, j) => j !== i) })}>
            {l('Remove', '제거')}
          </button>
        </div>
      ))}
      <p>{result}</p>
      <button disabled={result.length > 2000 || !result.trim()} onClick={() => apply(result)}>
        {l('Use as spoken text', '발화문으로 적용')}
      </button>
    </details>
  )
}
