import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { korean } from './labels'
import { useState, useMemo, useRef } from 'react'
import { useLabel } from '../components/engine/state'
import { useProjectStore as projects, useSelectionStore } from '../stores/editor'
import {
  nameOf,
  kinds,
  seconds,
  tempo,
  statuses,
  terms,
  type Item,
  type Note,
  type Rights
} from '../../../shared/library/model'
import { words, similar } from '../../../shared/library/search'
import { spaces, categories, moods, genres, instruments } from '../../../shared/library/labels'
import { grid, tapTempo } from '../../../shared/library/analysis'
import { modes, syncBeats } from '../../../shared/library/beats'
import { warnings, used, credits } from '../../../shared/library/credits'
import { call, patch, useSounds, select, fail, commit, setNote, collect, message } from './state'
import { Num, Pick, Check, labelKind, Scrub, duration } from './Fields'
import { usePlayer, seek, stop, volume, listen } from './player'
function Tags({
  value,
  change,
  list,
  title
}: {
  value: string[]
  change: (v: string[]) => void
  list: string[]
  title: string
}) {
  const [raw, set] = useState(value.join(', '))
  const update = (s: string) => {
    set(s)
    change(words(s))
  }
  return (
    <details>
      <summary>
        {title} · {value.join(' / ') || '＋'}
      </summary>
      <input value={raw} placeholder="A, B, C" onChange={(e) => update(e.target.value)} />
      <div className="sl-buttons">
        {list.map((t) => (
          <button
            key={t}
            aria-pressed={value.includes(t)}
            onClick={() =>
              update((value.includes(t) ? value.filter((v) => v !== t) : [...value, t]).join(', '))
            }
          >
            {t}
          </button>
        ))}
      </div>
    </details>
  )
}
export function Info({ a }: { a: Item }) {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    db = useSounds((s) => s.db),
    details = useSounds((s) => s.detail),
    selected = useSounds((s) => s.selected)
  const [n, put] = useState(a.note)
  const set = (v: Partial<Note>) => put({ ...n, ...v }),
    m = (details ?? a).asset.metadata,
    meta = (details ?? a).meta
  const near = useMemo(() => similar(db.items, a).filter((x) => x.score > 0), [db, a])
  const pre = a.provider === 'Project',
    group = Object.entries(categories).find(([key]) => key === n.category)?.[1] ?? []
  return (
    <>
      <Scrub a={a} />
      <div className="sl-buttons">
        <button
          className="primary"
          data-testid="sl-analysis"
          onClick={() => void call({ op: 'analyze', ids: [a.id, ...selected.filter((id) => id !== a.id)] })}
        >
          {l(...ui55.library.uiAnalyze)} · {selected.length || 1}
        </button>
        <button onClick={() => patch({ tab: 'Beats' })}>{l(...ui55.library.uiTempoBeats)}</button>
        <button onClick={() => patch({ tab: 'Rights' })} className={warnings(n.rights).length ? 'warn' : ''}>
          {l(n.rights.status, korean(n.rights.status))}
        </button>
      </div>
      <div className="sl-fields">
        <label>
          {l(...ui55.common.uiTitle)}
          <input
            aria-label={uiText55('locTitle')}
            value={n.title}
            placeholder={nameOf(a)}
            onChange={(e) => set({ title: e.target.value })}
          />
        </label>
        <Pick
          label={l(...ui55.common.uiType)}
          value={n.kind}
          list={kinds}
          names={kinds.map((x) => l(x, labelKind(x)))}
          change={(kind) => set({ kind })}
        />
        <label>
          {l(...ui55.library.uiCategory)}
          <input list="sl-groups" value={n.category} onChange={(e) => set({ category: e.target.value })} />
        </label>
        <datalist id="sl-groups">
          {(n.kind === 'Ambience' ? spaces : Object.keys(categories)).map((v) => (
            <option key={v}>{v}</option>
          ))}
        </datalist>
        <label>
          {l(...ui55.library.uiSubcategory)}
          <input
            list="sl-types"
            value={n.subcategory}
            onChange={(e) => set({ subcategory: e.target.value })}
          />
        </label>
        <label>
          {l(...ui55.library.uiMusicalKey)}
          <input
            value={n.key ?? ''}
            placeholder={a.summary?.key ?? '—'}
            onChange={(e) => set({ key: e.target.value || undefined })}
          />
        </label>
        <datalist id="sl-types">
          {group.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </datalist>
      </div>
      <label>
        {l(...ui55.common.uiDescription)}
        <input value={n.description} onChange={(e) => set({ description: e.target.value })} />
      </label>
      <Tags title={l(...ui55.common.uiTags)} list={[]} value={n.tags} change={(tags) => set({ tags })} />
      <Tags title={l(...ui55.library.uiMood)} list={moods} value={n.mood} change={(mood) => set({ mood })} />
      <Tags
        title={l(...ui55.library.uiGenre)}
        list={genres}
        value={n.genre}
        change={(genre) => set({ genre })}
      />
      <Tags
        title={l(...ui55.library.uiInstruments)}
        list={instruments}
        value={n.instruments}
        change={(instruments) => set({ instruments })}
      />
      <Tags
        title={l(...ui55.common.uiScene)}
        list={spaces}
        value={n.scene}
        change={(scene) => set({ scene })}
      />
      <div className="sl-buttons">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <button key={i} className={i && i <= n.rating ? 'gold' : ''} onClick={() => set({ rating: i })}>
            {i ? '★' : '×'}
          </button>
        ))}
        <button data-testid="sl-save-info" className="primary" onClick={() => setNote(a, n)}>
          {l(...ui55.library.uiSaveDetails)}
        </button>
      </div>
      <details>
        <summary>
          {l(...ui55.library.uiFileMetadata)} · {m.sampleRate ?? '—'} Hz · {m.channels ?? '—'} ch
        </summary>
        <p>{a.asset.absolutePath}</p>
        <dl>
          {Object.entries({
            ...meta,
            codec: m.codec,
            bitrate: m.bitrate,
            bitDepth: m.bitDepth,
            bytes: a.asset.bytes,
            modified: a.asset.modifiedAt,
            provider: a.provider,
            usage: a.uses,
            last: a.last,
            SHA256: a.hash
          }).map(([k, v]) => (
            <div key={k}>
              <dt>{l(k, korean(k))}</dt>
              <dd>{String(v ?? '') || '—'}</dd>
            </div>
          ))}
        </dl>
      </details>
      <div className="sl-buttons">
        {pre ? (
          <button onClick={() => void call({ op: 'item', id: a.id, action: 'collect' })}>
            {l(...ui55.library.uiAddToPersonalLibrary)}
          </button>
        ) : (
          <>
            <button onClick={() => void collect(selected.length ? selected : [a.id]).catch(fail)}>
              {l(...ui55.library.uiLinkToProject)}
            </button>
            <button onClick={() => void collect(selected.length ? selected : [a.id], true).catch(fail)}>
              {l(...ui55.library.uiCopyIntoProject)}
            </button>
            <button onClick={() => void call({ op: 'item', action: 'relink', id: a.id })}>
              {l(...ui55.common.uiRelink)}
            </button>
          </>
        )}
        <button onClick={() => void call({ op: 'item', action: 'reveal', id: a.id })}>
          {l(...ui55.library.uiReveal)}
        </button>
        {a.asset.extension === '.wav' && (
          <button onClick={() => void call({ op: 'item', action: 'wav', id: a.id })}>
            {l(...ui55.library.uiSaveWAV)}
          </button>
        )}
        {!pre && (
          <details>
            <summary>{l(...ui55.library.uiRemoveEntry)}</summary>
            <button onClick={() => void call({ op: 'item', action: 'remove', id: a.id })}>
              {l(...ui55.library.uiConfirmKeepOriginal)}
            </button>
          </details>
        )}
      </div>
      {near.length > 0 && (
        <>
          <h4>{l(...ui55.library.uiSimilarSounds)}</h4>
          <div className="sl-buttons">
            {near.map((v) => (
              <button key={v.a.id} onClick={() => select(v.a)}>
                {nameOf(v.a)}
              </button>
            ))}
          </div>
        </>
      )}
    </>
  )
}
export function Beats({ a }: { a: Item }) {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    analysis = useSounds((s) => s.analysis),
    policy = useSounds((s) => s.db.prefs.policy)
  const [n, put] = useState(a.note),
    [every, interval] = useState(1),
    [strong, only] = useState(false),
    [index, pick] = useState(0),
    [mode, action] = useState<(typeof modes)[number]>('Markers'),
    [offset, shift] = useState(0),
    [from, start] = useState(0)
  const set = (v: Partial<Note>) => put({ ...n, ...v }),
    taps = useRef<number[]>([]),
    d = seconds(a),
    b = n.bpm ?? analysis?.bpm ?? tempo(a),
    beats = n.beats ?? analysis?.beats ?? [],
    sections = n.sections ?? analysis?.sections ?? [],
    beat = beats[index]
  const info = analysis ?? a.summary
  function change(v: number) {
    if (!n.locked && v >= 10 && v <= 500) set({ bpm: v })
  }
  function sync() {
    try {
      const { project, revision } = projects.getState()
      commit(
        syncBeats(project, revision, useSelectionStore.getState().clipIds, beats, mode, offset, every, strong)
      )
      message('Applied', '적용됨')
    } catch (e) {
      fail(e)
    }
  }
  return (
    <>
      <Scrub a={{ ...a, note: n }} />
      {sections.length > 0 && (
        <div className="sl-sections" aria-label={l(...ui55.common.uiSections)}>
          {sections.map((part, j) => (
            <button
              key={j}
              style={{ left: (part.start / d) * 100 + '%', width: ((part.end - part.start) / d) * 100 + '%' }}
              title={part.name + ' · ' + duration(part.start) + ' – ' + duration(part.end)}
              onClick={() => {
                stop()
                volume({ current: part.start, from: part.start, to: part.end })
                void listen(a, policy)
              }}
            >
              {part.name}
            </button>
          ))}
        </div>
      )}
      <div className="sl-buttons">
        <button className="primary" onClick={() => void call({ op: 'analyze', ids: [a.id], start: from })}>
          {l(...ui55.library.uiAnalyzeBPM)}
        </button>
        <button onClick={() => start(usePlayer.getState().current)}>
          {l(...ui55.library.uiAnalyzeFromCursor)}
        </button>
        <button onClick={() => start(0)}>{duration(from)} ×</button>
      </div>
      {info && (
        <p>
          {l(...ui55.common.uiEstimated)} · {info.bpm ?? '—'} BPM · {Math.round(info.confidence * 100)}% ·{' '}
          {info.key ?? '—'} {Math.round(info.keyConfidence * 100)}%<br />
          {duration(info.start ?? 0)} — {duration((info.start ?? 0) + info.duration)} ·{' '}
          {analysis?.alternatives.join(' / ')}
          <br />
          Peak {info.peak.toFixed(2)} dB · RMS {info.rms.toFixed(1)} dB · {info.lufs?.toFixed(1) ?? '—'} LUFS
          · {info.truePeak?.toFixed(1) ?? '—'} dBTP · {l(...ui55.common.uiEnergy)} {info.energy} · DR{' '}
          {analysis?.dynamic.toFixed(1) ?? '—'} · {l(...ui55.common.uiSilence)}{' '}
          {analysis?.silence.length ?? '—'}
        </p>
      )}
      <div className="sl-fields">
        <Num label="BPM" value={b ?? 0} change={change} min={10} max={500} disabled={n.locked} />
        <Check
          label={l(...ui55.library.uiLockBPM)}
          value={n.locked}
          change={(locked) => set({ locked, bpm: b })}
        />
      </div>
      <div className="sl-buttons">
        {[0.5, 2].map((f) => (
          <button key={f} disabled={!b || n.locked} onClick={() => change(b! * f)}>
            ×{f}
          </button>
        ))}
        <button
          disabled={n.locked}
          onClick={() => {
            const list = taps.current,
              now = performance.now() / 1000
            if (now - (list.at(-1) ?? 0) > 4) list.length = 0
            list.push(now)
            change(tapTempo(list) ?? 0)
          }}
        >
          Tap
        </button>
        <button
          disabled={!b}
          onClick={() => {
            if (b) set({ beats: grid(b, d, usePlayer.getState().from) })
          }}
        >
          {l(...ui55.library.uiGridFromI)}
        </button>
        <button onClick={() => set({ beats: analysis?.beats })}>{l(...ui55.library.uiDetected)}</button>
        <button onClick={() => set({ beats: analysis?.onsets })}>Onset</button>
        <button onClick={() => set({ beats: [] })}>{l(...ui55.common.uiClear)}</button>
      </div>
      <p>
        {beats.length} {l(...ui55.library.uiBeats)} · {b ? (60 / b).toFixed(4) : '—'} s ·{' '}
        {beat ? Math.round(beat.confidence * 100) + '%' : ''}
      </p>
      <div className="sl-fields">
        <Num
          label="#"
          value={index + 1}
          step={1}
          min={1}
          max={beats.length || 1}
          change={(v) => {
            pick(v - 1)
            if (beats[v - 1]) seek(a, policy, beats[v - 1].at)
          }}
        />
        {beat && (
          <Num
            label="s"
            value={Number(beat.at.toFixed(4))}
            max={d}
            change={(at) =>
              set({
                beats: beats
                  .map((v, i) => (i === index ? { ...v, at, confidence: 0 } : v))
                  .sort((x, y) => x.at - y.at)
              })
            }
          />
        )}
      </div>
      <div className="sl-buttons">
        <button
          onClick={() =>
            set({
              beats: [...beats, { at: usePlayer.getState().current, strong, confidence: 0 }].sort(
                (x, y) => x.at - y.at
              )
            })
          }
        >
          {l(...ui55.library.uiAddAtCursor)}
        </button>
        <button onClick={() => set({ beats: beats.filter((_, i) => i !== index) })}>
          {l(...ui55.library.uiRemoveBeat)}
        </button>
        <button
          disabled={!beat}
          aria-pressed={beat?.strong}
          onClick={() => set({ beats: beats.map((v, i) => (i === index ? { ...v, strong: !v.strong } : v)) })}
        >
          {l(...ui55.common.uiStrong)}
        </button>
      </div>
      <details>
        <summary>
          {l(...ui55.library.uiStructureEstimated)} · {sections.length}
        </summary>
        {sections.map((v, i) => {
          const update = (p: Partial<typeof v>) =>
            set({ sections: sections.map((s, j) => (j === i ? { ...s, ...p, manual: true } : s)) })
          return (
            <div key={i}>
              <input value={v.name} onChange={(e) => update({ name: e.target.value })} />
              <div className="sl-fields">
                <Num label="I" value={v.start} max={v.end - 0.001} change={(start) => update({ start })} />
                <Num
                  label="O"
                  value={v.end}
                  min={v.start + 0.001}
                  max={d}
                  change={(end) => update({ end })}
                />
              </div>
              <button onClick={() => set({ loop: [v.start, v.end] })}>
                {l(...ui55.library.uiUseForLoop)}
              </button>
            </div>
          )
        })}
      </details>
      <p>
        {l(...ui55.common.uiLoop)} · {n.loop?.map((s) => s.toFixed(3)).join(' – ') ?? '—'}
      </p>
      <div className="sl-buttons">
        <button
          onClick={() => {
            const { from, to } = usePlayer.getState()
            set({ loop: [from, to || d] })
          }}
        >
          I → O
        </button>
        <button
          disabled={!n.loop}
          onClick={() => {
            if (n.loop) {
              stop()
              volume({ current: n.loop[0], from: n.loop[0], to: n.loop[1], loop: true })
              void listen(a, policy)
            }
          }}
        >
          {l(...ui55.library.uiAuditionLoop)}
        </button>
        <button disabled={!info?.suggested} onClick={() => set({ loop: info?.suggested })}>
          {l(...ui55.library.uiCandidate)}
        </button>
        <button aria-label={uiText55('aRemove')} onClick={() => set({ loop: undefined })}>
          ×
        </button>
        <button className="primary" onClick={() => setNote(a, n)}>
          {l(...ui55.library.uiSaveBeatEdits)}
        </button>
      </div>
      <h4>{l(...ui55.library.uiTimelineSync)}</h4>
      <Pick
        label={l(...ui55.common.uiTarget2)}
        list={modes}
        value={mode}
        names={l(
          'Markers|Clip start|Cut|Transition|Title|Camera clip|Effect|Remove markers',
          '박자 마커|클립 시작|컷|전환|제목|카메라 클립|효과음|마커 삭제'
        ).split('|')}
        change={action}
      />
      <div className="sl-fields">
        <Num label={l(...ui55.library.uiEvery)} min={1} step={1} value={every} change={interval} />
        <Num label={l(...ui55.library.uiOffset)} min={-86400} value={offset} change={shift} />
      </div>
      <Check label={l(...ui55.library.uiStrongOnly)} value={strong} change={only} />
      <button data-testid="sl-sync" onClick={sync}>
        {l(...ui55.library.uiApplyToTimeline)}
      </button>
    </>
  )
}
export function RightsEditor({ a }: { a?: Item }) {
  const l = useLabel(),
    p = projects((s) => s.project),
    db = useSounds((s) => s.db)
  const list = used(p, db.items),
    [r, change] = useState(a?.note.rights)
  const set = (v: Partial<Rights>) => r && change({ ...r, ...v })
  return (
    <>
      <h4>
        {l(...ui55.library.uiUsedInSequence)} · {list.length}
      </h4>
      <p>{l(...ui55.library.uiCheckTermsWithTheSourceUsage)}</p>
      {list.map((v) => (
        <p key={v.asset.id} className={warnings(v.note.rights).length ? 'warn' : ''}>
          {nameOf(v)} · {l(v.note.rights.status, korean(v.note.rights.status))}{' '}
          {warnings(v.note.rights)
            .filter((w) => w !== v.note.rights.status)
            .map((w) => l(w, korean(w)))
            .join(' ')}
        </p>
      ))}
      <div className="sl-buttons">
        <button
          onClick={() =>
            void navigator.clipboard
              .writeText(credits(list))
              .then(() => message('Copied', '복사됨'))
              .catch(fail)
          }
        >
          {l(...ui55.library.uiCopyCredits)}
        </button>
        {(['txt', 'public', 'csv'] as const).map((format) => (
          <button
            key={format}
            data-testid={'sl-' + format}
            onClick={() =>
              void call({
                op: 'export',
                format,
                content: credits(list, format === 'public' ? 'public' : format === 'csv')
              })
            }
          >
            {format === 'txt'
              ? l(...ui55.library.uiCreditsTXT)
              : format === 'public'
                ? l(...ui55.library.uiCreditsCSV)
                : l(...ui55.library.uiLicenseCSV)}
          </button>
        ))}
      </div>
      {a && r && (
        <>
          <h4>{nameOf(a)}</h4>
          <p className="warn">
            {warnings(r)
              .map((w) => l(w, korean(w)))
              .join(' · ')}
          </p>
          <Pick
            label={l(...ui55.library.uiLicenseStatus)}
            value={r.status}
            list={statuses}
            change={(status) => set({ status })}
          />
          <Check
            label={l(...ui55.library.uiAttributionRequired)}
            value={r.credit}
            change={(credit) => set({ credit })}
          />
          {(
            [
              'creator',
              'source',
              'url',
              'license',
              'link',
              'attribution',
              'downloaded',
              'expires',
              'notes'
            ] as const
          ).map((key, i) => (
            <label key={key}>
              {l(
                key,
                [
                  '제작자',
                  '출처',
                  '원본 주소',
                  '라이선스',
                  '약관 링크',
                  '표기 문구',
                  '다운로드 일자',
                  '만료일',
                  '메모'
                ][i]
              )}
              <input value={r[key]} onChange={(e) => set({ [key]: e.target.value })} />
            </label>
          ))}
          {(['commercial', 'modification'] as const).map((key, i) => (
            <Pick
              key={key}
              label={l(key, i ? '수정 허용' : '상업 사용')}
              list={terms}
              value={r[key]}
              change={(v) => set({ [key]: v })}
            />
          ))}
          <p>{r.evidence}</p>
          <div className="sl-buttons">
            <button
              disabled={a.provider === 'Project'}
              onClick={() =>
                void call({ op: 'item', action: 'evidence', id: a.id }).then((v) => {
                  if (v.evidence) set({ evidence: v.evidence })
                })
              }
            >
              {l(...ui55.library.uiAttachEvidence)}
            </button>
            <button className="primary" onClick={() => setNote(a, { ...a.note, rights: r })}>
              {l(...ui55.library.uiSaveLicense)}
            </button>
          </div>
        </>
      )}
    </>
  )
}
