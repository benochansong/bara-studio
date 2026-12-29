import { ui55 } from '../i18n/labels'
import { useEffect, useState } from 'react'
import { openSpeech } from '../speech/jobs'
import { requestSync } from '../sync/state'
import { launch } from '../duck/state'
import { showSounds } from '../library/panel'
import { toggle } from '../mixer/actions'
import { SlidersVertical, Music2, Plus, FolderPlus, Star, RotateCcw, FolderOpen } from 'lucide-react'
import { useLabel, converter, validateProject } from '../components/engine/state'
import { addMedia, select } from '../timeline/actions'
import {
  openDialog,
  useWorkspaceStore,
  useSelectionStore,
  useTimelineStore,
  modify as updateProject
} from '../stores/editor'
import { pickMedia, selectAssets, useLibrary } from '../features/media'
import { resetLayout } from '../stores/preferences'
import { roles, roleOf, palette } from '../../../shared/audio/model'
import { bounds } from '../../../shared/audio/clock'
import { desk, useFocus, update, attempt } from './state'
import { useAudio, stopScrub } from './playback'
import { program } from '../preview/transport'
import { Levels } from './Levels'
import { Library } from '../components/media/Library'
export function Sources() {
  const { p, k, tracks, clip } = useFocus(),
    l = useLabel(),
    sel = useSelectionStore((s) => s.mediaId)
  const [filter, set] = useState('all'),
    [full, change] = useState(false)
  const target = useTimelineStore((s) => s.targetAudio)
  useEffect(() => {
    useLibrary.setState({ source: false })
    const stop = program.use.subscribe((s, prev) => {
      if (!s.playing && prev.playing) useAudio.setState({ limit: null })
    })
    const paste = (e: ClipboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input,textarea,[contenteditable=true]')) return
      if (e.clipboardData?.files.length) {
        e.preventDefault()
        void pickMedia(false, Array.from(e.clipboardData.files))
      }
    }
    document.addEventListener('paste', paste)
    return () => {
      stop()
      stopScrub()
      document.removeEventListener('paste', paste)
      useAudio.setState({ limit: null })
    }
  }, [])
  const assets = p.mediaAssets.filter(
    (a) => a.type === 'audio' || (a.type === 'video' && a.metadata.hasAudio !== false)
  )
  const found = assets.find((a) => a.id === sel)
  const list =
    filter === 'recent'
      ? assets.slice(-10).reverse()
      : assets.filter(
          (a) =>
            filter === 'all' ||
            (filter === 'star'
              ? a.favorite
              : tracks.some((t) => roleOf(t) === filter && t.clips.some((c) => c.assetId === a.id)))
        )
  return (
    <section className="aud-panel aud-sources">
      <div className="aud-bar">
        <button title={l(...ui55.common.uiMixer) + ' · Alt+M'} onClick={toggle}>
          <SlidersVertical size={15} />
        </button>
        <button
          data-testid="open-sounds"
          title={l(...ui55.audio.uiOpenAudioLibrary) + ' · Alt+L'}
          onClick={() => showSounds()}
        >
          <Music2 size={15} />
          <strong>{l(...ui55.audio.uiAudioLibrary)}</strong>
        </button>
        <button
          data-testid="open-voice"
          onClick={() => {
            program.pause()
            useWorkspaceStore.setState({ space: 'script' })
          }}
        >
          {l(...ui55.audio.uiAiVoice)}
        </button>
        <button data-testid="open-auto" onClick={launch}>
          {l(...ui55.common.uiAutoMix)}
        </button>
        <button title={l(...ui55.audio.uiImportAudio)} onClick={() => void pickMedia()}>
          <Plus size={15} />
        </button>
        <button title={l(...ui55.common.uiImportFolder)} onClick={() => void pickMedia(true)}>
          <FolderPlus size={15} />
        </button>
        <button title={l(...ui55.common.uiMediaLibrary)} aria-pressed={full} onClick={() => change(!full)}>
          <FolderOpen size={15} />
        </button>
        <button title={l(...ui55.audio.uiResetLayout)} onClick={() => resetLayout()}>
          <RotateCcw size={14} />
        </button>
      </div>
      <div className="audio-actions">
        <button onClick={() => openSpeech()}>{l(...ui55.audio.uiTranscribe)}</button>
        <button onClick={() => openSpeech('captions')}>{l(...ui55.audio.uiAutoSubtitle)}</button>
        <button onClick={() => requestSync('open')}>{l(...ui55.common.uiAutoSync)}</button>
        <button onClick={() => desk({ tab: 'master', message: '' })}>
          {l(...ui55.audio.uiMasterAudio2)}
        </button>
        <button onClick={validateProject}>{l(...ui55.audio.uiValidateExport)}</button>
        <button onClick={() => openDialog('processingQueue')}>{l(...ui55.audio.uiJobQueue)}</button>
      </div>
      {full ? (
        <div style={{ flex: 1, minHeight: 0 }}>
          <Library />
        </div>
      ) : (
        <>
          <div className="aud-bar">
            <select
              aria-label={l(...ui55.audio.uiFilterAudio)}
              value={filter}
              onChange={(e) => set(e.target.value)}
            >
              {['all', 'star', 'recent', ...roles.slice(0, 4)].map((v, i) => (
                <option value={v} key={v}>
                  {l(...ui55.audio.uiAllAudioFavoritesRecentNarrationMusic).split(',')[i]}
                </option>
              ))}
            </select>
            <select
              aria-label={l(...ui55.audio.uiTargetAudioTrack)}
              value={target}
              onChange={(e) => useTimelineStore.setState({ targetAudio: e.target.value })}
            >
              {tracks.map((t, i) => (
                <option key={t.id} value={t.id}>
                  A{i + 1}
                </option>
              ))}
            </select>
            <button disabled={!found} onClick={() => found && addMedia([found.id], 'audioOnly')}>
              {l(...ui55.audio.uiPlace)}
            </button>
          </div>
          <div className="aud-audio-list">
            {!list.length && (
              <button onClick={() => void pickMedia()}>{l(...ui55.audio.uiImportAudioCtrlI)}</button>
            )}
            {list.map((a) => (
              <div key={a.id} className="aud-item">
                <button
                  title={a.name}
                  aria-pressed={a.id === sel}
                  onClick={() => selectAssets([a.id])}
                  onDoubleClick={() => addMedia([a.id], 'audioOnly')}
                >
                  <strong>{a.name}</strong>
                  <small>
                    {a.metadata.sampleRate ? a.metadata.sampleRate / 1000 + ' kHz · ' : ''}
                    {a.metadata.duration?.toFixed(2)} s
                  </small>
                </button>
                <button
                  aria-label={l(...ui55.common.uiFavorite)}
                  onClick={() =>
                    updateProject(
                      (p) => ({
                        mediaAssets: p.mediaAssets.map((x) => (x === a ? { ...x, favorite: !x.favorite } : x))
                      }),
                      { type: 'asset', label: 'audio' }
                    )
                  }
                >
                  <Star size={13} fill={a.favorite ? '#facc15' : 'none'} />
                </button>
              </div>
            ))}
          </div>
          {found && (
            <div className="aud-bar">
              <button onClick={() => converter('audio', found.id)}>{l(...ui55.audio.uiExtractAudio)}</button>
              <button
                disabled={!clip}
                onClick={() =>
                  clip &&
                  attempt(() =>
                    update(clip, (c) => {
                      if (
                        !found.metadata.duration ||
                        found.metadata.duration < bounds(c, k).length / k.sampleRate ||
                        (c.playbackRate ?? 1) !== 1 ||
                        c.audio.edit?.crossIn ||
                        c.audio.edit?.crossOut ||
                        c.remap
                      )
                        throw Error('range')
                      delete c.audio.edit!.silences
                      delete c.audio.edit!.normalization
                      c.assetId = found.id
                      c.name = found.name
                      c.sourceRate = k.frameRate
                      c.streams = found.streams
                      c.sourceSeconds = { start: 0, end: bounds(c, k).length / k.sampleRate }
                      c.sourceInFrame = 0
                      c.sourceOutFrame = c.durationFrames
                    })
                  )
                }
              >
                {l(...ui55.common.uiReplace)}
              </button>
            </div>
          )}
          <div className="aud-bar">
            {tracks.map((t, i) => (
              <button
                key={t.id}
                title={t.name}
                style={{ borderBottom: '2px solid ' + (t.color ?? palette[roles.indexOf(roleOf(t))]) }}
                onClick={() => {
                  select(t.clips.length ? [t.clips[0].id] : [])
                  useTimelineStore.setState({ targetAudio: t.id })
                  if (!t.clips.length) useSelectionStore.setState({ trackIds: [t.id] })
                }}
              >
                A{i + 1}
              </button>
            ))}
          </div>
        </>
      )}
      <Levels />
    </section>
  )
}
