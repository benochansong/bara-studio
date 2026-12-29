import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useState, type ReactNode } from 'react'
import type { Project } from '../../../shared/project'
import {
  kinds,
  type Config,
  type Link,
  type Scope,
  type Plan,
  type Block,
  type Issue
} from '../../../shared/sync/model'
import { useLabel } from '../components/engine/state'
import { program } from '../preview/transport'
import type { Analysis } from './Markers'
import { opName, kindNames, issueName } from './Labels'
function List({ n, item }: { n: number; item: (i: number) => ReactNode }) {
  const [top, scroll] = useState(0)
  const start = Math.max(0, Math.min(n - 1, Math.floor(top / 46) - 3))
  return (
    <div className="sy-list" onScroll={(e) => scroll(e.currentTarget.scrollTop)}>
      <div style={{ height: n * 46 }}>
        {Array.from({ length: Math.min(20, n - start) }, (_, i) => (
          <div key={start + i} style={{ top: (start + i) * 46 }}>
            {item(start + i)}
          </div>
        ))}
      </div>
    </div>
  )
}
function SceneEditor({
  b,
  c,
  patch,
  p
}: {
  b: Block
  c: Config
  patch: (v: Partial<Config>) => void
  p: Project
}) {
  const l = useLabel(),
    s = b.scene,
    link = c.links.find((a) => a.id === s.id) ?? { id: s.id, assets: [] }
  const set = (a: Partial<Link>) =>
    patch({ links: [...c.links.filter((x) => x.id !== s.id), { ...link, ...a }] })
  return (
    <div className="sy-scene">
      <label>
        {l(...ui55.sync.uiMusicTrimDB)}
        <input
          type="number"
          min="-36"
          max="0"
          value={link.musicDb ?? ''}
          placeholder="0"
          onChange={(e) => set({ musicDb: e.target.value === '' ? undefined : +e.target.value })}
        />
      </label>
      <select
        aria-label={l(...ui55.sync.uiSceneSoundCue)}
        value={link.effect ?? ''}
        onChange={(e) => set({ effect: e.target.value ? (e.target.value as Link['effect']) : undefined })}
      >
        <option value="">{l(...ui55.sync.uiNoNotification)}</option>
        <option value="success">{l(...ui55.sync.uiSuccess)}</option>
        <option value="warning">{l(...ui55.common.uiWarning)}</option>
      </select>
      <div className="sy-head">
        <b>
          {l(...ui55.sync.uiSceneLinks)} · {s.start}–{s.end} f
        </b>
        <label>
          {l(...ui55.common.uiLock)}
          <input
            type="checkbox"
            checked={link.locked ?? s.locked}
            onChange={(e) => set({ locked: e.target.checked })}
          />
        </label>
      </div>
      <small>{b.lines.map((a) => a.display || a.text).join(' ')}</small>
      <small>
        {[...new Set(s.sources)]
          .map(
            (k) =>
              ({
                tts: 'TTS',
                word: l(...ui55.common.uiWord),
                transcript: l(...ui55.sync.uiTranscript),
                approved: l(...ui55.common.uiApproved2),
                clip: l(...ui55.common.uiClip),
                manual: l(...ui55.sync.uiManual),
                estimated: l(...ui55.common.uiEstimated),
                caption: l(...ui55.common.uiCaption)
              })[k]
          )
          .join(' · ')}{' '}
        {s.confidence != null ? ' · ' + (100 * s.confidence).toFixed(1) + '%' : ''}
      </small>
      <div className="asr-tools">
        <select value={link.type ?? s.type} onChange={(e) => set({ type: e.target.value as Link['type'] })}>
          {kinds.map((v, i) => (
            <option value={v} key={v}>
              {kindNames(l)[i]}
            </option>
          ))}
        </select>
        <label>
          {l(...ui55.sync.uiStartF)}
          <input
            type="number"
            min="0"
            value={link.start ?? ''}
            placeholder={String(s.start)}
            onChange={(e) => set({ start: e.target.value === '' ? undefined : +e.target.value })}
          />
        </label>
      </div>
      <div className="asr-tools">
        <input
          maxLength={255}
          value={link.keyword ?? ''}
          onChange={(e) => set({ keyword: e.target.value || undefined })}
          placeholder={l(...ui55.sync.uiKeyword)}
        />
        <input
          maxLength={255}
          value={link.label ?? ''}
          onChange={(e) => set({ label: e.target.value || undefined })}
          placeholder={l(...ui55.common.uiTitle)}
        />
      </div>
      <select
        value=""
        onChange={(e) => {
          if (e.target.value) set({ assets: [...link.assets, e.target.value] })
        }}
      >
        <option value="">{l(...ui55.sync.uiLinkVideoOrImage)}</option>
        {p.mediaAssets
          .filter((m) => ['image', 'video'].includes(m.type))
          .map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
      </select>
      {link.assets.map((id, i) => (
        <button key={i} onClick={() => set({ assets: link.assets.filter((_, j) => i !== j) })}>
          {p.mediaAssets.find((a) => a.id === id)?.name ?? id} ×
        </button>
      ))}
      {!!link.assets.length && (
        <label>
          {l(...ui55.sync.uiSourceFocusS)}
          <input
            type="number"
            step=".1"
            value={link.focus ?? ''}
            onChange={(e) => set({ focus: e.target.value ? +e.target.value : undefined })}
          />
        </label>
      )}
    </div>
  )
}
const toggle = (a: string[], id: string) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id])
type Props = {
  p: Project
  c: Config
  patch: (a: Partial<Config>) => void
  scope: Scope
  limit: (s: Scope) => void
  data?: Analysis
  plan?: Plan
  index: number
  go: (n: number) => void
  tab: number
  show: (v: number) => void
}
export function Inspector({ p, c, patch, scope, limit, data, plan, index, go, tab, show }: Props) {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    blocks = data?.blocks ?? [],
    b = blocks[index],
    ops = plan?.ops ?? [],
    issues = plan?.issues ?? data?.issues ?? []
  const [ignore, hide] = useState<Issue[]>([])
  const shown = issues.filter((x) => !ignore.includes(x)).sort((a, b) => a.level.localeCompare(b.level))
  const summary = new Map<string, number>()
  for (const o of ops) summary.set(o.type, (summary.get(o.type) ?? 0) + 1)
  return (
    <aside className="asr-side sy-results">
      <div className="asr-tabs">
        {[blocks.length, ops.length, shown.length].map((n, i) => (
          <button key={i} data-testid={'sy-tab-' + i} aria-pressed={tab === i} onClick={() => show(i)}>
            {l('Scenes|Changes|Inspector', '장면|변경 내용|검사').split('|')[i]} · {n}
          </button>
        ))}
      </div>
      <div className="asr-tools">
        <select
          aria-label={l(...ui55.sync.uiComponents)}
          value={scope.only ?? ''}
          onChange={(e) => limit({ ...scope, only: (e.target.value as Scope['only']) || undefined })}
        >
          <option value="">{l(...ui55.sync.uiAllEnabled)}</option>
          <option value="subtitle">{l(...ui55.sync.uiSubtitlesOnly)}</option>
          <option value="motion">{l(...ui55.sync.uiMotionOnly)}</option>
          <option value="music">{l(...ui55.sync.uiMusicOnly)}</option>
        </select>
        <select
          aria-label={uiText55('locScope')}
          value={scope.mode}
          onChange={(e) => limit({ ...scope, mode: e.target.value as Scope['mode'] })}
        >
          {['all', 'selected', 'range', 'ripple', 'preserve'].map((k, i) => (
            <option value={k} key={k}>
              {
                l(
                  'Entire sequence|Selected scenes|Frame range|Ripple following|Keep duration',
                  '전체 시퀀스|선택 장면|프레임 범위|이후 장면 밀기|전체 길이 유지'
                ).split('|')[i]
              }
            </option>
          ))}
        </select>
        {scope.mode === 'range' &&
          [0, 1].map((i) => (
            <input
              key={i}
              type="number"
              min="0"
              value={scope.range?.[i] ?? 0}
              onChange={(e) => {
                const r: [number, number] = scope.range ? [...scope.range] : [0, 0]
                r[i] = +e.target.value
                limit({ ...scope, range: r })
              }}
            />
          ))}
        <small>
          {l(...ui55.common.uiSelected)} {scope.ids.length} · {l(...ui55.common.uiExcluded)}{' '}
          {scope.exclude.length}
        </small>
      </div>
      {!data && (
        <div className="asr-empty">
          <b>{l(...ui55.sync.uiAnalyzeYourSequence)}</b>
          <p>{l(...ui55.sync.uiChooseATimingSourceReviewEach)}</p>
        </div>
      )}
      {data && tab === 0 && (
        <>
          <List
            key={blocks.length}
            n={blocks.length}
            item={(i) => {
              const { scene: s, lines } = blocks[i],
                excluded = scope.exclude.includes(s.id)
              return (
                <>
                  <input
                    type="checkbox"
                    checked={scope.ids.includes(s.id)}
                    onChange={() => limit({ ...scope, ids: toggle(scope.ids, s.id) })}
                  />
                  <button aria-pressed={index === i} className="sy-row" onClick={() => go(i)}>
                    <b>
                      {i + 1} · {kindNames(l)[kinds.indexOf(s.type)]} · {s.start}–{s.end}
                    </b>
                    <small>{lines[0].display || lines[0].text}</small>
                  </button>
                  <button
                    aria-pressed={excluded}
                    onClick={() => limit({ ...scope, exclude: toggle(scope.exclude, s.id) })}
                  >
                    {excluded ? l(...ui55.sync.uiInclude) : l(...ui55.common.uiExclude)}
                  </button>
                </>
              )
            }}
          />
          {b && <SceneEditor {...{ p, c, patch, b }} />}
        </>
      )}
      {data &&
        tab === 1 &&
        (!plan ? (
          <small>{l(...ui55.sync.uiGenerateAPlanToInspectChanges)}</small>
        ) : (
          <>
            <div className="sy-summary">
              <b>
                {plan.old} → {plan.end} f
              </b>
              <span>
                {l(...ui55.common.uiTarget)} {plan.target} f
              </span>
              <span>
                {l(...ui55.sync.uiScenesAffected)}{' '}
                {new Set(ops.map((x) => x.scene).filter((x) => x !== 'global')).size}
              </span>
              <span>
                {l(...ui55.sync.uiMissing)} {plan.missing} f
              </span>
              {[...summary].map(([type, count]) => (
                <span key={type}>
                  {opName(l, type)} {count}
                </span>
              ))}
            </div>
            <List
              n={ops.length}
              item={(i) => {
                const x = ops[i]
                return (
                  <button className="sy-row" onClick={() => program.seek(x.at)}>
                    <b>
                      {x.track} · {opName(l, x.type)} {x.rate?.toFixed(3)}
                      {x.rate ? '×' : ''}
                    </b>
                    <small>
                      {x.before != null ? x.before + ' → ' : ''}
                      {x.at} + {x.length} f · {x.reason}
                    </small>
                  </button>
                )
              }}
            />
          </>
        ))}
      {data && tab === 2 && (
        <>
          <h3>
            {shown.length
              ? l(...ui55.sync.uiSelectAFindingToSeek)
              : plan
                ? l(...ui55.sync.uiChecksPassed)
                : l(...ui55.sync.uiGenerateAPlanForFullChecks)}
          </h3>
          <List
            key={shown.length}
            n={shown.length}
            item={(i) => {
              const x = shown[i]
              return (
                <>
                  <button
                    className={'sy-row sy-' + x.level}
                    onClick={() => {
                      program.seek(x.at)
                    }}
                  >
                    <b>
                      {x.at} · {issueName(l, x.code)}
                    </b>
                    <small>{x.detail}</small>
                  </button>
                  {x.scene && x.scene !== 'global' && (
                    <button
                      onClick={() => {
                        limit({ ...scope, exclude: [...new Set([...scope.exclude, x.scene!])] })
                        show(0)
                      }}
                    >
                      {l(...ui55.common.uiExclude)}
                    </button>
                  )}
                  {x.level !== 'critical' && (
                    <button onClick={() => hide([...ignore, x])}>{l(...ui55.sync.uiHide)}</button>
                  )}
                </>
              )
            }}
          />
          <div className="asr-tools">
            <button onClick={() => patch({ transition: 0 })}>{l(...ui55.sync.uiUseCuts)}</button>
            <button
              onClick={() =>
                patch({
                  master: 'narration',
                  target: data.natural / (p.settings.frameRate.num / p.settings.frameRate.den)
                })
              }
            >
              {l(...ui55.sync.uiMatchVoiceLength)}
            </button>
            <button onClick={() => hide([])}>{l(...ui55.sync.uiShowAll)}</button>
          </div>
        </>
      )}
    </aside>
  )
}
