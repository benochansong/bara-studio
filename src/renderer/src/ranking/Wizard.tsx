import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { type Session } from './session'
import { categories, styles, layouts, reveals } from '../../../shared/ranking/catalog'
import { automation, purposes, stages, type RankingProject as R } from '../../../shared/ranking/model'
import { hooks } from '../../../shared/ranking/script'
import { send } from '../tts/jobs'
import { Data, Criteria } from './Data'
export const steps = [
  'Topic',
  'Size',
  'Data',
  'Criteria',
  'Order',
  'Length',
  'Style',
  'Voice',
  'Media',
  'Review'
]
export const koSteps = ['주제', '개수', '자료', '기준', '순서', '길이', '스타일', '음성', '미디어', '검토']
export function Wizard({ s }: { s: Session }) {
  const { r, l, t, ko, step, update, row, item, p } = s
  const [voices, list] = useState<string[]>([])
  const choices = (key: keyof R, values: readonly string[], test = key) => (
    <select
      data-testid={'rk-' + test}
      value={String(r[key])}
      onChange={(e) => update({ [key]: e.target.value })}
    >
      {values.map((n) => (
        <option key={n} value={n}>
          {t(n)}
        </option>
      ))}
    </select>
  )
  const pairs = (key: keyof R, values: string[][]) => (
    <select value={Number(r[key])} onChange={(e) => update({ [key]: +e.target.value })}>
      {values.map(([a, b], j) => (
        <option key={a} value={j}>
          {ko ? b : a}
        </option>
      ))}
    </select>
  )
  const chips = (key: 'duration' | 'count', values: number[]) => (
    <>
      <div className="rk-wrap">
        {values.map((n) => (
          <button key={n} aria-pressed={r[key] === n} onClick={() => update({ [key]: n })}>
            {key === 'count' ? 'TOP ' + n : n < 60 ? n + ' s' : n / 60 + ' min'}
          </button>
        ))}
      </div>
      <label>
        {l(...ui55.common.uiCustom)}
        <input
          data-testid={'rk-' + key}
          type="number"
          min="1"
          max={key === 'count' ? 100 : 86400}
          value={r[key]}
          onChange={(e) => update({ [key]: +e.target.value })}
        />
      </label>
    </>
  )
  const audio = (value: string | undefined, f: (id?: string) => void) => (
    <select value={value ?? ''} onChange={(e) => f(e.target.value || undefined)}>
      <option value="">{t('None')}</option>
      {p.mediaAssets
        .filter((a) => a.type === 'audio')
        .map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
    </select>
  )
  const flag = (key: 'top3' | 'special' | 'teaser', name: string) => (
    <label>
      <input type="checkbox" checked={r[key]} onChange={() => update({ [key]: !r[key] })} />
      {name}
    </label>
  )
  if (step === 0)
    return (
      <>
        <label>
          {l(...ui55.ranking.uiTopic)}
          <input
            data-testid="rk-topic"
            value={r.title}
            onChange={(e) => update({ title: e.target.value })}
            placeholder={l(...ui55.ranking.uiAComparisonOfTenCareers)}
          />
        </label>
        <label>
          {l(...ui55.ranking.uiSubtitle)}
          <input value={r.subtitle} onChange={(e) => update({ subtitle: e.target.value })} />
        </label>
        <label>
          {l(...ui55.ranking.uiCategory)}
          <select
            value={r.category}
            onChange={(e) => {
              const n = +e.target.value
              update({
                category: n,
                style: [1, 4, 10, 6, 2, 3, 13, 0, 4, 5, 12, 8, 10, 15, 16, 11, 5, 6, 18, 19][n],
                layout: n % 15,
                tone: n % 10
              })
            }}
          >
            {categories.map(([a, b], j) => (
              <option key={a} value={j}>
                {ko ? b : a}
              </option>
            ))}
          </select>
        </label>
        <label>
          {l(...ui55.ranking.uiVideoLanguage)}
          <select
            data-testid="rk-language"
            value={r.language}
            onChange={(e) =>
              update({
                language: e.target.value as R['language'],
                format: e.target.value === 'ko' ? '{n}위' : '#{n}',
                speaker: ''
              })
            }
          >
            <option value="en">English</option>
            <option value="ko">한국어</option>
          </select>
        </label>
        <label>
          {l(...ui55.ranking.uiSelectionNotes)}
          <textarea value={r.description} onChange={(e) => update({ description: e.target.value })} />
        </label>
        <label>
          {l(...ui55.common.uiAutomation)}
          <select
            value={r.automation}
            onChange={(e) => {
              const a = e.target.value as R['automation']
              update({
                automation: a,
                ...(a === 'Manual' ? { mode: 'Manual' as const } : {}),
                auto: stages.filter(
                  (k) =>
                    k !== 'Export' &&
                    (a !== 'Manual' || ['Graphics', 'Subtitles', 'Assembly', 'Quality'].includes(k))
                )
              })
            }}
          >
            {automation.map((k) => (
              <option key={k} value={k}>
                {t(k)}
              </option>
            ))}
          </select>
        </label>
        {r.automation === 'Custom' && (
          <div className="rk-wrap">
            {stages.map((k) => (
              <label key={k}>
                <input
                  type="checkbox"
                  checked={r.auto.includes(k)}
                  onChange={() =>
                    update({ auto: r.auto.includes(k) ? r.auto.filter((x) => x !== k) : [...r.auto, k] })
                  }
                />
                {t(k)}
              </label>
            ))}
          </div>
        )}
      </>
    )
  if (step === 1) return chips('count', [3, 5, 7, 10, 15, 20, 30, 50, 100])
  if (step === 2) return <Data s={s} />
  if (step === 3) return <Criteria s={s} />
  if (step === 4)
    return (
      <>
        <label>
          {l(...ui55.ranking.uiRevealOrder)}
          {choices('order', ['Countdown', 'First', 'Custom', 'Group', 'Joint'])}
        </label>
        <label>
          {l(...ui55.ranking.uiTies)}
          {choices('ties', ['Competition', 'Dense', 'Ordinal', 'Priority'])}
        </label>
        <label>
          {l(...ui55.ranking.uiCutoff)}
          {choices('boundary', ['All', 'Priority', 'Select'])}
        </label>
        <label>
          {l(...ui55.ranking.uiSpoilersToHide)}
          {choices('protect', ['None', 'Winner', 'Top3', 'Upcoming', 'Custom'])}
        </label>
        {flag('teaser', l(...ui55.ranking.uiAllowIntroTeaser))}
        <p>{l(...ui55.ranking.uiDragEntriesOnTheLeftTo)}</p>
        <button
          disabled={!s.result.display.length || r.items.some((i) => i.locked)}
          onClick={() => {
            const ids = [
              ...s.result.display.map((i) => i.id),
              ...r.items.filter((i) => !s.result.display.some((x) => x.id === i.id)).map((i) => i.id)
            ]
            update({
              mode: 'Editorial',
              items: r.items.map((i) => ({ ...i, rank: ids.indexOf(i.id) + 1 })),
              order: 'First'
            })
          }}
        >
          {l(...ui55.ranking.uiUseDisplayedOrderAsEditorialRanks)}
        </button>
      </>
    )
  if (step === 5)
    return (
      <>
        {chips('duration', [30, 60, 180, 300, 480, 600, 900, 1200, 1800])}
        <label>
          {l(...ui55.common.uiAllocation)}
          {choices('pace', ['Equal', 'Weighted', 'Content', 'Custom'])}
        </label>
        <div className="rk-wrap">
          {purposes
            .filter((k) => k !== 'Reveal')
            .map((k) => (
              <button
                key={k}
                aria-pressed={!r.skip.includes(k)}
                onClick={() =>
                  update({ skip: r.skip.includes(k) ? r.skip.filter((x) => x !== k) : [...r.skip, k] })
                }
              >
                {t(k)}
              </button>
            ))}
        </div>
      </>
    )
  if (step === 6)
    return (
      <>
        <label>
          {l(...ui55.ranking.uiFormat)}
          <select
            value={r.width + 'x' + r.height}
            onChange={(e) => {
              const [width, height] = e.target.value.split('x').map(Number)
              update({ width, height, vertical: height > width })
            }}
          >
            {[...new Set([r.width + 'x' + r.height, '1920x1080', '1080x1920', '1080x1080', '1280x720'])].map(
              (f) => (
                <option key={f}>{f}</option>
              )
            )}
          </select>
        </label>
        <label>
          {l(...ui55.common.uiBrand)}
          {pairs('style', styles)}
        </label>
        <label>
          {l(...ui55.common.uiAccent)}
          <input
            type="color"
            value={r.accent ?? '#73f0ce'}
            onChange={(e) => update({ accent: e.target.value })}
          />
        </label>
        <label>
          {l(...ui55.ranking.uiLayout)}
          {pairs('layout', layouts)}
        </label>
        <label>
          {l(...ui55.ranking.uiReveal)}
          {pairs(
            'reveal',
            reveals.map((p) => [p.name, p.ko])
          )}
        </label>
        <label>
          {l(...ui55.ranking.uiRankFormat)}
          <input list="rk-formats" value={r.format} onChange={(e) => update({ format: e.target.value })} />
        </label>
        <datalist id="rk-formats">
          {['{n}위', '제{n}위', 'TOP {n}', 'RANK {n}', 'NO. {n}', '#{n}', '{n}{th}'].map((f) => (
            <option key={f}>{f}</option>
          ))}
        </datalist>
        <label>
          {t('Summary')}
          {choices('summary', [
            'Table',
            'Podium',
            'Top5',
            'Top10',
            'Bars',
            'Grid',
            'Dashboard',
            'Vertical',
            'Animated',
            'Closing'
          ])}
        </label>
        <label>
          {t('Closing')}
          <textarea value={r.closing} onChange={(e) => update({ closing: e.target.value })} />
        </label>
        {flag('top3', l(...ui55.ranking.uiTop3Medals))}
        {flag('special', l(...ui55.ranking.uiWinnerReveal))}
        <label>
          {l(...ui55.ranking.uiWinner)}
          {pairs(
            'winner',
            reveals.slice(40).map((p) => [p.name, p.ko])
          )}
        </label>
        {(['suspense', 'delay', 'intensity'] as const).map((k, j) => (
          <label key={k}>
            {l(k, ['공개 여백(초)', '음성 지연(초)', '동작 강도'][j])}
            <input
              type="number"
              min={0}
              max={j === 2 ? 1 : 20}
              step={0.1}
              value={r[k]}
              onChange={(e) => update({ [k]: +e.target.value })}
            />
          </label>
        ))}
        <label>
          {t('Camera')}
          <input
            type="number"
            min={-1}
            max={39}
            value={r.camera}
            onChange={(e) => update({ camera: +e.target.value })}
          />
        </label>
      </>
    )
  if (step === 7)
    return (
      <>
        <label>
          {t('Voice')}
          {choices('voice', ['None', 'Recorded', 'Local', 'External'])}
        </label>
        {r.voice === 'Local' && (
          <>
            <button
              onClick={() =>
                void send({ op: 'localVoices', ko })
                  .then((res) =>
                    list(
                      res.voices
                        ?.filter((v) => v.provider !== 'azure' && v.locale.startsWith(r.language))
                        .map((v) => v.voice) ?? []
                    )
                  )
                  .catch(s.fail)
              }
            >
              {l(...ui55.ranking.uiScanLocalVoices)}
            </button>
            <select value={r.speaker} onChange={(e) => update({ speaker: e.target.value })}>
              <option value="">{l(...ui55.common.uiAutomatic)}</option>
              {voices.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </>
        )}
        {item && (
          <label>
            {l(...ui55.ranking.uiPreserveRecording)}
            {audio(item.voice, (v) => row({ voice: v }))}
          </label>
        )}
        <label>
          {l(...ui55.common.uiSpeed)}
          <input
            type="number"
            min={0.75}
            max={1.5}
            step={0.05}
            value={r.speed}
            onChange={(e) => update({ speed: +e.target.value })}
          />
        </label>
        <label>
          {l(...ui55.ranking.uiTone)}
          {pairs(
            'tone',
            [
              'Professional',
              'Documentary',
              'Friendly',
              'Conversational',
              'Educational',
              'Analytical',
              'Dramatic',
              'Calm',
              'Motivational',
              'News'
            ].map((v) => [v, t(v)])
          )}
        </label>
        <label>
          {l(...ui55.ranking.uiOpening)}
          <select value={r.hook} onChange={(e) => update({ hook: +e.target.value })}>
            {hooks(r).map((h, j) => (
              <option key={j} value={j}>
                {h} · {Math.ceil(h.length / (r.language === 'ko' ? 5 : 14))} s
              </option>
            ))}
          </select>
        </label>
        <p>{l(...ui55.ranking.uiExternalModeUsesImportedRecordingsNo)}</p>
      </>
    )
  return (
    <>
      <label>
        {t('Media')}
        {choices('media', ['AI', 'StockImage', 'StockVideo', 'Local', 'Graphic', 'Mixed'])}
      </label>
      <p>{l(...ui55.ranking.uiCheckOnlyAssetsYouHavePermission)}</p>
      {p.mediaAssets
        .filter((a) => a.type !== 'subtitle')
        .map((a) => (
          <label key={a.id}>
            <input
              type="checkbox"
              data-testid={'rk-allow-' + a.type}
              checked={r.allowed.includes(a.id)}
              onChange={() =>
                update({
                  allowed: r.allowed.includes(a.id)
                    ? r.allowed.filter((x) => x !== a.id)
                    : [...r.allowed, a.id]
                })
              }
            />
            {a.name} · {a.license || l(...ui55.ranking.uiReviewRights)}
          </label>
        ))}
      {item && (
        <label>
          {l(...ui55.ranking.uiPinVisual)}
          <select
            value={item.media[0] ?? ''}
            onChange={(e) => row({ media: e.target.value ? [e.target.value] : [] })}
          >
            <option value="">{l(...ui55.ranking.uiMatch)}</option>
            {p.mediaAssets
              .filter((a) => r.allowed.includes(a.id) && ['image', 'video'].includes(a.type))
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
          </select>
        </label>
      )}
      {(['music', 'sound', 'ambience'] as const).map((k, j) => (
        <label key={k}>
          {l(k, ['배경음', '등장 효과음', '환경음'][j])}
          {audio(r[k], (v) => update({ [k]: v }))}
        </label>
      ))}
    </>
  )
}
