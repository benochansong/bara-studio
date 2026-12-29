import { active, sequenceSettings, trackNames, type TimelineClip } from '../../../../shared/project'
import { publish, openDialog, useProjectStore, useSelectionStore } from '../../stores/editor'
import { assetRate } from '../../preview/provider'
import { timecode, fps } from '../../features/time'
import { useT, type Key } from '../../i18n'
import { relink } from '../../features/media'
import { execute } from '../../timeline/editActions'
import { run } from '../../timeline/actions'
import { Button } from '../common/UI'
export function ClipInfo({ clip }: { clip: TimelineClip }) {
  const t = useT(),
    { project, offline } = useProjectStore(),
    ids = useSelectionStore((s) => s.clipIds)
  const tracks = active(project).tracks,
    wanted = new Set(ids.length ? ids : [clip.id]),
    selected = tracks.flatMap((t) => t.clips.filter((c) => wanted.has(c.id)))
  const track = tracks.find((t) => t.id === clip.trackId)!,
    a = project.mediaAssets.find((a) => a.id === clip.assetId),
    rate = sequenceSettings(project).frameRate
  const sr = clip.sourceRate ?? (a ? assetRate(a, rate) : rate),
    meta = a?.metadata
  const mixed = new Set(selected.map((c) => c.enabled)).size > 1
  const start = Math.min(...selected.map((c) => c.startFrame)),
    end = Math.max(...selected.map((c) => c.startFrame + c.durationFrames))
  const info: [Key, string][] = [
    ['selectedClips', String(selected.length)],
    [
      'trackName',
      new Set(selected.map((c) => c.trackId)).size > 1
        ? t('mixedValues')
        : trackNames.find((k) => k === track.name)
          ? t(track.name as Key)
          : track.name
    ],
    [
      'source',
      new Set(selected.map((c) => c.assetId)).size > 1 ? t('mixedValues') : (a?.originalName ?? '—')
    ],
    ['clipStart', timecode(start, rate)],
    ['clipEnd', timecode(end, rate)],
    ['length', timecode(end - start, rate)],
    ['syncOffset', String(clip.syncOffset ?? 0) + ' f'],
    ['clipLink', clip.linkedGroupId ? t('yes') : t('off')]
  ]
  if (selected.length === 1) {
    info.push([
      'sourceRange',
      timecode(clip.sourceInFrame, sr) + ' – ' + timecode(clip.sourceOutFrame - 1, sr)
    ])
    if (meta?.width) info.push(['resolution', meta.width + ' × ' + meta.height])
    if (clip.type === 'video') info.push(['rate', meta?.frameRate ? String(+fps(sr).toFixed(3)) : 'N/A'])
    if (clip.type === 'audio')
      info.push(
        ['sampleRate', meta?.sampleRate ? meta.sampleRate + ' Hz' : 'N/A'],
        ['channels', String(meta?.channels ?? 'N/A')],
        ['gain', clip.audio.gainDb + ' dB']
      )
  }
  return (
    <div style={{ marginBlock: 10, fontSize: 11 }}>
      {a && offline.includes(a.id) && (
        <Button label="relink" className="secondary" onClick={() => relink(a)} />
      )}
      {selected.length <= 2 && (
        <Button label="clipDuration" className="secondary" onClick={() => execute('clipDuration')} />
      )}
      {clip.type !== 'text' && (
        <Button label="timeRemap" className="secondary" onClick={() => openDialog('timeRemap')} />
      )}
      {clip.type === 'audio' && (
        <fieldset disabled={track.locked} style={{ border: 0, padding: 0 }}>
          {(['gainDb', 'pan', 'fadeIn', 'fadeOut'] as const).map((k) => {
            const min = k === 'gainDb' ? -120 : k === 'pan' ? -100 : 0,
              max = k === 'gainDb' ? 12 : k === 'pan' ? 100 : Math.min(86400, clip.durationFrames / fps(rate))
            const v = clip.audio[k] ?? 0
            return (
              <label className="field" key={k}>
                {t(k)}
                <input
                  type="number"
                  min={min}
                  max={max}
                  step={0.1}
                  style={{ width: 85 }}
                  key={clip.id + v}
                  defaultValue={v}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur()
                  }}
                  onBlur={(e) => {
                    const input = e.currentTarget
                    if (!input.value || !Number.isFinite(input.valueAsNumber)) {
                      input.value = String(v)
                      return
                    }
                    const value = Math.min(max, Math.max(min, input.valueAsNumber))
                    input.value = String(value)
                    if (value === v) return
                    const p = useProjectStore.getState().project,
                      s = active(p)
                    if (p.id !== project.id || !s.tracks.some((t) => !t.locked && t.clips.includes(clip)))
                      return
                    const next = {
                      ...s,
                      tracks: s.tracks.map((t) =>
                        t.id !== clip.trackId
                          ? t
                          : {
                              ...t,
                              clips: t.clips.map((c) =>
                                c === clip ? { ...clip, audio: { ...clip.audio, [k]: value } } : c
                              )
                            }
                      )
                    }
                    publish(
                      {
                        ...p,
                        sequences: p.sequences.map((a) => (a === s ? next : a)),
                        updatedAt: new Date().toISOString()
                      },
                      { type: 'project', label: 'clipAudio' }
                    )
                  }}
                />
              </label>
            )
          })}
        </fieldset>
      )}
      {info.map(([key, v]) => (
        <div
          key={key}
          style={{
            display: 'flex',
            gap: 12,
            justifyContent: 'space-between',
            lineHeight: 1.75,
            color: '#b8c3d4'
          }}
        >
          <span>{t(key)}</span>
          <span
            data-tip={key === 'source' ? a?.absolutePath : v}
            style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
          >
            {v}
          </span>
        </div>
      ))}
      <label className="field">
        {t('enabled')} {mixed && t('mixedValues')}
        <input
          type="checkbox"
          checked={!!clip.enabled && !mixed}
          onChange={(e) => run({ type: 'enabled', ids: [...wanted], enabled: e.target.checked })}
        />
      </label>
    </div>
  )
}
