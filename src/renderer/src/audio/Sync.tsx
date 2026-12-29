import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { markerKinds, type AudioMarker } from '../../../shared/audio/model'
import { bounds, convert, frameToSample, sampleToFrame, sourceAt } from '../../../shared/audio/clock'
import { emptyBook, makeCue } from '../../../shared/subtitles/model'
import { timingEdit } from '../../../shared/subtitles/edit'
import { retime } from '../../../shared/subtitles/timing'
import { useLabel } from '../components/engine/state'
import { program } from '../preview/transport'
import { sequence, attempt, useFocus, frameRange, play, desk, warn, current } from './state'
import { Pick, Row } from './controls'
import { send } from './playback'
export function Sync() {
  const uiText55 = useLocaleText()

  const { p, seq, k, clip: c, sounds } = useFocus(),
    l = useLabel()
  const [kind, type] = useState<AudioMarker['kind']>('general'),
    [scope, mode] = useState<AudioMarker['scope']>('sequence'),
    [name, title] = useState(''),
    [color, paint] = useState('#4285ff'),
    [cue, id] = useState('')
  const hz = k.sampleRate,
    r = k.frameRate,
    b = c && bounds(c, k),
    [a, z] = c ? frameRange(c) : [0, 0]
  const all = seq.audioMarkers ?? []
  const f = program.use((s) => s.frame)
  const now = frameToSample(f, r, hz)
  const start = b ? b.start + a : now
  const change = (audioMarkers: AudioMarker[]) => sequence({ ...seq, audioMarkers })
  const jump = (n: number) => program.seek(Math.round(sampleToFrame(n, r, hz)))
  const list = all
    .map((m) => {
      const n = convert(m.sample, m.hz, hz)
      const v =
        m.scope === 'sequence'
          ? null
          : sounds.find((x) =>
              m.scope === 'clip'
                ? x.id === m.target
                : x.assetId === m.target &&
                  (x.sourceSeconds?.start ?? 0) <= n / hz &&
                  (x.sourceSeconds?.end ?? Infinity) > n / hz
            )
      const at =
        m.scope === 'sequence'
          ? n
          : v
            ? bounds(v, k).start +
              (m.scope === 'clip' ? n : Math.round((n - sourceAt(v, k) * hz) / (v.playbackRate ?? 1)))
            : -1
      return { m, at }
    })
    .sort((a, b) => a.at - b.at)
  const book = seq.captions ?? emptyBook(seq),
    rows = book.tracks.flatMap((t) => t.cues)
  const q = rows.find((v) => v.id === cue)
  function align(which: string) {
    if (!c || !b) return
    const t = book.tracks.find((t) => t.id === q?.trackId) ?? book.tracks[0]
    if (!t || t.locked || q?.locked) throw Error('locked')
    const begin = Math.round(sampleToFrame(start, r, hz)),
      end = Math.round(sampleToFrame(b.start + (z > a ? z : b.length), r, hz))
    if (q) {
      const updated = retime(
        q,
        r,
        which === 'end' ? q.startFrame : begin,
        which === 'start' ? q.endFrame : end
      )
      sequence({ ...seq, captions: timingEdit(book, r, [{ ...updated, audioId: c.id }], false) })
    } else if (name.trim()) {
      const v = { ...makeCue(t.id, name, begin, Math.max(begin + 1, end)), audioId: c.id }
      sequence({
        ...seq,
        captions: {
          ...book,
          tracks: book.tracks.map((x) =>
            x === t ? { ...t, cues: [...t.cues, v].sort((a, b) => a.startFrame - b.startFrame) } : x
          )
        }
      })
      id(v.id)
    } else throw Error('empty')
  }
  return (
    <>
      <label>
        {l(...ui55.audio.uiNameCue)}
        <input value={name} onChange={(e) => title(e.target.value)} maxLength={255} />
      </label>
      <h4>{l(...ui55.audio.uiNarrationCaptions)}</h4>
      <label>
        {l(...ui55.audio.uiCue)}
        <select value={cue} onChange={(e) => id(e.target.value)}>
          <option value="">{l(...ui55.audio.uiNew)}</option>
          {rows.map((v) => (
            <option key={v.id} value={v.id}>
              {v.text}
            </option>
          ))}
        </select>
      </label>
      <Row>
        {['start', 'end', 'both'].map((x, i) => (
          <button key={x} disabled={!c || (!q && i < 2)} onClick={() => attempt(() => align(x))}>
            {l(...ui55.audio.uiSetStartSetEndAlignLink).split(',')[i]}
          </button>
        ))}
        <button disabled={!c} onClick={() => c && play(c)}>
          {l(...ui55.common.uiListen)}
        </button>
      </Row>
      {c?.audio.edit?.silences?.slice(0, 25).map(([x, y]) => (
        <button key={x} onClick={() => desk({ range: [x, y] })}>
          {l(...ui55.common.uiSilence)} {(x / hz).toFixed(2)} s
        </button>
      ))}
      <h4>{l(...ui55.audio.uiAudioMarkers)}</h4>
      <Pick
        label={l(...ui55.audio.uiAnchor)}
        list={['sequence', 'clip', 'source'] as const}
        names={l(...ui55.audio.uiSequenceClipSource).split(',')}
        value={scope}
        on={mode}
      />
      <Pick
        label={l(...ui55.audio.uiKind)}
        list={markerKinds}
        names={l(...ui55.audio.uiGeneralNarrationStartNarrationEndMusic).split(',')}
        value={kind}
        on={type}
      />
      <label>
        {l(...ui55.common.uiColor)}
        <input type="color" value={color} onChange={(e) => paint(e.target.value)} />
      </label>
      <Row>
        <button
          disabled={(scope !== 'sequence' && !c) || (scope === 'source' && !!c?.remap)}
          onClick={() =>
            change([
              ...all,
              {
                id: crypto.randomUUID(),
                name: name || kind,
                kind,
                hz,
                scope,
                color,
                target: scope === 'sequence' ? undefined : scope === 'clip' ? c?.id : c?.assetId,
                sample:
                  scope === 'sequence'
                    ? now
                    : scope === 'clip'
                      ? a
                      : Math.round(sourceAt(c!, k) * hz + a * (c!.playbackRate ?? 1))
              }
            ])
          }
        >
          {l(...ui55.audio.uiAddMarker)}
        </button>
        <button
          aria-label={uiText55('aPrevious')}
          onClick={() => jump(list.filter((v) => v.at >= 0 && v.at < now).at(-1)?.at ?? 0)}
        >
          ◀
        </button>
        <button aria-label={uiText55('aNext')} onClick={() => jump(list.find((v) => v.at > now)?.at ?? now)}>
          ▶
        </button>
      </Row>
      <Row>
        {[true, false].map((save) => (
          <button
            key={+save}
            onClick={async () => {
              const data = await send({ op: 'markers', items: save ? all : undefined })
              if (data.error) return warn(data.error)
              if (data.markers && current() === p)
                change([...new Map([...all, ...data.markers].map((v) => [v.id, v])).values()])
            }}
          >
            {save ? l(...ui55.common.uiExportJSON2) : l(...ui55.audio.uiImportJSON)}
          </button>
        ))}
      </Row>
      {list.map(({ m, at }) => (
        <div className="aud-bar" key={m.id}>
          <input
            type="color"
            value={m.color}
            onChange={(e) => change(all.map((x) => (x === m ? { ...m, color: e.target.value } : x)))}
          />
          <input
            defaultValue={m.name}
            maxLength={255}
            onBlur={(e) => {
              if (e.target.value && e.target.value !== m.name)
                change(all.map((x) => (x === m ? { ...m, name: e.target.value } : x)))
            }}
          />
          <button disabled={at < 0} onClick={() => jump(at)}>
            {at < 0 ? '—' : (at / hz).toFixed(2)}
          </button>
          <button aria-label={uiText55('aRemove')} onClick={() => change(all.filter((x) => x !== m))}>
            ×
          </button>
        </div>
      ))}
    </>
  )
}
