import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { sequenceSettings, contentLength } from '../../../shared/project'
import { codes } from '../../../shared/subtitles/quality'
import { replaceCues } from '../../../shared/subtitles/edit'
import { dictionary, type Dictionary, type Cue } from '../../../shared/subtitles/model'
import { matches } from '../../../shared/subtitles/keywords'
import { reviseCue, time, toMS } from '../../../shared/subtitles/timing'
import type { Query, search } from '../../../shared/subtitles/search'
import { useLabel } from '../components/engine/state'
import { useTitles } from '../titles/state'
import { Pick, Toggle, Num, Group, Ink } from '../titles/Fields'
import { type Tab, useBook, useSub, set, pick, edit, fail, chosen, current } from './state'
import { job } from './jobs'
import { Design } from './Design'
import { Timing, Words } from './Timing'
import { Progress, Auto } from './Auto'
import { Tracks } from './Tracks'
import css from './subtitles.module.css'
export function Inspector({ tab }: { tab: Tab }) {
  return (
    <>
      <Progress />
      {tab === 'tracks' ? (
        <Tracks />
      ) : tab === 'search' ? (
        <Find />
      ) : tab === 'quality' ? (
        <Quality />
      ) : tab === 'timing' ? (
        <Timing />
      ) : tab === 'words' ? (
        <Words />
      ) : tab === 'auto' || tab === 'file' ? (
        <Auto file={tab === 'file'} />
      ) : (
        <Design motion={tab === 'effects'} />
      )}
    </>
  )
}
function jump(v: Cue) {
  set({ query: '', filter: 'all', speaker: '' })
  pick(v)
}
function Quality() {
  const uiText55 = useLocaleText()

  const { p, b, seq, r } = useBook(),
    { issues, speed, limits } = useSub(),
    l = useLabel()
  const [filter, select] = useState('all'),
    [page, go] = useState(0)
  const hits = issues.filter((v) => filter === 'all' || filter === v.severity)
  const all = new Map(b.tracks.flatMap((t) => t.cues.map((c) => [c.id, c] as const)))
  return (
    <>
      <button
        data-cue-check=""
        className={css.primary}
        onClick={() =>
          job(
            {
              kind: 'inspect',
              b,
              size: sequenceSettings(p),
              length: contentLength(seq),
              limits,
              speed,
              fonts: useTitles.getState().fonts,
              titles: seq.tracks.flatMap((t) => t.clips.filter((c) => c.type === 'text'))
            },
            (v) => {
              set({ issues: v.issues ?? [] })
              go(0)
            }
          )
        }
      >
        {l(...ui55.subtitles.uiCheckCaptions)}
      </button>
      <Group label={l(...ui55.subtitles.uiReadingSpeed)}>
        <div className={css.row}>
          {['한국어', 'English', '日本語', '中文'].map((name, i) => (
            <button
              key={name}
              onClick={() =>
                set({ speed: { ...speed, unit: i === 1 ? 'wpm' : 'gps', limit: [12, 180, 7, 8][i] } })
              }
            >
              {name}
            </button>
          ))}
        </div>
        <Pick
          label={l(...ui55.common.uiUnit)}
          value={speed.unit}
          options={['gps', 'cps', 'wpm'] as const}
          labels={l('Graphemes/s|Code points/s|Words/min', '초당 글자|초당 코드 포인트|분당 단어').split('|')}
          on={(unit) => set({ speed: { ...speed, unit, limit: unit === 'wpm' ? 180 : 12 } })}
        />
        <Num
          label={l(...ui55.subtitles.uiLimit)}
          min={1}
          max={1000}
          value={speed.limit}
          on={(limit) => set({ speed: { ...speed, limit } })}
        />
        <Toggle
          label={l(...ui55.subtitles.uiSpaces)}
          value={speed.spaces}
          on={(spaces) => set({ speed: { ...speed, spaces } })}
        />
        <Toggle
          label={l(...ui55.subtitles.uiPunctuation)}
          value={speed.punctuation}
          on={(punctuation) => set({ speed: { ...speed, punctuation } })}
        />
      </Group>
      <Pick
        label={l(...ui55.subtitles.uiIssues) + ' · ' + hits.length}
        value={filter}
        options={['all', 'error', 'warning', 'info']}
        labels={l('All|Error|Warning|Info', '전체|오류|경고|정보').split('|')}
        on={(v) => {
          select(v)
          go(0)
        }}
      />
      {hits.length > 100 && (
        <div className={css.row}>
          <button aria-label={uiText55('aPrevious')} disabled={!page} onClick={() => go(page - 1)}>
            ‹
          </button>
          {page + 1} / {Math.ceil(hits.length / 100)}
          <button
            aria-label={uiText55('aNext')}
            disabled={(page + 1) * 100 >= hits.length}
            onClick={() => go(page + 1)}
          >
            ›
          </button>
        </div>
      )}
      {hits.slice(page * 100, page * 100 + 100).map((v, i) => {
        const c = all.get(v.id),
          a = codes[v.code]
        return (
          c && (
            <div key={i} className={css.row}>
              <button
                data-cue-issue=""
                onClick={() => jump(c)}
                style={{ display: 'block', textAlign: 'left' }}
              >
                <span
                  style={{
                    color: v.severity === 'error' ? '#ff8383' : v.severity === 'info' ? '#99c4ff' : '#ffc36a'
                  }}
                >
                  #{v.n} · {time(toMS(v.time, r))} · {l(a[0], a[1])}
                </span>
                <br />
                {l(a[2], a[3])}
              </button>
              {v.fix && (
                <button
                  style={{ flex: 'none' }}
                  onClick={() =>
                    edit(
                      replaceCues(b, [
                        v.code === 12
                          ? { ...c, position: undefined }
                          : { ...c, linkedCueIds: c.linkedCueIds?.filter((id) => all.has(id) && id !== c.id) }
                      ])
                    )
                  }
                >
                  {l(...ui55.common.uiReset)}
                </button>
              )}
            </div>
          )
        )
      })}
    </>
  )
}
const list = (s: string) =>
  s
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean)
function Find() {
  const uiText55 = useLocaleText()

  const { b, t, p } = useBook(),
    l = useLabel()
  const [q, input] = useState<Query>({ find: '', replace: '', whole: false, sensitive: false, regex: false })
  const [rows, show] = useState<ReturnType<typeof search>>([]),
    [i, at] = useState(0),
    [scope, choose] = useState('track')
  const [d, change] = useState(b.dictionary),
    [words, terms] = useState(d.terms.join('\n')),
    [skip, exclude] = useState(d.exclude.join('\n')),
    [count, hits] = useState<number>()
  const patch = (v: Partial<Query>) => {
    input({ ...q, ...v })
    show([])
    at(0)
  }
  const dict: Dictionary = { ...d, terms: list(words), exclude: list(skip) }
  const items =
    scope === 'selection'
      ? chosen()
      : scope === 'all'
        ? b.tracks.flatMap((t) => (t.locked ? [] : t.cues.filter((v) => !v.locked)))
        : t.locked
          ? []
          : t.cues.filter((v) => !v.locked)
  const all = new Map(b.tracks.flatMap((t) => t.cues.map((c) => [c.id, c] as const)))
  function go(n: number) {
    const v = all.get(rows[n]?.id)
    if (v) {
      jump(v)
      at(n)
    }
  }
  function replace(one: boolean) {
    const targets = new Map(items.map((v) => [v.id, v])),
      result: Cue[] = []
    for (const a of one ? [rows[i]] : rows) {
      const v = targets.get(a.id)
      if (!v || a.before !== v.text) return fail('stale')
      if (a.after !== v.text) result.push(reviseCue(v, a.after))
    }
    if (!result.length) return fail('empty')
    if (edit(replaceCues(b, result))) {
      show(one ? rows.filter((_, j) => j !== i) : [])
      at(0)
    }
  }
  async function file(write: boolean) {
    const v = await window.studio!.subtitleFile(
      write
        ? { op: 'save', format: 'json', data: JSON.stringify(dict, null, 2) }
        : { op: 'open', encoding: 'utf-8' }
    )
    if (typeof v === 'object' && 'text' in v) {
      if (current() !== p) return fail('stale')
      try {
        const next = dictionary.parse(JSON.parse(v.text))
        change(next)
        terms(next.terms.join('\n'))
        exclude(next.exclude.join('\n'))
      } catch {
        fail('invalid')
      }
    } else if (typeof v === 'string' && v !== 'cancelled') fail(v)
  }
  return (
    <>
      <Pick
        label={l(...ui55.subtitles.uiUnlocked)}
        options={['track', 'selection', 'all']}
        labels={l('Track|Selection|All tracks', '현재 트랙|선택 영역|전체 트랙').split('|')}
        value={scope}
        on={(v) => {
          choose(v)
          patch({})
        }}
      />
      <input
        data-cue-find=""
        maxLength={400}
        placeholder={l(...ui55.subtitles.uiFindText)}
        value={q.find}
        onChange={(e) => patch({ find: e.target.value })}
      />
      <input
        data-cue-replace=""
        maxLength={1000}
        placeholder={l(...ui55.common.uiReplaceWith)}
        value={q.replace}
        onChange={(e) => patch({ replace: e.target.value })}
      />
      <div className={css.flow}>
        {(['whole', 'sensitive', 'regex'] as const).map((k, i) => (
          <Toggle
            key={k}
            label={l('Whole word|Case|Regex', '단어 단위|대소문자|정규식').split('|')[i]}
            value={q[k]}
            on={(v) => patch({ [k]: v })}
          />
        ))}
      </div>
      <Pick
        label={l(...ui55.common.uiMode)}
        value={q.clean ?? ''}
        options={['', 'trim', 'lines', 'spaces', 'numbers', 'symbols']}
        labels={l(
          'Find|Trim edges|Empty lines|Extra spaces|Number spacing|Zero width spaces',
          '찾기|앞뒤 공백|빈 줄|중복 공백|숫자 간격|너비 없는 공백'
        ).split('|')}
        on={(v) => patch({ clean: (v || undefined) as Query['clean'] })}
      />
      <button
        className={css.primary}
        data-cue-search=""
        onClick={() =>
          job({ kind: 'search', cues: items.map(({ id, text }) => ({ id, text })), query: q }, (v) => {
            show(v.rows ?? [])
            at(0)
          })
        }
      >
        {l(...ui55.common.uiPreviewChanges)} · {rows.length}
      </button>
      {rows[i] && (
        <>
          <div className={css.row}>
            <button aria-label={uiText55('aPrevious')} disabled={!i} onClick={() => go(i - 1)}>
              ‹
            </button>
            <button onClick={() => go(i)}>
              {i + 1} / {rows.length}
            </button>
            <button aria-label={uiText55('aNext')} disabled={i + 1 >= rows.length} onClick={() => go(i + 1)}>
              ›
            </button>
          </div>
          <span style={{ overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>
            {rows[i].before}
            <br />→ {rows[i].after}
          </span>
          <div className={css.row}>
            <button onClick={() => replace(true)}>{l(...ui55.common.uiReplace2)}</button>
            <button data-cue-all="" onClick={() => replace(false)}>
              {l(...ui55.common.uiReplaceAll)}
            </button>
          </div>
        </>
      )}
      <Group open label={l(...ui55.subtitles.uiKeywordDictionary)}>
        <textarea
          value={words}
          placeholder={l(...ui55.subtitles.uiKeywordsOnePerLine)}
          onChange={(e) => terms(e.target.value)}
        />
        <textarea
          value={skip}
          placeholder={l(...ui55.subtitles.uiExclusions)}
          onChange={(e) => exclude(e.target.value)}
        />
        {(['whole', 'sensitive', 'detect'] as const).map((k, i) => (
          <Toggle
            key={k}
            label={
              l(
                'Whole word|Match case|Numbers, dates, rankings & acronyms',
                '단어 단위|대소문자 구분|숫자·날짜·순위·약어'
              ).split('|')[i]
            }
            value={d[k]}
            on={(v) => change({ ...d, [k]: v })}
          />
        ))}
        <Ink label={l(...ui55.common.uiColor)} value={d.color} on={(color) => change({ ...d, color })} />
        <Pick
          label={l(...ui55.common.uiStyle)}
          options={dictionary.shape.effect.options}
          labels={l(
            'Color|Bold|Scale|Box|Underline|Glow|Stroke|Pop|Sweep',
            '색|굵게|확대|상자|밑줄|발광|외곽선|팝|채우기'
          ).split('|')}
          value={d.effect}
          on={(effect) => change({ ...d, effect })}
        />
        <div className={css.row}>
          <button onClick={() => file(false)}>{l(...ui55.common.uiImport)}</button>
          <button onClick={() => file(true)}>{l(...ui55.subtitles.uiSaveJSON)}</button>
        </div>
        <button onClick={() => hits(items.reduce((n, c) => n + matches(c.text, dict).length, 0))}>
          {l(...ui55.subtitles.uiCountMatches)} {count}
        </button>
        <div className={css.row}>
          {[true, false].map((keywords) => (
            <button
              key={String(keywords)}
              onClick={() =>
                edit(
                  replaceCues(
                    { ...b, dictionary: dict },
                    items.map((v) => ({ ...v, keywords }))
                  )
                )
              }
            >
              {keywords ? l(...ui55.common.uiApply) : l(...ui55.common.uiDisable2)}
            </button>
          ))}
        </div>
      </Group>
    </>
  )
}
