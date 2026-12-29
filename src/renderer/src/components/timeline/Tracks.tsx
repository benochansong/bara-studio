import { ProxyMark } from '../../proxy/Controls'
import { openData } from '../../visualization/Workspace'
import { openGraphics } from '../../graphics/Workspace'
import { frameToSample } from '../../../../shared/audio/clock'
import { Strip } from '../../audio/Wave'
import { palette, roleOf, roles } from '../../../../shared/audio/model'
import { Lane as SpeedLane } from '../../time/Lane'
import { DropArea } from '../../titles/Library'
import { catalog as templates } from '../../../../shared/titles/templates'
import { FXBlocks } from '../../transitions/Blocks'
import { set as motionSet } from '../../animation/state'
import { memo, useRef } from 'react'
import {
  ChevronDown,
  ChevronRight,
  Lock,
  LockOpen,
  Eye,
  EyeOff,
  Volume2,
  VolumeX,
  Ellipsis,
  Film,
  AudioLines,
  Image,
  Type,
  Link2,
  Link,
  EyeClosed,
  Pause,
  TriangleAlert
} from 'lucide-react'
import type { FrameRate, MediaAsset, TimelineClip, TimelineTrack } from '../../../../shared/project'
import { useT } from '../../i18n'
import { clamp, timecode } from '../../features/time'
import { useTimelineStore as timeline, useSelectionStore as selection } from '../../stores/editor'
import { beginGesture } from '../../stores/editor'
import { clickClip, openTimeline, patchTrack } from '../../timeline/actions'
import { colors } from '../../timeline/commands'
import { laneIndex, selectedSet, defaultHeight, type Row } from '../../timeline/viewport'
import { Button } from '../common/UI'
import { Filmstrip } from './Filmstrip'
import { trackTitle } from './Dialogs'
import { useEdit } from '../../timeline/editActions'
import { beginClip, hoverClip, clipClick, contextMenu } from '../../timeline/drag'
import s from './Timeline.module.css'
function Header({ row }: { row: Row }) {
  const t = useT(),
    { track, height, label } = row,
    { id, visible, locked, muted, solo } = track
  const audio = track.kind === 'audio',
    key = audio ? 'targetAudio' : 'targetVideo'
  const targeted = timeline((a) => a[key] === id || a.extraTargets.includes(id)),
    collapsed = timeline((a) => a.collapsed.includes(id)),
    selected = selection((a) => a.trackIds.includes(id))
  const color = track.color ?? (audio ? palette[roles.indexOf(roleOf(track))] : colors[row.index % 4])
  const resize = useRef(0)
  const change = (n: number) =>
    timeline.setState((a) => ({
      heights: { ...a.heights, [id]: clamp(Math.round(n), 32, 240) },
      collapsed: a.collapsed.filter((x) => x !== id)
    }))
  const name = trackTitle(track, t)
  return (
    <div
      className={s.label}
      data-selected={selected}
      style={{ borderLeft: '3px solid ' + color }}
      onPointerDown={() => selection.setState({ trackIds: [id] })}
    >
      <div className={s.buttons}>
        <Button
          label="toggleHeight"
          extra={label}
          onClick={() =>
            timeline.setState((x) => ({
              collapsed: collapsed ? x.collapsed.filter((a) => a !== id) : [...x.collapsed, id]
            }))
          }
        >
          {collapsed ? <ChevronRight /> : <ChevronDown />}
        </Button>
        <Button
          className={s.target}
          active={targeted}
          label="trackTarget"
          extra={label}
          data-tip={t('trackTarget') + ' ' + label + ' · ' + t('targetHint')}
          onClick={(e) =>
            timeline.setState((a) => {
              if (!e.ctrlKey) return { [key]: id, extraTargets: a.extraTargets.filter((k) => k !== id) }
              if (a[key] === id) return { [key]: '' }
              return {
                extraTargets: a.extraTargets.includes(id)
                  ? a.extraTargets.filter((k) => k !== id)
                  : [...a.extraTargets, id]
              }
            })
          }
        >
          {label}
        </Button>
        <span data-tip={name} onDoubleClick={() => openTimeline('trackSettings', id)}>
          {name}
        </span>
        <Button
          label={locked ? 'unlock' : 'lock'}
          extra={label}
          active={locked}
          onClick={() => patchTrack(id, { locked: !locked })}
        >
          {locked ? <Lock /> : <LockOpen />}
        </Button>
        <Button
          label="syncLock"
          extra={label}
          active={track.syncLock !== false}
          onClick={() => patchTrack(id, { syncLock: track.syncLock === false })}
        >
          <Link />
        </Button>
        {audio ? (
          <>
            <Button
              label={muted ? 'unmute' : 'mute'}
              extra={label}
              active={muted}
              onClick={() => patchTrack(id, { muted: !muted })}
            >
              {muted ? <VolumeX /> : <Volume2 />}
            </Button>
            <Button label="solo" extra={label} active={solo} onClick={() => patchTrack(id, { solo: !solo })}>
              S
            </Button>
          </>
        ) : (
          <Button
            label={visible ? 'hide' : 'show'}
            extra={label}
            active={!visible}
            onClick={() => patchTrack(id, { visible: !visible })}
          >
            {visible ? <Eye /> : <EyeOff />}
          </Button>
        )}
        <Button label="trackSettings" extra={label} onClick={() => openTimeline('trackSettings', id)}>
          <Ellipsis />
        </Button>
      </div>
      {audio && height >= 50 && (
        <div className={s.mix}>
          {(['volume', 'pan'] as const).map((k) => {
            const value = track[k] ?? 0,
              volume = k === 'volume'
            const title = t(volume ? 'volume' : 'panValue') + ' ' + label
            return (
              <label
                key={k}
                data-tip={title + ' · ' + value}
                onDoubleClick={() => patchTrack(id, { [k]: 0 })}
              >
                <input
                  aria-label={title}
                  type="range"
                  onPointerDown={(e) => beginGesture(e.currentTarget, e.pointerId)}
                  min={volume ? -60 : -100}
                  max={volume ? 24 : 100}
                  value={value}
                  onChange={(e) => patchTrack(id, { [k]: +e.target.value })}
                  onPointerUp={(e) => e.currentTarget.blur()}
                />
                {volume ? value + ' dB' : value === 0 ? 'C' : Math.abs(value) + (value < 0 ? 'L' : 'R')}
              </label>
            )
          })}
        </div>
      )}
      <div
        className={s.resize}
        role="separator"
        aria-label={t('trackHeight') + ' ' + label}
        onDoubleClick={() => change(defaultHeight(track))}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          resize.current = e.clientY
        }}
        onPointerMove={(e) => {
          const el = e.currentTarget
          if (!el.hasPointerCapture(e.pointerId)) return
          const delta = e.clientY - resize.current
          resize.current = e.clientY
          change(height + (delta * el.offsetHeight) / el.getBoundingClientRect().height)
        }}
      />
    </div>
  )
}
const Clip = memo(function Clip({
  clip,
  track,
  asset,
  offline,
  rate,
  height,
  px,
  first,
  last
}: {
  clip: TimelineClip
  track: TimelineTrack
  asset?: MediaAsset
  offline: boolean
  rate: FrameRate
  height: number
  px: number
  first: number
  last: number
}) {
  const t = useT(),
    selected = selection((a) => selectedSet(a.clipIds).has(clip.id) || a.clipId === clip.id)
  const edit = clip.type === 'audio' && clip.audio.edit
  const factor = edit
    ? (clip.durationFrames * px) /
      (frameToSample(clip.startFrame + clip.durationFrames, rate, edit.hz) -
        frameToSample(clip.startFrame, rate, edit.hz))
    : 0
  const w = Math.max(0, clip.durationFrames * px - (edit ? (edit.head ?? 0) + (edit.tail ?? 0) : 0) * factor),
    left = clip.startFrame * px + (edit ? (edit.head ?? 0) : 0) * factor
  const Icon = offline
    ? TriangleAlert
    : { video: Film, image: Image, audio: AudioLines, text: Type }[clip.type]
  const color =
    clip.labelColor ??
    (clip.type === 'video'
      ? colors[3]
      : clip.type === 'image'
        ? colors[2]
        : clip.type === 'text'
          ? colors[0]
          : (track.color ?? palette[roles.indexOf(roleOf(track))]))
  return (
    <button
      className={s.clip}
      data-graphic={clip.type === 'text' && clip.text.motionGraphic ? 'true' : undefined}
      onDoubleClick={(e) => {
        if (clip.type === 'text' && clip.text.motionGraphic) {
          e.stopPropagation()
          if (clip.text.motionGraphic.visualization) openData(clip.id)
          else openGraphics(clip.id)
        }
      }}
      onPointerMove={(e) => hoverClip(e, clip)}
      onPointerLeave={(e) => {
        e.currentTarget.removeAttribute('data-edge')
        if (useEdit.getState().razor) useEdit.setState({ razor: null })
      }}
      onContextMenu={(e) => contextMenu(e, clip)}
      onPointerDown={(e) => beginClip(e, clip)}
      onDragStart={(e) => e.preventDefault()}
      data-tiny={w < 10}
      data-clip={clip.id}
      data-frame={clip.startFrame}
      data-length={clip.durationFrames}
      data-linked={clip.linkedGroupId}
      data-type={clip.type}
      data-offline={offline}
      data-disabled={!clip.enabled}
      aria-label={clip.name}
      aria-pressed={selected}
      style={{ left, width: w, backgroundColor: color }}
      data-tip={[
        clip.name,
        clip.type === 'text' ? clip.text.value.slice(0, 70) : '',
        clip.type === 'text' && clip.text.design
          ? templates[clip.text.design.template - 1][t('titles') === 'Titles' ? 'name' : 'ko']
          : '',
        timecode(clip.durationFrames, rate),
        offline ? t('mediaOffline') : '',
        track.locked ? t('trackLocked') : ''
      ]
        .filter(Boolean)
        .join(' · ')}
      onClick={(e) => {
        e.stopPropagation()
        if (!clipClick(e, clip)) clickClip(clip, e.ctrlKey, e.shiftKey)
      }}
    >
      {w >= 10 && (
        <span className={s.clipName}>
          {w > 64 && (clip.type === 'video' || clip.type === 'image') && (
            <span
              role="button"
              className="motionExpand"
              title={t('motionEdit')}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation()
                clickClip(clip, false, false)
                motionSet({ view: 'lanes' })
              }}
            >
              {clip.animation?.channels.length ? '◆' : '◇'}
            </span>
          )}
          {!clip.enabled && <EyeClosed />}
          {clip.holdSeconds !== undefined && <Pause />}
          {w > 24 && <Icon />}
          {clip.type === 'text' &&
            (clip.text.design?.locked ? '🔒 ' : '') +
              (clip.text.rejectedDesign ? '⚠ ' : '') +
              (clip.text.design?.entrance || clip.text.design?.exit || clip.text.design?.emphasis
                ? '◆ '
                : '')}
          {w > 80 && asset && <ProxyMark id={asset.id} />}
          {clip.name}
          {w > 190 && <small>{timecode(clip.durationFrames, rate)}</small>}
          {!!clip.syncOffset && (
            <small className="warn">
              {clip.syncOffset > 0 ? '+' : ''}
              {clip.syncOffset}f
            </small>
          )}
          {clip.linkedGroupId && w > 64 && <Link2 />}
        </span>
      )}
      {clip.type === 'audio' && asset && !offline && w >= 8 && (
        <Strip
          c={clip}
          t={track}
          asset={asset}
          w={w}
          first={first - left}
          last={last - left}
          selected={selected}
        />
      )}
      {w >= 66 && (clip.type === 'video' || clip.type === 'audio') && (clip.remap || selected) && (
        <SpeedLane c={clip} r={rate.num / rate.den} />
      )}
      {w >= 65 && asset && clip.type !== 'audio' && !offline && (
        <Filmstrip
          clip={clip}
          asset={asset}
          rate={rate}
          width={w}
          height={height}
          first={first - left}
          last={last - left}
        />
      )}
    </button>
  )
})
export const Track = memo(function Track({
  row,
  assets,
  rate,
  offline,
  px,
  first,
  last
}: {
  row: Row
  assets: Map<string, MediaAsset>
  rate: FrameRate
  offline: Set<string>
  px: number
  first: number
  last: number
}) {
  const { height, track, index, label } = row
  const clips = laneIndex(track.clips)
  return (
    <div
      className={s.track}
      style={{ height }}
      data-kind={track.kind}
      data-track={label}
      data-row={track.id}
      data-alt={index % 2}
      data-divider={label === 'A1'}
    >
      <Header row={row} />
      <div className={s.lane} data-locked={track.locked} data-hidden={!track.visible || track.muted}>
        {track.kind === 'video' && <DropArea track={track} px={px} />}
        {track.kind === 'video' && <FXBlocks track={track} px={px} first={first} last={last} />}
        {clips.between(first / px, last / px).map((c) => (
          <Clip
            key={c.id}
            clip={c}
            asset={assets.get(c.assetId ?? '')}
            offline={offline.has(c.assetId ?? '')}
            track={track}
            rate={rate}
            height={height}
            px={px}
            first={first}
            last={last}
          />
        ))}
      </div>
    </div>
  )
})
