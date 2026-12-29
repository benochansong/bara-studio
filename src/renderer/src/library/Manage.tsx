import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useMemo, useState } from 'react'
import { useLabel } from '../components/engine/state'
import {
  all,
  kinds,
  statuses,
  formats,
  nameOf,
  type Collection,
  type Filter,
  type Options,
  type Item
} from '../../../shared/library/model'
import { moods, genres, instruments, examples } from '../../../shared/library/labels'
import { words } from '../../../shared/library/search'
import { Check, Num, Pick, labelKind } from './Fields'
import { call, patch, useSounds, select } from './state'
export function Import() {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    o = useSounds((s) => s.options),
    db = useSounds((s) => s.db),
    cache = useSounds((s) => s.cache)
  const set = (v: Partial<Options>) => patch({ options: { ...o, ...v } })
  const [dict, change] = useState(db.prefs.synonyms.map((v) => v.join('=')).join('\n'))
  const prefs = (v: Partial<typeof db.prefs>) => void call({ op: 'prefs', value: { ...db.prefs, ...v } })
  return (
    <>
      <h4>{l(...ui55.library.uiLocalFiles)}</h4>
      <div className="sl-buttons">
        {(['files', 'folder', 'register'] as const).map((mode, i) => (
          <button
            key={mode}
            data-testid={'sl-' + mode}
            disabled={!o.extensions.length}
            className={i === 2 ? 'primary' : ''}
            onClick={() => void call({ op: 'import', options: o, mode })}
          >
            {l(['Files', 'Folder', 'Register folder'][i], ['파일', '폴더', '폴더 등록'][i])}
          </button>
        ))}
      </div>
      <div className="sl-fields">
        <Pick
          label={l(...ui55.common.uiType)}
          value={o.kind}
          list={kinds}
          names={kinds.map((s) => l(s, labelKind(s)))}
          change={(kind) => set({ kind })}
        />
        <Pick
          label={l(...ui55.common.uiDuplicates)}
          value={o.duplicates}
          list={['skip', 'separate', 'merge']}
          names={l(...ui55.library.uiKeepSeparateMerge).split(' · ')}
          change={(duplicates) => set({ duplicates })}
        />
        {(['recursive', 'metadata', 'wave', 'bpm', 'watch', 'copy'] as const).map((key, i) => (
          <Check
            key={key}
            value={o[key]}
            change={(v) => set({ [key]: v })}
            label={l(
              [
                'Subfolders',
                'Read tags',
                'Waveform',
                'Analyze BPM',
                'Watch registered folder',
                'Copy into saved project'
              ][i],
              ['하위 폴더', '태그 읽기', '파형 생성', 'BPM 분석', '등록 폴더 감시', '저장된 프로젝트로 복사'][
                i
              ]
            )}
          />
        ))}
      </div>
      <div className="sl-buttons">
        {formats.map((x) => (
          <button
            key={x}
            aria-pressed={o.extensions.includes(x)}
            onClick={() =>
              set({
                extensions: o.extensions.includes(x)
                  ? o.extensions.filter((a) => a !== x)
                  : [...o.extensions, x]
              })
            }
          >
            {x.toUpperCase()}
          </button>
        ))}
      </div>
      <p>{l(...ui55.library.uiFilesStayInPlaceRemovingA)}</p>
      {db.folders.map((f) => (
        <div key={f.id}>
          <p>{f.path}</p>
          <div className="sl-buttons">
            {(['scan', 'watch', 'reveal', 'remove'] as const).map((a, i) => (
              <button
                key={a}
                aria-pressed={a === 'watch' && f.options.watch}
                onClick={() => void call({ op: 'folder', id: f.id, action: a })}
              >
                {l(
                  ['Rescan', 'Watch', 'Reveal', 'Unregister'][i],
                  ['새로고침', '감시', '폴더 열기', '등록 해제'][i]
                )}
              </button>
            ))}
          </div>
        </div>
      ))}
      <h4>{l(...ui55.library.uiPreferences)}</h4>
      <Check
        label={l(...ui55.library.uiAutoplayOnSelection)}
        value={db.prefs.auto}
        change={(auto) => prefs({ auto })}
      />
      <Pick
        label={l(...ui55.library.uiDuringAudition)}
        list={['pause', 'along', 'dim']}
        value={db.prefs.policy}
        names={l(
          'Pause timeline|Alongside|Dim timeline',
          '타임라인 정지|함께 듣기|타임라인 음량 줄이기'
        ).split('|')}
        change={(policy) => prefs({ policy })}
      />
      <Num
        label={l(...ui55.library.uiAnalysisCacheMB)}
        value={db.prefs.limit}
        min={8}
        max={2048}
        step={1}
        change={(limit) => prefs({ limit })}
      />
      <button onClick={() => void call({ op: 'purge' }).then(() => patch({ analysis: undefined }))}>
        {l(...ui55.library.uiClearAnalysisCache)} · {(cache / 1048576).toFixed(2)} MB
      </button>
      <label>
        {l(...ui55.library.uiSynonymsOneGroupPerLine)}
        <textarea value={dict} placeholder={uiText55('aSynonyms')} onChange={(e) => change(e.target.value)} />
      </label>
      <button
        onClick={() =>
          prefs({
            synonyms: dict.split('\n').flatMap((v) => {
              const [a, b] = v.split('=')
              return a && b ? [[a.trim(), b.trim()] as [string, string]] : []
            })
          })
        }
      >
        {l(...ui55.library.uiSaveDictionary)}
      </button>
    </>
  )
}
export function Filters() {
  const l = useLabel(),
    f = useSounds((s) => s.filter),
    db = useSounds((s) => s.db)
  const set = (v: Partial<Filter>) => patch({ filter: { ...f, ...v } })
  return (
    <>
      <div className="sl-buttons">
        <button onClick={() => patch({ filter: all, category: 'all' })}>{l(...ui55.common.uiReset)}</button>
        <button onClick={() => patch({ tab: 'Sets' })}>{l(...ui55.library.uiSaveAsSmartCollection)}</button>
      </div>
      <Pick
        label={l(...ui55.common.uiType)}
        value={f.kind}
        list={['', ...kinds]}
        names={[l(...ui55.common.uiAll), ...kinds.map((s) => l(s, labelKind(s)))]}
        change={(kind) => set({ kind })}
      />
      {(['seconds', 'tempo', 'energy'] as const).map((key, j) => {
        const presets = [[0, 1, 5, 15, 30, 60, 180, 300], [0, 60, 80, 100, 120, 140, 160], []][j],
          name = [l(...ui55.common.uiDurationS), 'BPM', l(...ui55.common.uiEnergy)][j]
        return (
          <div key={key}>
            <h4>{name}</h4>
            <div className="sl-buttons">
              {presets.map((n, i) => (
                <button key={n} onClick={() => set({ [key]: [n, presets[i + 1] ?? 0] })}>
                  {n}
                  {presets[i + 1] ? '–' + presets[i + 1] : '+'}
                </button>
              ))}
            </div>
            <div className="sl-fields">
              {[0, 1].map((i) => (
                <Num
                  key={i}
                  value={f[key][i]}
                  label={i ? l(...ui55.common.uiMax) : l(...ui55.common.uiMin)}
                  change={(v) => set({ [key]: i ? [f[key][0], v] : [v, f[key][1]] })}
                />
              ))}
            </div>
          </div>
        )
      })}
      <div className="sl-fields">
        {(['rating', 'hz', 'channels'] as const).map((key, i) => (
          <Num
            key={key}
            value={f[key]}
            label={['★', 'Hz', l(...ui55.common.uiChannels)][i]}
            step={1}
            max={[5, 384000, 8][i]}
            change={(v) => set({ [key]: v })}
          />
        ))}
        <label>
          {l(...ui55.library.uiMusicalKey)}
          <input value={f.key} onChange={(e) => set({ key: e.target.value })} />
        </label>
      </div>
      <Pick
        label={l(...ui55.library.uiLicense)}
        value={f.status}
        list={['', ...statuses]}
        change={(status) => set({ status })}
      />
      <Pick
        label={l(...ui55.common.uiAnalysis)}
        value={f.analyzed}
        list={['', 'yes', 'no']}
        names={l('All|Analyzed|Pending', '전체|분석됨|미분석').split('|')}
        change={(analyzed) => set({ analyzed })}
      />
      <div className="sl-buttons">
        {(['favorite', 'loop', 'used'] as const).map((k, i) => (
          <Check
            key={k}
            value={f[k]}
            label={l(['Favorite', 'Loop', 'Used'][i], ['즐겨찾기', '반복', '사용 이력'][i])}
            change={(v) => set({ [k]: v })}
          />
        ))}
      </div>
      {(['mood', 'genre', 'instruments'] as const).map((k, i) => (
        <details key={k}>
          <summary>
            {l(['Mood', 'Genre', 'Instruments'][i], ['분위기', '장르', '악기'][i])} · {f[k].length}
          </summary>
          <input
            defaultValue={f[k].join(', ')}
            key={f[k].join()}
            placeholder={l(...ui55.library.uiCustomCommaSeparated)}
            onBlur={(e) => set({ [k]: words(e.target.value) })}
          />
          <div className="sl-buttons">
            {[Array.from(new Set([...db.prefs.moods, ...moods])), genres, instruments][i].map((v) => (
              <button
                key={v}
                aria-pressed={f[k].includes(v)}
                onClick={() => set({ [k]: f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v] })}
              >
                {k === 'mood' && db.prefs.moods.includes(v) ? '★ ' : ''}
                {v}
              </button>
            ))}
          </div>
          {k === 'mood' && (
            <button onClick={() => void call({ op: 'prefs', value: { ...db.prefs, moods: f.mood } })}>
              {l(...ui55.library.uiUseSelectedAsFavoriteMoods)}
            </button>
          )}
        </details>
      ))}
    </>
  )
}
export function Sets({ a }: { a?: Item }) {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    s = useSounds(),
    { db, filter } = s,
    sets = db.collections
  const [name, change] = useState(''),
    [id, pick] = useState(''),
    c = sets.find((x) => x.id === id)
  const ids = s.selected.filter((v) => !v.startsWith('p/'))
  function save(values: Collection[]) {
    void call({ op: 'collections', values })
  }
  function update(p: Partial<Collection>) {
    save(sets.map((v) => (v === c ? { ...v, ...p } : v)))
  }
  function add(smart: boolean) {
    const id = crypto.randomUUID()
    save([...sets, { id, name: name.trim(), ids: smart ? [] : ids, filter: smart ? filter : undefined }])
    pick(id)
  }
  const duplicates = useMemo(
    () => (a && a.hash ? db.items.filter((v) => v.hash === a.hash && v.id !== a.id) : []),
    [db, a]
  )
  return (
    <>
      <h4>
        {l(...ui55.library.uiCollections)} · {sets.length}
      </h4>
      <input
        placeholder={l(...ui55.library.uiCollectionName)}
        list="sl-names"
        value={name}
        onChange={(e) => change(e.target.value)}
      />
      <datalist id="sl-names">
        {examples.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </datalist>
      <div className="sl-buttons">
        <button disabled={!name.trim()} onClick={() => add(false)}>
          {l(...ui55.library.uiNew)} · {ids.length}
        </button>
        <button disabled={!name.trim()} onClick={() => add(true)}>
          {l(...ui55.library.uiSmartFilters)}
        </button>
        <button onClick={() => void call({ op: 'read' })}>{l(...ui55.common.uiImportJSON)}</button>
      </div>
      <select
        aria-label={uiText55('locCollection')}
        value={id}
        onChange={(e) => {
          pick(e.target.value)
          change(sets.find((v) => v.id === e.target.value)?.name ?? '')
        }}
      >
        <option value="">—</option>
        {sets.map((v) => (
          <option key={v.id} value={v.id}>
            {v.filter ? '◎ ' : ''}
            {v.name}
          </option>
        ))}
      </select>
      {c && (
        <div className="sl-buttons">
          {!c.filter && (
            <>
              <button onClick={() => update({ ids: [...new Set([...c.ids, ...ids])] })}>
                {l(...ui55.library.uiAddSelected)}
              </button>
              <button onClick={() => update({ ids: c.ids.filter((v) => !ids.includes(v)) })}>
                {l(...ui55.library.uiRemoveSelected)}
              </button>
            </>
          )}
          <button disabled={!name.trim()} onClick={() => update({ name: name.trim() })}>
            {l(...ui55.common.uiRename)}
          </button>
          <button onClick={() => save([...sets, { ...c, id: crypto.randomUUID(), name: c.name + ' (2)' }])}>
            {l(...ui55.common.uiDuplicate)}
          </button>
          <button
            onClick={() => {
              const rows = new Map(db.items.map((v) => [v.id, v.hash]))
              void call({
                op: 'export',
                format: 'collection',
                content: JSON.stringify({
                  version: 1,
                  collection: c,
                  hashes: c.ids.map((x) => rows.get(x)).filter(Boolean)
                })
              })
            }}
          >
            {l(...ui55.common.uiExportJSON2)}
          </button>
          <button
            onClick={() => {
              save(sets.filter((v) => v !== c))
              pick('')
              patch({ category: 'all' })
            }}
          >
            {l(...ui55.library.uiDeleteCollection)}
          </button>
        </div>
      )}
      <h4>
        {l(...ui55.library.uiSameContentAsSelection)} · {duplicates.length}
      </h4>
      {a &&
        duplicates.map((v) => (
          <div key={v.id}>
            <p>{v.asset.absolutePath}</p>
            <button onClick={() => select(v)}>{nameOf(v)}</button>
            <button
              disabled={
                a.provider === 'Project' || v.offline || a.asset.absolutePath === v.asset.absolutePath
              }
              onClick={() => void call({ op: 'reference', from: v.id, into: a.id })}
            >
              {l(...ui55.library.uiUseThisFileForSelection)}
            </button>{' '}
            <button
              disabled={a.provider === 'Project'}
              onClick={() => void call({ op: 'merge', from: v.id, into: a.id })}
            >
              {l(...ui55.library.uiMergeIntoSelection)}
            </button>
          </div>
        ))}
      <p>{l(...ui55.library.uiLibraryEntriesOnlyProjectLinksAnd)}</p>
    </>
  )
}
