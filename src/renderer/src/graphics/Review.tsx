import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { suggest, densities } from '../../../shared/graphics/director'
import { assetUrl } from '../../../shared/media'
import { tr } from './labels'
import type { Session } from './session'
const reasons: Record<string, [string, string]> = {
  career: ['Introduce the occupation named in the script.', '대본에 나온 직업을 소개합니다.'],
  qualification: ['Feature the stated qualification.', '대본의 자격 관련 문장을 강조합니다.'],
  part: [
    'Connect this description to the camera subject. Verify the part.',
    '카메라 대상을 설명선에 연결합니다. 부위는 확인이 필요합니다.'
  ],
  warning: ['Show an advisory for review.', '주의 문구를 검토용으로 표시합니다.'],
  quote: ['Let a reflective line linger.', '여운을 주는 문장을 인용 카드로 제시합니다.'],
  technology: ['Explain a technical term in a card.', '기술 용어를 카드로 제시합니다.'],
  comparison: ['Review the comparison in this sentence.', '비교 문장을 검토합니다.'],
  sentence: ['Highlight this line as a section heading.', '핵심 문장을 소제목으로 강조합니다.']
}
export function Review({ s }: { s: Session }) {
  const uiText55 = useLocaleText()

  const { l, a, ko, rules: k, config, plans, busy, mode, update } = s
  const [filter, by] = useState(0)
  const approved = plans.filter(
    (q) => q.status === 'Approved' && !q.document.locked && q.document.sourceRevision === a.revision
  )
  const shown = plans.filter(
    (q) =>
      [
        true,
        q.status === 'Pending',
        q.status === 'Approved',
        q.status === 'Rejected',
        q.source === 'Review',
        q.confidence < 0.75,
        q.warnings.some((w) =>
          ['line', 'safe', 'subject', 'face', 'subtitle', 'graphic', 'title'].includes(w)
        ),
        q.warnings.includes('timing'),
        q.document.locked
      ][filter]
  )
  return (
    <main className="gc-review">
      <div className="gc-row">
        <strong>{l(...ui55.graphics.uiGraphicsDirectorLocalRules)}</strong>
        <select disabled={busy} value={mode} onChange={(e) => s.modeAs(e.target.value)}>
          {['Manual', 'Suggestion', 'Assisted', 'Semi Automatic', 'Full Automatic', 'Custom'].map((k) => (
            <option value={k} key={k}>
              {tr(ko, k)}
            </option>
          ))}
        </select>
        <select
          disabled={busy}
          value={k.density}
          onChange={(e) => config({ ...k, density: e.target.value as typeof k.density })}
        >
          {Object.keys(densities).map((v) => (
            <option key={v} value={v}>
              {tr(ko, v)}
            </option>
          ))}
        </select>
        <button
          data-testid="gc-run"
          className="gc-primary"
          disabled={busy || mode === 'Manual'}
          onClick={() => s.run()}
        >
          {l(...ui55.common.uiAnalyze)}
        </button>
        {busy ? (
          <button onClick={s.pause}>{l(...ui55.common.uiPause)}</button>
        ) : s.count > 0 && s.count < a.rows.length ? (
          <>
            <button onClick={() => s.run(true)}>{l(...ui55.common.uiResume)}</button>
            <button onClick={s.cancel}>{l(...ui55.common.uiCancel)}</button>
          </>
        ) : null}
        <span>
          {s.count} / {a.rows.length}
        </span>
      </div>
      <div className="gc-row">
        {(['gap', 'minimum', 'perMinute', 'coverage', 'speed'] as const).map((key, i) => (
          <label key={key}>
            {l(
              ['Gap (s)', 'Minimum (s)', 'Custom / min', 'Coverage', 'Chars / s'][i],
              ['간격(초)', '최소(초)', '사용자 지정/분', '점유율', '초당 글자'][i]
            )}
            <input
              type="number"
              disabled={busy || (key === 'perMinute' && k.density !== 'Custom')}
              value={k[key]}
              min={0}
              step={key === 'coverage' ? 0.05 : 1}
              onChange={(e) =>
                config({
                  ...k,
                  [key]: Math.max(
                    key === 'gap' ? 0 : 0.01,
                    Math.min(key === 'coverage' ? 1 : 100, +e.target.value)
                  )
                })
              }
            />
          </label>
        ))}
      </div>
      <div className="gc-row">
        <select value={filter} onChange={(e) => by(+e.target.value)}>
          {[
            l(...ui55.common.uiAll),
            l(...ui55.common.uiPending),
            l(...ui55.common.uiApproved),
            l(...ui55.graphics.uiRejected),
            l(...ui55.common.uiCheckSource),
            l(...ui55.graphics.uiLowConfidence),
            l(...ui55.graphics.uiLayoutWarning),
            l(...ui55.graphics.uiTimingWarning),
            l(...ui55.common.uiLocked2)
          ].map((v, i) => (
            <option key={i} value={i}>
              {v}
            </option>
          ))}
        </select>
        <button
          disabled={busy}
          onClick={() => s.list(plans.map((q) => (s.auto(q) ? { ...q, status: 'Approved' } : q)))}
        >
          {l(...ui55.graphics.uiApproveSafePlans)}
        </button>
        <button disabled={busy || !approved.length} onClick={() => s.apply(approved)}>
          {l(...ui55.common.uiApplyApproved)} · {approved.length}
        </button>
      </div>
      {!plans.length && <p>{l(...ui55.graphics.uiAnalyzeVisibleShotsWithScriptOr)}</p>}
      {shown.map((q) => {
        const d = q.document,
          r = a.rows.find((x) => x.c.id === d.clipId),
          v = d.layers.find((l) => l.role === 'title'),
          stale = d.sourceRevision !== a.revision
        return (
          <article key={d.id}>
            <div>
              {r?.m && r.m.type === 'image' && (
                <img alt={uiText55('aPreview')} loading="lazy" src={assetUrl(r.m.id, r.m.thumbnailKey)} />
              )}
              <b>
                #{(r?.index ?? 0) + 1} · {d.name}
              </b>
              <p>{r?.script}</p>
            </div>
            <div>
              <strong>{v?.text}</strong>
              <p>{l(...(reasons[q.reason] ?? reasons.sentence))}</p>
              <div>
                {d.startFrame} – {d.endFrame}f · {v?.x.toFixed(2)}, {v?.y.toFixed(2)} ·{' '}
                {Math.round(q.confidence * 100)}% · {tr(ko, q.source)} · {tr(ko, q.status)}
              </div>
              <em>
                {q.warnings.map((k) => tr(ko, k)).join(' · ')} {stale && l(...ui55.graphics.uiRecheckChanges)}
              </em>
              <div className="gc-row">
                <button onClick={() => s.focus(q)}>{l(...ui55.graphics.uiPreviewEdit)}</button>
                <button disabled={d.locked || stale} onClick={() => update(q, { status: 'Approved' })}>
                  {l(...ui55.common.uiAccept)}
                </button>
                <button disabled={d.locked} onClick={() => update(q, { status: 'Rejected' })}>
                  {l(...ui55.common.uiReject2)}
                </button>
                <button
                  disabled={!r || d.locked}
                  onClick={() => {
                    const next = suggest(a, r!, k)
                    if (next) update(q, next)
                  }}
                >
                  {l(...ui55.common.uiRegenerate2)}
                </button>
                <button
                  aria-pressed={d.locked}
                  onClick={() => update(q, { document: { ...d, locked: !d.locked } })}
                >
                  {l(...ui55.common.uiLock)}
                </button>
              </div>
            </div>
          </article>
        )
      })}
    </main>
  )
}
