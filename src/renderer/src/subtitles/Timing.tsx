import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { dictionary, type Word, uuid, type Cue } from '../../../shared/subtitles/model'
import {
  amount,
  estimateWords,
  mergeCues,
  mergeWords,
  retime,
  seconds,
  splitWord,
  sync,
  resetTime,
  validWords
} from '../../../shared/subtitles/timing'
import { replaceCues } from '../../../shared/subtitles/edit'
import { program } from '../preview/transport'
import { useLabel } from '../components/engine/state'
import { Field, Group, Pick, Num, Toggle } from '../titles/Fields'
import { useBook, useSub, edit, change, fail, attempt, move, split, merge, chosen, set } from './state'
import css from './subtitles.module.css'
export function Timing() {
  const l = useLabel(),
    { b, c, t, seq, r } = useBook(),
    { linked, quiet } = useSub()
  const [unit, units] = useState('f'),
    [a, from] = useState('0'),
    [z, to] = useState(String(t.cues.at(-1)?.endFrame ?? 0)),
    [d, by] = useState('1')
  const [scope, which] = useState('selection'),
    [marker, mark] = useState(''),
    [clip, select] = useState('')
  const clips = seq.tracks.flatMap((t) => t.clips.filter((c) => c.type !== 'text'))
  const ns = seq.tracks.filter((v) => v.kind === 'audio').flatMap((v) => v.clips)
  const n = program.use((s) => s.frame)
  const group =
    scope === 'selection'
      ? chosen()
      : t.cues.filter((x) => !x.locked && (scope === 'all' || x.startFrame >= (c?.startFrame ?? n)))
  function adjust(mode: string) {
    attempt(() => {
      if (t.locked || !group.length) throw Error('empty')
      const start = group[0].startFrame,
        end = group.at(-1)!.endFrame
      const x = (s: string) => amount(s, r, unit)
      if (mode === 'reset') return move(group.map((v) => resetTime(v, r)))
      if (mode === 'stretch') return move(sync(group, r, x(a), x(z)))
      const target =
        mode === 'first'
          ? x(a)
          : mode === 'last'
            ? x(z) + start - end
            : mode === 'head'
              ? n
              : mode === 'marker'
                ? seq.markers.find((v) => v.id === marker)?.frame
                : mode === 'clip'
                  ? clips.find((v) => v.id === clip)?.startFrame
                  : mode === 'edge'
                    ? quiet.reduce((u, v) => (Math.abs(v - start) < Math.abs(u - start) ? v : u), Infinity)
                    : start + x(d)
      if (target === undefined || !Number.isFinite(target)) throw Error('timestamp')
      const delta = target - start
      return move(group.map((v) => retime(v, r, v.startFrame + delta, v.endFrame + delta)))
    })
  }
  const joinShort = () =>
    attempt(() => {
      const result: Cue[] = [],
        remove: string[] = []
      for (const cue of group) {
        const prev = result.at(-1)
        if (
          prev &&
          seconds(prev.endFrame - prev.startFrame, r) < 1.2 &&
          cue.startFrame - prev.endFrame < (0.3 * r.num) / r.den &&
          prev.text.length + cue.text.length < 80
        ) {
          try {
            const next = mergeCues([prev, cue], r, 0.3)
            result[result.length - 1] = next
            remove.push(cue.id)
            continue
          } catch {
            /* incompatible */
          }
        }
        result.push(cue)
      }
      if (!remove.length) throw Error('merge')
      edit(replaceCues(b, result, remove), undefined, [])
    })
  return (
    <>
      <Pick
        label={l(...ui55.common.uiScope)}
        value={scope}
        options={['selection', 'all', 'ripple']}
        labels={l('Selected|Entire track|Ripple from here', '선택|트랙 전체|이후 일괄 이동').split('|')}
        on={which}
      />
      <Toggle
        value={linked}
        on={(linked) => set({ linked })}
        label={l(...ui55.subtitles.uiSyncLinkedLanguages)}
      />
      <Pick
        label={l(...ui55.common.uiUnit)}
        options={['f', 'ms', 's', 'tc']}
        labels={['Frames', 'ms', 's', 'HH:MM:SS.mmm']}
        value={unit}
        on={units}
      />
      <Field label={l(...ui55.subtitles.uiDelta)} value={d} on={by} />
      <div className={css.row}>
        <button onClick={() => adjust('shift')}>
          {l(...ui55.subtitles.uiShift)} · {group.length}
        </button>
        <button onClick={() => adjust('head')}>{l(...ui55.subtitles.uiToPlayhead)}</button>
        <button onClick={() => adjust('reset')}>{l(...ui55.subtitles.uiResetTiming)}</button>
      </div>
      <Group label={l(...ui55.subtitles.uiTwoPointSync)} open>
        <Field label={l(...ui55.subtitles.uiFirstStart)} value={a} on={from} />
        <Field label={l(...ui55.subtitles.uiLastEnd)} value={z} on={to} />
        <div className={css.row}>
          <button onClick={() => adjust('first')}>{l(...ui55.subtitles.uiSetFirst)}</button>
          <button onClick={() => adjust('last')}>{l(...ui55.subtitles.uiSetLast)}</button>
          <button onClick={() => adjust('stretch')}>{l(...ui55.subtitles.uiMapBoth)}</button>
        </div>
        <Pick
          label={l(...ui55.common.uiMarker)}
          options={['', ...seq.markers.map((v) => v.id)]}
          labels={['—', ...seq.markers.map((v) => v.name)]}
          value={marker}
          on={mark}
        />
        <Pick
          label={l(...ui55.common.uiClip)}
          options={['', ...clips.map((v) => v.id)]}
          labels={['—', ...clips.map((v) => v.name + ' · ' + v.startFrame)]}
          value={clip}
          on={select}
        />
        <div className={css.row}>
          <button disabled={!marker} onClick={() => adjust('marker')}>
            {l(...ui55.subtitles.uiAlignMarker)}
          </button>
          <button disabled={!clip} onClick={() => adjust('clip')}>
            {l(...ui55.subtitles.uiAlignClip)}
          </button>
          <button disabled={!quiet.length} onClick={() => adjust('edge')}>
            {l(...ui55.common.uiSilence)}
          </button>
        </div>
      </Group>
      {c && (
        <>
          <Pick
            label={l(...ui55.subtitles.uiFollowAudio)}
            value={c.audioId ?? ''}
            options={['', ...ns.map((v) => v.id)]}
            labels={['—', ...ns.map((v) => v.name + ' · ' + v.startFrame)]}
            on={(audioId) => change(c, { audioId: audioId || undefined })}
          />
          <Toggle
            label={l(...ui55.common.uiLocked2)}
            value={!!c.locked}
            on={(locked) => change(c, { locked })}
          />
          <Toggle
            label={l(...ui55.subtitles.uiDisabled)}
            value={!!c.disabled}
            on={(disabled) => change(c, { disabled })}
          />
          <Toggle
            label={l(...ui55.common.uiReviewed)}
            value={!!c.reviewed}
            on={(reviewed) => change(c, { reviewed })}
          />
        </>
      )}
      <Group label={l(...ui55.subtitles.uiSplitAndMerge)} open>
        <div className={css.flow}>
          {['playhead', 'cursor', 'sentence', 'duration'].map((v, i) => (
            <button
              key={v}
              onClick={() => attempt(() => split(v, v === 'duration' ? amount(d, r, unit) : 0))}
            >
              {
                l('At head|At cursor|First sentence|By delta', '재생 헤드|커서|첫 문장|이동량 길이').split(
                  '|'
                )[i]
              }
            </button>
          ))}
        </div>
        <div className={css.flow}>
          {['previous', 'next', 'selected'].map((v, i) => (
            <button key={v} onClick={() => merge(v)}>
              {l('Join previous|Join next|Join selected', '이전과 병합|다음과 병합|선택 병합').split('|')[i]}
            </button>
          ))}
          <button onClick={joinShort}>{l(...ui55.subtitles.uiJoinShortCues)}</button>
        </div>
      </Group>
    </>
  )
}
export function Words() {
  const uiText55 = useLocaleText()

  const { c, r, b } = useBook(),
    l = useLabel(),
    { range, cursor } = useSub()
  const [a, start] = useState('0'),
    [z, end] = useState('0.1'),
    [step, delta] = useState(0.05)
  if (!c) return <small>{l(...ui55.subtitles.uiSelectACaption)}</small>
  const words = c.wordTimings ?? []
  const stretch = (ratio: number) => {
    const start = words[0]?.startTime ?? seconds(c.startFrame, r)
    save(
      words.map((v) => ({
        ...v,
        startTime: start + (v.startTime - start) * ratio,
        endTime: start + (v.endTime - start) * ratio,
        timingSource: 'Manual'
      }))
    )
  }
  function save(list: Word[]) {
    const q = { ...c!, wordTimings: list }
    if (!validWords(q, r)) return fail('word')
    change(c!, { wordTimings: list, reviewWords: false, reviewed: false })
  }
  const bulk = () =>
    edit(
      replaceCues(
        b,
        chosen().map((c) => ({ ...c, wordTimings: estimateWords(c, r), reviewWords: false, reviewed: false }))
      )
    )
  return (
    <>
      <small>{l(...ui55.subtitles.uiAbsoluteSecondsEstimatedValuesRequireListening)}</small>
      <div className={css.row}>
        <button onClick={() => save(estimateWords(c, r))}>{l(...ui55.subtitles.uiEstimate)}</button>
        <button onClick={bulk}>{l(...ui55.subtitles.uiEstimateSelected)}</button>
        <button onClick={() => save([])}>{l(...ui55.common.uiClear)}</button>
      </div>
      {c.reviewWords && <b className={css.alert}>{l(...ui55.subtitles.uiReviewEditedWords)}</b>}
      <Toggle
        label={l(...ui55.common.uiReviewed)}
        value={!!c.reviewed}
        on={(reviewed) => change(c, { reviewed, reviewWords: !reviewed && c.reviewWords })}
      />
      <Group label={l(...ui55.subtitles.uiAddFromSelectedText)}>
        <Field label={l(...ui55.subtitles.uiStartS)} value={a} on={start} />
        <Field label={l(...ui55.subtitles.uiEndS)} value={z} on={end} />
        <button
          disabled={range[1] <= range[0]}
          onClick={() =>
            save(
              [
                ...words,
                {
                  id: uuid(),
                  characterStart: range[0],
                  characterEnd: range[1],
                  text: c.text.slice(...range),
                  timingSource: 'Manual' as const,
                  startTime: +a,
                  endTime: +z
                }
              ].sort((a, b) => a.characterStart - b.characterStart)
            )
          }
        >
          {l(...ui55.subtitles.uiAddWord)} · {c.text.slice(...range)}
        </button>
      </Group>
      <Num label={l(...ui55.subtitles.uiShiftS)} value={step} min={-60} max={60} step={0.001} on={delta} />
      {!!words.length && (
        <div className={css.row}>
          <button onClick={() => stretch(0.95)}>{l(...ui55.subtitles.uiCompress5)}</button>
          <button onClick={() => stretch(1.05)}>{l(...ui55.subtitles.uiExtend5)}</button>
          <button
            onClick={() =>
              stretch(
                (seconds(c.endFrame, r) - words[0].startTime) / (words.at(-1)!.endTime - words[0].startTime)
              )
            }
          >
            {l(...ui55.subtitles.uiFitEnd)}
          </button>
        </div>
      )}
      {words.map((w, i) => {
        const patch = (v: Partial<Word>) =>
          save(words.map((vv) => (vv !== w ? vv : { ...vv, ...v, timingSource: 'Manual' })))
        return (
          <div className={css.stack} key={w.id}>
            <strong>
              {w.text} · {w.timingSource === 'Estimated' ? l(...ui55.common.uiEstimated) : w.timingSource}
            </strong>
            <div className={css.row}>
              {(['startTime', 'endTime'] as const).map((k) => (
                <input
                  key={k + w[k]}
                  aria-label={
                    w.text + ' ' + (k === 'startTime' ? l(...ui55.common.uiStart) : l(...ui55.common.uiEnd))
                  }
                  type="number"
                  step=".01"
                  defaultValue={+w[k].toFixed(4)}
                  onBlur={(e) => {
                    if (Math.abs(w[k] - Number(e.target.value)) > 0.00009)
                      patch({ [k]: Number(e.target.value) })
                    e.target.value = String(w[k])
                  }}
                />
              ))}
            </div>
            <Pick
              label={l(...ui55.subtitles.uiAccent)}
              value={w.highlightStyle ?? ''}
              options={['', ...dictionary.shape.effect.options]}
              labels={l(
                'Inherit|Color|Bold|Scale|Box|Underline|Glow|Stroke|Pop|Sweep',
                '상속|색|굵게|확대|상자|밑줄|발광|외곽선|팝|채우기'
              ).split('|')}
              on={(v) =>
                save(
                  words.map((a) =>
                    a === w ? { ...a, highlightStyle: v ? (v as Word['highlightStyle']) : undefined } : a
                  )
                )
              }
            />
            <div className={css.flow}>
              <button onClick={() => patch({ startTime: w.startTime + step, endTime: w.endTime + step })}>
                {l(...ui55.subtitles.uiShift)}
              </button>
              <button
                onClick={() =>
                  attempt(() => save([...words.slice(0, i), ...splitWord(w, cursor), ...words.slice(i + 1)]))
                }
              >
                {l(...ui55.subtitles.uiDivide)}
              </button>
              <button
                disabled={i === words.length - 1}
                onClick={() =>
                  attempt(() =>
                    save([...words.slice(0, i), mergeWords(w, words[i + 1], c.text), ...words.slice(i + 2)])
                  )
                }
              >
                {l(...ui55.subtitles.uiJoin)}
              </button>
              <button disabled={!i} onClick={() => split('word', i)}>
                {l(...ui55.subtitles.uiSplitCue)}
              </button>
              <button aria-label={uiText55('aRemove')} onClick={() => save(words.filter((x) => x !== w))}>
                ×
              </button>
            </div>
          </div>
        )
      })}
    </>
  )
}
