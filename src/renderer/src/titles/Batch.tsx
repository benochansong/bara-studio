import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { active } from '../../../shared/project'
import { kinds, parseRows, sources } from '../../../shared/titles/plan'
import { catalog } from '../../../shared/titles/templates'
import { names, korean } from '../../../shared/titles/motion'
import { useProjectStore, useSelectionStore } from '../stores/editor'
import { program } from '../preview/transport'
import { useLabel } from '../components/engine/state'
import { Num, Pick, Toggle } from './Fields'
import { useTitles, prefs, draft, apply, reset, warn, rate } from './state'
import css from './titles.module.css'
const modes = ['plain', 'json', 'csv', 'script', 'markers', 'selected', 'track', 'sequence'] as const
export function Batch() {
  const l = useLabel(),
    ko = l('en', 'ko') === 'ko',
    p = useProjectStore((s) => s.project),
    { brands, defaultId } = prefs(p)
  const [source, mode] = useState<(typeof modes)[number]>('plain'),
    [text, input] = useState(''),
    [track, to] = useState(''),
    [from, src] = useState('V1')
  const [kind, type] = useState(''),
    [id, template] = useState(''),
    [kit, brand] = useState(defaultId ?? ''),
    [motion, anim] = useState('')
  const [start, at] = useState(program.get().frame),
    [duration, len] = useState(Math.round(5 * rate())),
    [reverse, flip] = useState(false),
    [linked, link] = useState(false),
    [follow, attach] = useState(false),
    [medals, metal] = useState(true)
  const [top, limit] = useState('0')
  const ids = useSelectionStore((s) => s.clipIds),
    plan = useTitles((s) => s.plan),
    tracks = active(p).tracks.filter((t) => t.kind === 'video')
  function build() {
    try {
      const rows =
        source === 'plain' || source === 'json' || source === 'csv'
          ? parseRows(text, source)
          : sources(p, source, ids, from)
      const selected = +top ? rows.slice(0, +top) : rows
      draft(selected, {
        start,
        duration,
        kind: kinds.find((k) => k === kind),
        track: track || undefined,
        template: id ? +id : undefined,
        brand: brands.find((b) => b.id === kit),
        animation: motion ? +motion : undefined,
        medals,
        reverse,
        linked,
        follow
      })
    } catch {
      reset()
      warn()
    }
  }
  const items = plan?.generatedTitles ?? []
  return (
    <div className={css.body} data-title-batch="">
      <fieldset disabled={!!plan}>
        <Pick
          label={l(...ui55.common.uiInput)}
          value={source}
          options={modes}
          labels={l(
            'Plain text|JSON|CSV|Script|Timeline markers|Selected clips|Selected track|Entire sequence',
            '일반 텍스트|JSON|CSV|대본|마커|선택 클립|선택 트랙|전체 시퀀스'
          ).split('|')}
          on={mode}
        />
        {source === 'track' && (
          <Pick
            label={l(...ui55.common.uiSource)}
            value={from}
            options={tracks.map((t) => t.id)}
            labels={tracks.map((t) => t.name)}
            on={src}
          />
        )}
        {['plain', 'json', 'csv'].includes(source) && (
          <>
            <textarea
              aria-label={l(...ui55.titles.uiTitleData)}
              rows={6}
              placeholder={
                source === 'plain'
                  ? l(...ui55.titles.uiOneTitlePerLine)
                  : source === 'csv'
                    ? 'rank,title,value,unit,description'
                    : '[{"title":"BARA STUDIO"}]'
              }
              value={text}
              onChange={(e) => input(e.target.value)}
            />
            <button
              onClick={async () => {
                const r = await window.studio!.titleAssets('data')
                if (typeof r === 'object' && 'data' in r) {
                  input(r.data)
                  mode(r.format)
                } else if (r === 'failed') warn()
              }}
            >
              {l(...ui55.titles.uiImportCSVJSONOrTXT)}
            </button>
          </>
        )}
        <Pick
          label={l(...ui55.common.uiContent)}
          options={['', ...kinds]}
          value={kind}
          labels={l(
            'Auto|Opening|Chapter|Section|Ranking|Number|Lower third|Card|Source|Closing|Callout',
            '자동|도입|장|섹션|순위|숫자|하단 자막|카드|출처|마무리|설명선'
          ).split('|')}
          on={type}
        />
        <Pick
          label={l(...ui55.common.uiTemplate)}
          value={id}
          options={['', ...catalog.map((t) => String(t.id))]}
          labels={[l(...ui55.common.uiAutomatic), ...catalog.map((t) => (ko ? t.ko : t.name))]}
          on={template}
        />
        <Pick
          label={l(...ui55.common.uiBrand)}
          value={kit}
          options={['', ...brands.map((b) => b.id)]}
          labels={['—', ...brands.map((b) => b.name)]}
          on={brand}
        />
        <Pick
          label={l(...ui55.common.uiAnimation)}
          value={motion}
          options={['', ...names.map((_, i) => String(i + 1))]}
          labels={['—', ...(ko ? korean : names)]}
          on={anim}
        />
        <Pick
          label={l(...ui55.titles.uiDestination)}
          value={track}
          options={['', ...tracks.map((t) => t.id)]}
          labels={['Auto · V4', ...tracks.map((t) => t.name + (t.locked ? ' 🔒' : ''))]}
          on={to}
        />
        <Num label={l(...ui55.common.uiStartFrame)} value={start} max={999999999} on={at} />
        <Num label={l(...ui55.titles.uiFramesPerTitle)} value={duration} min={1} max={99999999} on={len} />
        <Pick
          label={l(...ui55.common.uiRanking)}
          value={top}
          options={['0', '3', '5', '10', '20']}
          labels={[l(...ui55.titles.uiAllRows), 'TOP 3', 'TOP 5', 'TOP 10', 'TOP 20']}
          on={limit}
        />
        <Toggle label={l(...ui55.titles.uiReverseOrder)} value={reverse} on={flip} />
        <Toggle label={l(...ui55.titles.uiMedals)} value={medals} on={metal} />
        <Toggle label={l(...ui55.titles.uiFollowCamera)} value={follow} on={attach} />
        <Toggle label={l(...ui55.titles.uiLinkBrand)} value={linked} on={link} />
      </fieldset>
      {!plan ? (
        <button className={css.primary} data-title-generate="" onClick={build}>
          {l(...ui55.common.uiGeneratePreview)}
        </button>
      ) : (
        <>
          <div data-title-stats="" className={css.stats}>
            <strong>
              {l(...ui55.titles.uiTitles)} {items.length}　{l(...ui55.titles.uiGraphics)}{' '}
              {plan.generatedGraphics.length}
            </strong>
            <span>
              {plan.targetTrackIds.join(', ')} ·{' '}
              {plan.templateIds.map((id) => l(catalog[id - 1].name, catalog[id - 1].ko)).join(', ')}
            </span>
            {!!items.length && (
              <span>
                {Math.min(...items.map((c) => c.startFrame))}–
                {Math.max(...items.map((c) => c.startFrame + c.durationFrames))} f
              </span>
            )}
            <span>
              {l(...ui55.common.uiConflicts)} {plan.conflicts.length}　{plan.conflicts.slice(0, 6).join(', ')}
            </span>
            {!!plan.warnings.length && (
              <small className={css.warn}>
                {l(...ui55.titles.uiCheck)}{' '}
                {Array.from(new Set(plan.warnings))
                  .map((k) =>
                    l(
                      k,
                      (
                        {
                          font: '글꼴',
                          image: '이미지',
                          value: '수치',
                          rank: '순위',
                          camera: '카메라',
                          overflow: '넘침'
                        } as Record<string, string>
                      )[k] ?? k
                    )
                  )
                  .join(' · ')}
              </small>
            )}
          </div>
          <div className={css.row}>
            <button onClick={reset}>{l(...ui55.common.uiCancel)}</button>
            <button className={css.primary} disabled={!plan.validationResult} onClick={apply}>
              {l(...ui55.common.uiApplyAll)}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
