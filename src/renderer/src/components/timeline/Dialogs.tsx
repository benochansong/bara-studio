import { useState, type ReactNode } from 'react'
import {
  active,
  contentLength,
  sequenceSettings,
  rates,
  trackNames,
  type ProjectSettings,
  type TimelineTrack
} from '../../../../shared/project'
import { useT, type Key } from '../../i18n'
import {
  openDialog,
  useWorkspaceStore,
  useProjectStore,
  useTimelineStore as timeline,
  useSelectionStore
} from '../../stores/editor'
import { usePreferencesStore as prefs } from '../../stores/preferences'
import { EditDialogs } from './EditDialogs'
import { PlacementReview } from './DragOverlay'
import { program } from '../../preview/transport'
import { timecode, fps, rational, broadcast } from '../../features/time'
import {
  useTimelineDialog as state,
  placeMedia,
  run,
  switchSequence,
  markDialog,
  openTimeline,
  focusTimeline,
  work
} from '../../timeline/actions'
import { colors, type Command } from '../../timeline/commands'
import { Button, Range } from '../common/UI'

const close = () => openDialog(null)
const commit = (command: Command) => {
  if (run(command)) close()
}
function Field({ name, children }: { name: Key; children: ReactNode }) {
  const t = useT()
  return (
    <label className="field">
      {t(name)}
      {children}
    </label>
  )
}
function Options({ keys }: { keys: readonly Key[] }) {
  const t = useT()
  return (
    <>
      {keys.map((k) => (
        <option value={k} key={k}>
          {t(k)}
        </option>
      ))}
    </>
  )
}
const presets = {
  ytHD: [1920, 1080, 30],
  yt4K: [3840, 2160, 30],
  cinemaPreset: [1920, 1080, 24],
  verticalShorts: [1080, 1920, 30],
  vertical60: [1080, 1920, 60],
  square: [1080, 1080, 30]
}
function SequenceForm({ editing }: { editing: boolean }) {
  const p = useProjectStore((x) => x.project),
    seq = active(p)
  const [name, rename] = useState(
    editing ? seq.name : 'Sequence ' + String(p.sequences.length + 1).padStart(2, '0')
  )
  const [settings, set] = useState(editing ? sequenceSettings(p) : p.settings)
  const [preset, pick] = useState('custom'),
    [video, v] = useState(4),
    [audio, a] = useState(4)
  const locked = editing && !!(contentLength(seq) || seq.markers.length)
  const update = (patch: Partial<ProjectSettings>) => {
    set({ ...settings, ...patch })
    pick('custom')
  }
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault()
        commit(
          editing ? { type: 'sequence', settings, name } : { type: 'create', name, settings, video, audio }
        )
      }}
    >
      <Field name="sequenceName">
        <input
          required
          maxLength={255}
          autoFocus
          value={name}
          onFocus={(e) => e.target.select()}
          onChange={(e) => rename(e.target.value)}
        />
      </Field>
      <Field name="sequencePreset">
        <select
          value={preset}
          onChange={(e) => {
            const key = e.target.value
            pick(key)
            if (key !== 'custom') {
              const [width, height, num] = presets[key as keyof typeof presets]
              set({ ...settings, width, height, frameRate: locked ? settings.frameRate : { num, den: 1 } })
            }
          }}
        >
          <Options keys={[...(Object.keys(presets) as Key[]), 'custom']} />
        </select>
      </Field>
      {(['width', 'height'] as const).map((k) => (
        <Field key={k} name={k}>
          <input
            type="number"
            min={1}
            max={16384}
            required
            value={settings[k]}
            onChange={(e) => update({ [k]: +e.target.value })}
          />
        </Field>
      ))}
      <Field name="rate">
        <select
          disabled={locked}
          value={fps(settings.frameRate)}
          onChange={(e) => update({ frameRate: rational(+e.target.value) })}
        >
          {[...new Set([...rates, ...broadcast.map(fps), fps(settings.frameRate)])]
            .sort((a, b) => a - b)
            .map((n) => (
              <option key={n} value={n}>
                {+n.toFixed(3)}
              </option>
            ))}
        </select>
      </Field>
      <Field name="sampleRate">
        <select
          value={settings.sampleRate}
          onChange={(e) => update({ sampleRate: +e.target.value as ProjectSettings['sampleRate'] })}
        >
          {[44100, 48000, 96000].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </Field>
      <Field name="background">
        <input
          type="color"
          value={settings.background}
          onChange={(e) => update({ background: e.target.value })}
        />
      </Field>
      {!editing && (
        <>
          <Field name="videoCount">
            <input type="number" value={video} min={0} max={500} onChange={(e) => v(+e.target.value)} />
          </Field>
          <Field name="audioCount">
            <input type="number" value={audio} min={0} max={500} onChange={(e) => a(+e.target.value)} />
          </Field>
        </>
      )}
      <div className="actions">
        <Button label="cancel" onClick={close} />
        <Button label={editing ? 'apply' : 'create'} type="submit" className="primary" />
      </div>
    </form>
  )
}
function Sequences() {
  const p = useProjectStore((s) => s.project),
    t = useT(),
    [confirm, ask] = useState(false)
  return (
    <div className="form">
      {p.sequences.map((s) => (
        <button
          key={s.id}
          className="btn secondary"
          aria-pressed={s.id === p.activeSequenceId}
          onClick={() => switchSequence(s.id)}
          data-tip={t('openSequence')}
        >
          {s.name} · {timecode(contentLength(s), s.settings?.frameRate ?? p.settings.frameRate)}
        </button>
      ))}
      <Button label="newSequence" className="primary" onClick={() => openDialog('newSequence')} />
      <Button label="sequenceSettings" onClick={() => openDialog('sequenceSettings')} />
      <Button label="duplicateSequence" onClick={() => commit({ type: 'duplicate' })} />
      {confirm ? (
        <>
          <p>{t('deleteSeqHint')}</p>
          <Button label="delete" className="primary" onClick={() => commit({ type: 'removeSequence' })} />
        </>
      ) : (
        <Button label="deleteSequence" onClick={() => ask(true)} />
      )}
    </div>
  )
}
function PlacementForm() {
  const { assets, append, mode } = state(),
    p = useProjectStore((s) => s.project),
    seq = active(p),
    t = useT()
  const { targetVideo, targetAudio } = timeline()
  const list = p.mediaAssets.filter((a) => assets.includes(a.id))
  const video = list.find((a) => a.type === 'video')
  return (
    <div className="form">
      <p>{list.map((a) => a.name).join(', ')}</p>
      {list.some((a) => a.type === 'video' && a.metadata.hasAudio === null) && <p>{t('audioUnknown')}</p>}
      {video && list.every((a) => a.type === 'video') && (
        <Field name="byType">
          <select value={mode} onChange={(e) => state.setState({ mode: e.target.value as typeof mode })}>
            <Options
              keys={video.metadata.hasAudio === false ? ['videoOnly'] : ['bothAV', 'videoOnly', 'audioOnly']}
            />
          </select>
        </Field>
      )}
      <Field name="trackPosition">
        <select
          value={append ? 'appendSeq' : 'atHead'}
          onChange={(e) => state.setState({ append: e.target.value === 'appendSeq' })}
        >
          <Options keys={['atHead', 'appendSeq']} />
        </select>
      </Field>
      {!append && (
        <Field name="startAtFrame">
          <input
            type="number"
            min={0}
            value={state.getState().start ?? program.get().frame}
            onChange={(e) => state.setState({ start: +e.target.value })}
          />
        </Field>
      )}
      {(['video', 'audio'] as const).map((kind) => {
        const group = seq.tracks.filter((x) => x.kind === kind),
          v = kind === 'video'
        return (
          <Field key={kind} name={v ? 'videoTrack' : 'audioTrack'}>
            <select
              value={v ? targetVideo : targetAudio}
              onChange={(e) => timeline.setState({ [v ? 'targetVideo' : 'targetAudio']: e.target.value })}
            >
              <option value="">—</option>
              {group.map((tr, i) => (
                <option key={tr.id} value={tr.id}>
                  {v ? 'V' + (group.length - i) : 'A' + (i + 1)} · {trackTitle(tr, t)} {tr.locked ? '🔒' : ''}
                </option>
              ))}
            </select>
          </Field>
        )
      })}
      <div className="actions">
        <Button label="cancel" onClick={close} />
        <Button label="addTimeline" className="primary" onClick={placeMedia} />
      </div>
    </div>
  )
}
export function trackTitle(track: TimelineTrack, t: (key: Key) => string) {
  return trackNames.find((k) => k === track.name) ? t(track.name as Key) : track.name
}
export const heights = [32, 48, 72, 110, 160]
function TrackForm({ track }: { track: TimelineTrack }) {
  const t = useT(),
    [confirm, ask] = useState(false),
    [name, setName] = useState(trackTitle(track, t))
  const [color, setColor] = useState(track.color ?? colors[track.kind === 'video' ? 3 : 4])
  const tracks = active(useProjectStore((s) => s.project)).tracks,
    i = tracks.indexOf(track),
    id = track.id
  const height = timeline((s) => s.heights[id] ?? (track.kind === 'video' ? 72 : 56))
  return (
    <div className="form">
      <Field name="trackName">
        <input
          autoFocus
          value={name}
          onFocus={(e) => e.target.select()}
          maxLength={255}
          onChange={(e) => setName(e.target.value)}
          disabled={track.locked}
        />
      </Field>
      <Field name="trackColor">
        <input
          type="color"
          disabled={track.locked}
          value={color}
          onChange={(e) => setColor(e.target.value)}
        />
      </Field>
      <Field name="trackHeight">
        <select
          value={height}
          onChange={(e) =>
            timeline.setState((s) => ({
              heights: { ...s.heights, [id]: +e.target.value },
              collapsed: s.collapsed.filter((v) => v !== id)
            }))
          }
        >
          {[...new Set([...heights, height])].map((n) => (
            <option key={n} value={n}>
              {n} px
            </option>
          ))}
        </select>
      </Field>
      {track.locked && <p>{t('trackLocked')}</p>}
      <div className="inline">
        {(['moveUp', 'moveDown', 'duplicateTrack'] as const).map((k) => (
          <Button
            label={k}
            key={k}
            disabled={
              track.locked ||
              (k !== 'duplicateTrack' && tracks[i + (k === 'moveUp' ? -1 : 1)]?.kind !== track.kind)
            }
            onClick={() => commit({ type: k, id })}
          />
        ))}
      </div>
      <Button label="addTracks" onClick={() => openTimeline('addTracks', id, track.kind)} />
      <Button
        label="resetTrack"
        disabled={track.locked}
        onClick={() =>
          commit({
            type: 'track',
            id,
            patch: {
              visible: true,
              enabled: true,
              volume: 0,
              pan: 0,
              muted: false,
              solo: false,
              color: undefined
            }
          })
        }
      />
      <Button label="deleteTrack" disabled={track.locked} onClick={() => ask(true)} />
      {confirm ? (
        <>
          <p>
            {t('clipCount')} · {track.clips.length} — {t('deleteTrackHint')}
          </p>
          <div className="actions">
            <Button label="cancel" onClick={() => ask(false)} />
            <Button label="delete" className="primary" onClick={() => commit({ type: 'deleteTrack', id })} />
          </div>
        </>
      ) : (
        <Button
          label="apply"
          className="primary"
          disabled={track.locked}
          onClick={() =>
            commit({
              type: 'track',
              id,
              patch: { name: name.trim() === trackTitle(track, t) ? track.name : name.trim(), color }
            })
          }
        />
      )}
    </div>
  )
}
function Tracks() {
  const { kind, track } = state(),
    [count, set] = useState(1)
  const [at, where] = useState<'firstTrack' | 'lastTrack' | 'above' | 'below'>(
    track ? 'below' : kind === 'video' ? 'firstTrack' : 'lastTrack'
  )
  return (
    <div className="form">
      <Field name="trackType">
        <select value={kind} onChange={(e) => state.setState({ kind: e.target.value as typeof kind })}>
          <Options keys={['video', 'audio']} />
        </select>
      </Field>
      <Field name="trackCount">
        <input type="number" min={1} max={500} value={count} onChange={(e) => set(+e.target.value)} />
      </Field>
      <Field name="trackPosition">
        <select value={at} onChange={(e) => where(e.target.value as typeof at)}>
          <Options
            keys={track ? ['above', 'below', 'firstTrack', 'lastTrack'] : ['firstTrack', 'lastTrack']}
          />
        </select>
      </Field>
      <Button
        label="create"
        className="primary"
        onClick={() => commit({ type: 'addTracks', kind, count, at, id: track })}
      />
    </div>
  )
}
export function TimelinePreferences() {
  const p = prefs(),
    update = prefs.setState
  return (
    <>
      <Field name="stillSeconds">
        <input
          type="number"
          min={1}
          max={3600}
          value={p.stillSeconds}
          onChange={(e) => {
            const n = +e.target.value
            if (Number.isInteger(n) && n >= 1 && n <= 3600) update({ stillSeconds: n })
          }}
        />
      </Field>
      {(['preRoll', 'postRoll'] as const).map((k) => (
        <Field key={k} name={k}>
          <input
            type="number"
            value={p[k]}
            step={0.5}
            min={0.1}
            max={60}
            onChange={(e) => {
              const v = +e.target.value
              if (v >= 0.1 && v <= 60) update({ [k]: v })
            }}
          />
        </Field>
      ))}
      <Field name="tolerance">
        <Range
          label="tolerance"
          min={4}
          max={20}
          value={p.tolerance}
          onChange={(n) => update({ tolerance: n })}
        />
        {p.tolerance}
      </Field>
      <Field name="follow">
        <select value={p.follow} onChange={(e) => update({ follow: e.target.value as typeof p.follow })}>
          <Options keys={['off', 'pageFollow', 'smoothFollow']} />
        </select>
      </Field>
      <Field name="thumbnailsMode">
        <select
          value={p.thumbnails}
          onChange={(e) => update({ thumbnails: e.target.value as typeof p.thumbnails })}
        >
          <Options keys={['off', 'thumbStart', 'thumbBoth', 'filmstrip']} />
        </select>
      </Field>
    </>
  )
}
function OptionsForm() {
  const seq = active(useProjectStore((s) => s.project)),
    t = useT()
  const set = timeline.setState
  return (
    <div className="form">
      <TimelinePreferences />
      {(['video', 'audio'] as const).map((kind) => (
        <Field key={kind} name={kind === 'video' ? 'videoTrack' : 'audioTrack'}>
          <select
            value=""
            onChange={(e) => {
              const n = +e.target.value
              set((s) => ({
                heights: {
                  ...s.heights,
                  ...Object.fromEntries(seq.tracks.filter((t) => t.kind === kind).map((t) => [t.id, n]))
                },
                collapsed: s.collapsed.filter((id) => !seq.tracks.some((t) => t.kind === kind && t.id === id))
              }))
            }}
          >
            <option value="" disabled>
              {t('trackHeight')}
            </option>
            {heights.map((n) => (
              <option key={n} value={n}>
                {n} px
              </option>
            ))}
          </select>
        </Field>
      ))}
      <div className="inline">
        <Button label="collapseTracks" onClick={() => set({ collapsed: seq.tracks.map((t) => t.id) })} />
        <Button label="expandTracks" onClick={() => set({ collapsed: [] })} />
      </div>
      <Button label="close" className="primary" onClick={close} />
    </div>
  )
}
const markerColors = {
  red: '#ff5252',
  blue: '#4285ff',
  green: '#42c887',
  yellow: '#ffd449',
  orange: '#ff9428',
  purple: '#c483ff',
  white: '#ffffff'
}
function MarkerForm() {
  const t = useT(),
    m = state((s) => s.marker),
    [item, set] = useState(
      m ?? {
        id: crypto.randomUUID(),
        frame: program.get().frame,
        name: t('newMarkerName'),
        durationFrames: 0,
        color: markerColors.yellow,
        comment: '',
        createdAt: new Date().toISOString()
      }
    )
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault()
        commit({ type: 'marker', value: item })
      }}
    >
      <Field name="markerName">
        <input
          value={item.name}
          autoFocus
          required
          maxLength={255}
          onFocus={(e) => e.target.select()}
          onChange={(e) => set({ ...item, name: e.target.value })}
        />
      </Field>
      <Field name="markerFrame">
        <input
          type="number"
          min={0}
          max={program.get().count - 1}
          value={item.frame}
          onChange={(e) => set({ ...item, frame: +e.target.value })}
        />
      </Field>
      <Field name="markerLength">
        <input
          type="number"
          min={0}
          value={item.durationFrames ?? 0}
          onChange={(e) => set({ ...item, durationFrames: +e.target.value })}
        />
      </Field>
      <Field name="markerColor">
        <select
          value={item.color ?? markerColors.yellow}
          onChange={(e) => set({ ...item, color: e.target.value })}
        >
          {Object.entries(markerColors).map(([k, v]) => (
            <option value={v} key={k}>
              {t(k as Key)}
            </option>
          ))}
        </select>
      </Field>
      <Field name="comment">
        <textarea
          value={item.comment ?? ''}
          maxLength={4000}
          onChange={(e) => set({ ...item, comment: e.target.value })}
        />
      </Field>
      <div className="actions">
        {m && <Button label="removeMarker" onClick={() => commit({ type: 'removeMarker', id: m.id })} />}
        <Button label="apply" type="submit" className="primary" />
      </div>
    </form>
  )
}
function MarkerList() {
  const t = useT(),
    p = useProjectStore((s) => s.project),
    [confirm, ask] = useState(false)
  return (
    <div className="form">
      {active(p).markers.map((m) => (
        <div className="field" key={m.id}>
          <button
            style={{ color: m.color }}
            data-tip={t('goMarker')}
            onClick={() => {
              close()
              program.seek(m.frame)
              focusTimeline()
            }}
          >
            {timecode(m.frame, sequenceSettings(p).frameRate)} · {m.name}
          </button>
          <Button label="editMarker" onClick={() => markDialog(m)} />
        </div>
      ))}
      <Button label="addMarker" className="primary" onClick={() => markDialog()} />
      {confirm ? (
        <>
          <p>{t('markerDeleteHint')}</p>
          <Button label="delete" onClick={() => commit({ type: 'removeMarker' })} />
        </>
      ) : (
        <Button label="clearMarkers" onClick={() => ask(true)} />
      )}
    </div>
  )
}
export function TimelineDialogs() {
  const t = useT(),
    dialog = useWorkspaceStore((x) => x.dialog),
    d = state()
  const track = useProjectStore((s) => active(s.project).tracks.find((t) => t.id === d.track))
  const selected = useSelectionStore((s) => s.trackIds[0])
  switch (dialog) {
    case 'clipProperties':
    case 'clipDuration':
    case 'editReview':
    case 'hold':
      return <EditDialogs />
    case 'placementReview':
      return <PlacementReview />
    case 'timelineIssue':
      return (
        <div className="form">
          <p>{t(d.error)}</p>
          {d.error === 'clipOverlap' && (
            <>
              <Button
                label="appendSeq"
                onClick={() => {
                  state.setState({ append: true })
                  placeMedia()
                }}
              />
              <Button label="trackTarget" onClick={() => openDialog('addTimeline')} />
            </>
          )}
          <Button label="close" className="primary" onClick={close} />
        </div>
      )
    case 'newSequence':
    case 'sequenceSettings':
      return <SequenceForm editing={dialog === 'sequenceSettings'} />
    case 'manageSequences':
      return <Sequences />
    case 'addTimeline':
      return <PlacementForm />
    case 'trackSettings':
      return track ? <TrackForm track={track} /> : <p>{selected ?? t('missingTarget')}</p>
    case 'addTracks':
      return <Tracks />
    case 'editMarker':
      return <MarkerForm />
    case 'markers':
      return <MarkerList />
    case 'timelineSettings':
      return <OptionsForm />
    case 'workArea':
      return (
        <div className="form">
          {(['workStart', 'workEnd', 'playWork', 'loopWork', 'fitWork', 'clearWork'] as const).map((k) => (
            <Button
              key={k}
              label={k}
              className="secondary"
              onClick={() => {
                close()
                work(k)
              }}
            />
          ))}
        </div>
      )
    default:
      return null
  }
}
