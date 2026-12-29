import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useEffect, useRef, useState } from 'react'
import { useProjectStore } from '../stores/editor'
import { useLabel, ko } from '../components/engine/state'
import { useWord } from './labels'
import { useAI, stale, call, draft, set } from './state'
import { redact } from '../../../shared/ai/cloud'
export function Consent() {
  const uiText55 = useLocaleText()

  const v = useAI((s) => s.preview),
    entry = useAI((s) => s.entries.find((e) => e.r.id === v?.id))
  const l = useLabel(),
    w = useWord(),
    el = useRef<HTMLDialogElement>(null)
  useProjectStore((s) => s.revision)
  useEffect(() => {
    const node = el.current
    if (v && node) {
      node.showModal()
      return () => node.close()
    }
  }, [v])
  if (!v) return null
  const disabled = !entry || stale(entry.r)
  function answer(allow = false) {
    if (!v || (allow && disabled)) return
    set({ preview: undefined })
    void call({ op: 'consent', token: v.token, allow })
  }
  return (
    <dialog ref={el} className="ai-consent" onCancel={() => answer()}>
      <h2>{l(...ui55.ai.uiReviewExternalTransfer)}</h2>
      <b>
        {v.provider} · {v.model} · {w(v.task)}
      </b>
      <p>{v.destination}</p>
      <p>
        {l(...ui55.ai.uiEstimatedInputMaxOutput)} {v.input} / {v.max} · {l(...ui55.ai.uiEstimate)} USD{' '}
        {v.estimate.toFixed(6)}
      </p>
      <p>
        {l(...ui55.ai.uiMonthlyProjectBalanceBeforeRequest)} USD {v.remaining.toFixed(5)} /{' '}
        {v.project.toFixed(5)}
      </p>
      <strong>{l(...ui55.ai.uiChargesMayApplyEvenAfterCancellation)}</strong>
      {v.warnings.length > 0 && (
        <p>
          {l(...ui55.ai.uiReviewWarningsOrOmittedOptions)} · {v.warnings.map(w).join(' · ')}
        </p>
      )}
      <pre>{JSON.stringify(JSON.parse(v.body), null, 2)}</pre>
      {v.image && <img alt={uiText55('aInput')} src={v.image} style={{ maxWidth: '100%' }} />}
      <button autoFocus onClick={() => answer()}>
        {l(...ui55.ai.uiCancelEdit)}
      </button>
      <button
        onClick={() => {
          answer()
          draft({ model: undefined })
          set({ tab: 'local' })
        }}
      >
        {l(...ui55.ai.uiChooseLocalAI)}
      </button>
      <button disabled={disabled} onClick={() => answer(true)}>
        {l(...ui55.ai.uiApproveOnce)}
      </button>
    </dialog>
  )
}
export function Privacy() {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    { draft: d, info } = useAI()
  const [terms, type] = useState(''),
    [image, show] = useState('')
  const clean = (v: string) => redact(v, terms.split(','))
  return (
    <details>
      <summary>{l(...ui55.ai.uiMaskPersonalDataAttach)}</summary>
      <input
        placeholder={l(...ui55.ai.uiPrivateTermsCommaSeparated)}
        value={terms}
        onChange={(e) => type(e.target.value)}
      />
      <button
        onClick={() =>
          draft({
            prompt: clean(d.prompt),
            system: clean(d.system),
            context: d.context.map((v) => ({ ...v, text: clean(v.text) }))
          })
        }
      >
        {l(...ui55.ai.uiMaskInEditor)}
      </button>
      <button
        disabled={!info.settings.uploads || info.settings.privacy === 'localOnly'}
        onClick={async () => {
          const { file } = await call({ op: 'cloud', provider: 'custom', action: 'file', ko: ko() })
          if (file?.text)
            draft({ context: [...d.context, { label: 'Document', text: file.text, important: true }] })
          if (file?.id) {
            draft({ attachment: file.id })
            show(file.image ?? '')
          }
        }}
      >
        {l(...ui55.ai.uiChoosePNGTXTMD)}
      </button>
      {d.attachment && (
        <>
          <img alt={uiText55('aInput')} src={image} style={{ width: 96 }} />
          <button aria-label={uiText55('aRemove')} onClick={() => draft({ attachment: undefined })}>
            ×
          </button>
        </>
      )}
    </details>
  )
}
