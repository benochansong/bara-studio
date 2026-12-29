import { ui55 } from '../i18n/labels'
import { useWord } from './labels'
import { useLabel } from '../components/engine/state'
import type { AIRequest } from '../../../shared/ai/tasks'
export function Choices<T extends string>({
  name,
  items,
  value,
  change
}: {
  name: string
  items: readonly T[]
  value: T
  change: (k: T) => void
}) {
  const word = useWord()
  return (
    <label>
      {name}
      <select value={value} onChange={(e) => change(e.target.value as T)}>
        {items.map((k) => (
          <option key={k} value={k}>
            {word(k)}
          </option>
        ))}
      </select>
    </label>
  )
}
type Opt = AIRequest['options']
export function Params({ o, change, controls }: { o: Opt; change: (o: Opt) => void; controls?: string[] }) {
  const word = useWord(),
    l = useLabel()
  const disabled = (k: string) => controls && !controls.includes(k)
  return (
    <>
      <Choices
        name={l(...ui55.common.uiLanguage)}
        items={['auto', 'ko', 'en'] as const}
        value={o.language}
        change={(language) => change({ ...o, language })}
      />
      {(['temperature', 'topP', 'maxOutputTokens', 'contextLimit', 'timeout', 'seed'] as const).map((k) => (
        <label key={k}>
          {k === 'timeout' ? l(...ui55.ai.uiTimeoutS) : word(k)}
          <input
            type="number"
            step={k === 'temperature' || k === 'topP' ? 0.05 : 1}
            min={k === 'seed' || k === 'temperature' ? 0 : k === 'topP' ? 0.01 : 1}
            value={o[k] ?? ''}
            disabled={disabled(k)}
            onChange={(e) =>
              change({ ...o, [k]: k === 'seed' && !e.target.value ? undefined : Number(e.target.value) })
            }
          />
        </label>
      ))}
      <label>
        {word('stream')}
        <input
          type="checkbox"
          checked={o.stream}
          disabled={disabled('stream')}
          onChange={(e) => change({ ...o, stream: e.target.checked })}
        />
      </label>
    </>
  )
}
