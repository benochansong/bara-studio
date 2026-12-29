import { ui55 } from '../i18n/labels'
import { useLabel } from '../components/engine/state'
import { book } from '../script/session'
import { type Sentence } from '../../../shared/script/model'
import { useStudy, openResearch } from './state'
import { evaluate, currentEvidence, locator } from '../../../shared/research/evidence'
export function SourceBadge({ v, detail = false }: { v: Sentence; detail?: boolean }) {
  const s = useStudy(),
    l = useLabel(),
    d = book().draft
  const state = s ? evaluate(s, d, v) : 'missing'
  return (
    <>
      <button title={l(...ui55.research.uiResearchEvidence)} onClick={() => openResearch(v.id, v.text)}>
        {l(
          state,
          {
            linked: '근거 연결',
            missing: '출처 찾기',
            stale: '재검토',
            reviewed: '검토함',
            conflict: '불일치',
            supported: '원문 대조',
            outdated: '오래됨'
          }[state]
        )}{' '}
        ↗
      </button>
      {detail &&
        s &&
        currentEvidence(s, d, v).map((e) => {
          const a = s.sources.find((x) => x.id === e.source)
          return (
            <p key={e.id}>
              {a?.title} · {a?.publisher} · {a?.reference} · {locator(e)}
              <br />
              {e.quote}
            </p>
          )
        })}
    </>
  )
}
