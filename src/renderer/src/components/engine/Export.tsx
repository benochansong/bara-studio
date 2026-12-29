import { useT as useLocaleText } from '../../i18n'
import { ui55 } from '../../i18n/labels'
import { pickEncoder } from '../../../../shared/performance/policy'
import { Selection } from '../../performance/Selection'
import { stemPack } from '../../../../shared/mixer/stems'
import { MixCheck, type PeakStatus } from '../../mixer/MixCheck'
import { boardFor } from '../../../../shared/mixer/board'
import { stages, type Stage } from '../../../../shared/mixer/schema'
import { roleOf, type Preferences } from '../../../../shared/audio/model'
import { modify } from '../../stores/editor'
import { capture, useRecovery } from '../../recovery/state'
import { useEffect, useMemo, useState } from 'react'
import { FolderOpen, Layers, Film, AudioLines } from 'lucide-react'
import { active, contentLength, sequenceSettings } from '../../../../shared/project'
import { fileSize } from '../../../../shared/media'
import { options, hw, defaultsFor, type Options } from '../../../../shared/engine'
import { type Check, type RenderInput } from '../../../../shared/render'
import { openDialog, useProjectStore, useSelectionStore, useWorkspaceStore } from '../../stores/editor'
import { program } from '../../preview/transport'
import { select } from '../../timeline/actions'
import { fps, timecode, timecodeToFrames } from '../../features/time'
import { ext, ko, request, session, useEngine, useLabel, useNative } from './state'
import { Encoding, estimate } from './Encoding'
import { Field, Pick, Num, useCaption, Issue } from './Common'
import { renderPresets } from '../../../../shared/renderPresets'
import { Presets, full, soundOnly, recent } from './Presets'
import { relink } from '../../features/media'
import { OutputPreview } from './OutputPreview'
import './export.css'
const back = () => useWorkspaceStore.setState({ space: 'edit' })
const advancedDefaults: Pick<
  RenderInput,
  | 'autoMode'
  | 'preFader'
  | 'clipEffects'
  | 'trackAutomation'
  | 'trackGain'
  | 'clipGain'
  | 'includeMuted'
  | 'raw'
  | 'thorough'
  | 'openFolder'
  | 'profile'
  | 'level'
  | 'bFrames'
> = {
  preFader: false,
  clipEffects: true,
  trackAutomation: true,
  trackGain: true,
  clipGain: true,
  includeMuted: false,
  raw: false,
  thorough: false,
  openFolder: false,
  profile: 'auto',
  level: 'auto',
  bFrames: -1
}
export function ExportSpace() {
  const p = useProjectStore((s) => s.project)
  return <Workspace key={p.id + active(p).id} />
}
function Workspace() {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    t = useCaption(),
    { project, path, revision } = useProjectStore(),
    seq = active(project),
    s = sequenceSettings(project),
    rate = s.frameRate,
    count = contentLength(seq)
  const { caps, folder, recentFolders, prefs: hwPrefs } = useNative(),
    choice = useSelectionStore(),
    a = program.use((x) => x.inFrame),
    b = program.use((x) => x.outFrame)
  const recovery = useRecovery((s) => s.render)
  const previous =
    recovery?.id === project.id && recovery.delivery.sequence === seq.id ? recovery.delivery : undefined
  const matching = useMemo(() => renderPresets(s).get('match')!, [s])
  const [preset, setPreset] = useState(previous ? 'custom' : 'match'),
    [o, change] = useState(() => ({
      ...matching,
      name: full(ext(project.name + '_' + seq.name + '.mp4') || 'BARA').name,
      device: hwPrefs.device,
      ...(previous
        ? { ...previous.settings, name: 'Recovery_' + Date.now(), collision: 'stop' as const }
        : {})
    })),
    [details, show] = useState(false)
  const [mode, range] = useState(previous ? 'custom' : 'all'),
    [from, setFrom] = useState(timecode(previous?.start ?? 0, rate)),
    [to, setTo] = useState(timecode(previous?.end ?? count, rate)),
    [mix, how] = useState('full')
  const [tailMode, setTail] = useState('trim'),
    [seconds, setSeconds] = useState(8)
  const [tap, tapping] = useState<Stage>('postPan'),
    [bus, selectBus] = useState(''),
    [ignoreSolo, ignore] = useState(false)
  const nodes = useMemo(
    () => boardFor(seq).channels.filter((c) => c.type !== 'track' && c.type !== 'master'),
    [seq]
  )
  const [template, setName] = useState(seq.audioExport?.template ?? '{name}_{role}'),
    [match, sourceChannels] = useState(seq.audioExport?.channels === 'source')
  const [sub, location] = useState(!!path),
    projectFolder = sub && !!path,
    [busy, working] = useState(false),
    [extra, update] = useState(advancedDefaults)
  const [check, result] = useState<Check>(),
    [problem, fail] = useState('')
  const validation = useEngine((s) => s.validation)
  const [peaks, setPeaks] = useState<PeakStatus>('idle')
  useEffect(
    () => () => {
      useEngine.setState({ validation: '' })
    },
    []
  )
  const sound = soundOnly(o)
  const set = (v: Partial<Options>) => {
    if (mix === 'pack' && v.format && v.format !== 'wav') how('full')
    change({ ...o, ...v })
    setPreset('custom')
    if (v.video) update({ ...extra, profile: 'auto', level: 'auto', bFrames: -1 })
  }
  const tracks = seq.tracks.filter((x) => x.kind === 'audio'),
    all = seq.tracks.flatMap((x) => x.clips),
    selected = all.filter((x) => choice.clipIds.includes(x.id))
  const bounds: Record<string, [number, number]> = {
    all: [0, count],
    area: seq.workArea?.enabled ? [seq.workArea.startFrame, seq.workArea.endFrameExclusive] : [0, 0],
    io: [a ?? -1, b ?? -1],
    selection: selected.length
      ? [
          Math.min(...selected.map((x) => x.startFrame)),
          Math.max(...selected.map((x) => x.startFrame + x.durationFrames))
        ]
      : [0, 0],
    custom: [timecodeToFrames(from, rate) ?? -1, timecodeToFrames(to, rate) ?? -1]
  }
  const [start, end] = bounds[mode],
    valid = start >= 0 && start < end && end <= count
  const inputs = useMemo(() => {
    if (!valid || !options.safeParse(o).success) return []
    const list = active(project).tracks.filter((x) => x.kind === 'audio')
    const ids =
      sound && mix === 'tracks' ? list.filter((x) => choice.trackIds.includes(x.id)).map((x) => x.id) : []
    const clips =
      sound && mix === 'clips'
        ? list.flatMap((x) => x.clips.filter((c) => choice.clipIds.includes(c.id)).map((c) => c.id))
        : []
    if (sound && ((mix === 'clips' && !clips.length) || (mix === 'tracks' && !ids.length))) return []
    const input: RenderInput = {
      project,
      revision,
      range: { start, end },
      tail:
        sound && tailMode !== 'trim' && end === count ? { seconds, fade: tailMode === 'fade' } : undefined,
      output: o,
      tracks: ids,
      ignoreSolo,
      clips,
      ...extra
    }
    const channelCount = (ids: string[]) => {
      if (!match || !sound) return o.channels
      const stems = list.filter((x) => !ids.length || ids.includes(x.id)).flatMap((x) => x.clips)
      return stems.length &&
        stems.every((c) => project.mediaAssets.find((a) => a.id === c.assetId)?.metadata.channels === 1)
        ? (1 as const)
        : (2 as const)
    }
    const pick = (ids: string[]) => ({ ids, stage: tap })
    if (sound && mix === 'pack' && o.format === 'wav') return stemPack(input, tap)
    if (sound && mix === 'bus')
      return nodes.some((x) => x.id === bus) ? [{ ...input, mixerTap: pick([bus]) }] : []
    if (sound && mix === 'tracks')
      return [{ ...input, mixerTap: pick(ids), output: { ...o, channels: channelCount(ids) } }]
    if (!sound || !['each', 'role', 'chosen'].includes(mix))
      return [{ ...input, output: { ...o, channels: channelCount(ids) } }]
    const audible = list
      .filter((x) => mix !== 'chosen' || choice.trackIds.includes(x.id))
      .filter(
        (x) =>
          x.enabled !== false &&
          (!x.muted || extra.includeMuted) &&
          (ignoreSolo || !!seq.mixer || !list.some((y) => y.enabled !== false && y.solo) || x.solo)
      )
    const byRole = mix !== 'each'
    const keys = Array.from(new Set(audible.map((t) => (byRole ? roleOf(t) : t.id))))
    const names = new Set<string>()
    return keys.map((key, i) => {
      const group = audible.filter((t) => (byRole ? roleOf(t) : t.id) === key),
        ids = group.map((t) => t.id),
        t = group[0]
      const role =
        (
          {
            narration: 'Narration',
            music: 'Background_Music',
            soundEffects: 'Sound_Effects',
            ambience: 'Ambient_Sound'
          } as Record<string, string>
        )[roleOf(t)] ?? roleOf(t)
      const name =
        template
          .replaceAll('{name}', () => o.name)
          .replaceAll('{role}', role)
          .replaceAll('{track}', () => t.name)
          .replaceAll('{n}', String(i + 1))
          .replace(/[<>:"/\\|?*%]/g, '_')
          .slice(0, 110)
          .trim() || role
      let unique = name,
        suffix = 1
      while (names.has(unique.toLowerCase())) unique = name + '_' + ++suffix
      names.add(unique.toLowerCase())
      return {
        ...input,
        tracks: ids,
        mixerTap: pick(ids),
        output: { ...o, name: unique, channels: channelCount(ids) }
      }
    })
  }, [
    project,
    revision,
    o,
    start,
    end,
    mix,
    choice,
    sound,
    extra,
    valid,
    template,
    match,
    ignoreSolo,
    tap,
    bus,
    nodes,
    seq.mixer,
    tailMode,
    seconds,
    count
  ])
  useEffect(() => {
    let live = true
    result(undefined)
    fail('')
    if (!inputs.length || caps.status === 'checking') return
    const id = setTimeout(async () => {
      try {
        let combined: Check | undefined,
          needed = 0
        for (const input of inputs) {
          const r = await window.studio?.engine({ op: 'preflight', input, projectFolder })
          if (!live) return
          if (!r?.check) {
            fail(r?.issue ?? 'access')
            return
          }
          const c = r.check
          if (o.format === 'wav')
            needed +=
              c.duration *
                o.sample *
                o.channels *
                (o.audio.includes('16') ? 2 : o.audio.includes('24') ? 3 : 4) +
              1024
          if (!combined) combined = c
          else {
            combined.free = Math.min(combined.free, c.free)
            combined.errors = [...new Set([...combined.errors, ...c.errors])]
            combined.warnings = [...new Set([...combined.warnings, ...c.warnings])]
          }
        }
        if (combined && needed > combined.free && !combined.errors.includes('disk'))
          combined.errors.push('disk')
        result(combined)
      } catch {
        if (live) fail('access')
      }
    }, 280)
    return () => {
      clearTimeout(id)
      live = false
    }
  }, [inputs, caps.status, projectFolder, folder, path, o])
  const jobs = async (start: boolean) => {
    working(true)
    program.pause()
    const token = session()
    try {
      await capture('export', useProjectStore.getState(), {
        settings: o,
        start: inputs[0].range.start,
        end: inputs[0].range.end,
        sequence: seq.id
      })
      if (useProjectStore.getState().project !== project) return
      let id = ''
      for (const input of inputs) {
        if (session() !== token) return
        const r = await request({ op: 'export', input, projectFolder, session: token, ko: ko(), start })
        if (r.check) {
          result(r.check)
          return
        }
        if (!r.id) return
        id = r.id
      }
      if (id) {
        recent(o)
        useEngine.setState({ selected: id })
        openDialog('processingQueue')
      }
    } finally {
      working(false)
    }
  }
  const duration = Math.max(0, end - start) / fps(rate)
  const errors = !count
    ? [l(...ui55.engine.uiAddClipsToTheSequence)]
    : !valid
      ? ['range']
      : !inputs.length
        ? [l(...ui55.engine.uiCheckSettingsAndSelection)]
        : problem
          ? [problem]
          : (check?.errors ?? [])
  const meter = o.audio !== 'none' && inputs.length > 0
  const measuring = meter && (peaks === 'running' || (!!validation && peaks === 'idle'))
  const disabled = busy || !check || errors.length > 0 || measuring
  const w = o.fit === 'original' || sound ? s.width : o.width,
    h = o.fit === 'original' || sound ? s.height : o.height
  const outputSize =
    sound && o.format === 'wav'
      ? fileSize(
          duration *
            o.sample *
            o.channels *
            (o.audio.includes('16') ? 2 : o.audio.includes('24') ? 3 : 4) *
            inputs.length
        )
      : estimate(o, duration)
  const toggle = (
    k:
      | 'preFader'
      | 'clipEffects'
      | 'trackAutomation'
      | 'trackGain'
      | 'clipGain'
      | 'includeMuted'
      | 'raw'
      | 'thorough'
      | 'openFolder',
    label: string
  ) => (
    <label>
      <input
        type="checkbox"
        checked={extra[k]}
        disabled={extra.raw && (k === 'trackGain' || k === 'clipGain')}
        onChange={(e) => update({ ...extra, [k]: e.target.checked })}
      />{' '}
      {label}
    </label>
  )
  return (
    <div className="eng exportPage">
      <section>
        <h3>
          <Layers size={15} /> {l(...ui55.engine.uiSourceSequence)}
        </h3>
        <strong>{seq.name}</strong>
        <small>
          {s.width} × {s.height}　·　{+fps(rate).toFixed(3)} fps
          <br />
          {timecode(count, rate)}　·　{all.length} {l(...ui55.engine.uiClips)}　·　{seq.tracks.length}{' '}
          {l(...ui55.engine.uiTracks)}
        </small>
        <hr />
        <h3>{l(...ui55.engine.uiExportRange)}</h3>
        <select
          aria-label={l(...ui55.engine.uiExportRange)}
          value={mode}
          onChange={(e) => range(e.target.value)}
        >
          {Object.keys(bounds).map((k, i) => (
            <option key={k} value={k}>
              {
                [
                  l(...ui55.engine.uiEntireSequence),
                  l(...ui55.engine.uiWorkArea),
                  l(...ui55.engine.uiSequenceInOut),
                  l(...ui55.engine.uiSelectedClipsRange),
                  l(...ui55.engine.uiCustomRange)
                ][i]
              }
            </option>
          ))}
        </select>
        {mode === 'custom' ? (
          <div className="engPair">
            <input aria-label={uiText55('locIn')} value={from} onChange={(e) => setFrom(e.target.value)} />
            <input aria-label={uiText55('locOut')} value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
        ) : (
          <code>{valid ? timecode(start, rate) + ' → ' + timecode(end, rate) : '—'}</code>
        )}
        <small>{l(...ui55.engine.uiOutMarksTheFirstExcludedFrame)}</small>
        <hr />
        <h3>{l(...ui55.engine.uiRenderPresets)}</h3>
        <Presets
          id={preset}
          o={o}
          settings={s}
          apply={(k, v) => {
            setPreset(k)
            change(v)
            how(k === 'Professional Audio Stems' ? 'pack' : 'full')
            tapping('postPan')
            sourceChannels(false)
            setTail('trim')
            update(advancedDefaults)
          }}
        />
        <hr />
        <strong>{l(...ui55.engine.uiPreflight)}</strong>
        {!!errors.length && (
          <strong className="warn">
            {check?.errors.length ? l(...ui55.engine.uiBlockedResolveErrors) : l(...ui55.common.uiError)}
          </strong>
        )}
        {!errors.length && (
          <span className="ready">
            {measuring
              ? l(...ui55.engine.uiCheckingMix)
              : check?.warnings.length || (meter && peaks === 'warning')
                ? l(...ui55.engine.uiWarningReviewBeforeExport)
                : check
                  ? l(...ui55.engine.uiReadyToExport)
                  : l(...ui55.engine.uiChecking)}
          </span>
        )}
        {[...errors, ...(check?.warnings ?? [])].map((msg, i) => {
          const [key, detail, id, at] = msg.split('|')
          return (
            <div className="warn" key={i}>
              {t(key)} {detail}
              {at && Number.isSafeInteger(+at) && (
                <button
                  onClick={() => {
                    program.seek(+at)
                    back()
                  }}
                >
                  {l(...ui55.engine.uiGoToTime)}
                </button>
              )}
              {id && (
                <button
                  onClick={() => {
                    const clip = all.find((x) => x.id === id)
                    if (clip) select([id])
                    program.seek(
                      clip?.startFrame ??
                        seq.captions?.tracks.flatMap((t) => t.cues).find((c) => c.id === id)?.startFrame ??
                        0
                    )
                    back()
                  }}
                >
                  {l(...ui55.engine.uiGoToClip)}
                </button>
              )}
              {id && ['offline', 'expired', 'access'].includes(key) && (
                <button
                  onClick={() => {
                    const asset = project.mediaAssets.find(
                      (a) => a.id === all.find((c) => c.id === id)?.assetId
                    )
                    if (asset) void relink(asset)
                  }}
                >
                  {l(...ui55.engine.uiRelinkMedia)}
                </button>
              )}
            </div>
          )
        })}
        {!sound && <Selection o={o} />}
        <Issue />
      </section>
      <OutputPreview
        o={o}
        width={w}
        height={h}
        rate={rate}
        start={valid ? start : 0}
        end={valid ? end : count}
        mark={(a, b) => {
          range('custom')
          setFrom(timecode(a, rate))
          setTo(timecode(b, rate))
        }}
      />
      <section>
        <div className="engLine">
          <h3>{l(...ui55.engine.uiExportSettings)}</h3>
          <button aria-pressed={details} onClick={() => show(!details)}>
            {l(...ui55.common.uiAdvanced)}
          </button>
        </div>
        <div className="engPair">
          <button
            aria-pressed={!sound}
            onClick={() => {
              change({ ...matching, name: o.name, device: hwPrefs.device })
              how('full')
              setPreset('match')
              update(advancedDefaults)
            }}
          >
            <Film size={13} /> {l(...ui55.common.uiVideo)}
          </button>
          <button
            aria-pressed={sound}
            onClick={() => {
              const prefs = seq.audioExport
              set({
                ...defaultsFor('audio'),
                name: o.name,
                format: 'wav',
                audio: prefs?.depth ?? 'pcm_s24le',
                sample: prefs?.sample ?? 48000,
                channels: prefs?.channels === 'mono' ? 1 : 2
              })
              update({
                ...advancedDefaults,
                preFader: prefs?.pre ?? false,
                clipEffects: prefs?.effects ?? true,
                trackAutomation: prefs?.automation ?? true
              })
            }}
          >
            <AudioLines size={13} /> {l(...ui55.engine.uiAudioOnly)}
          </button>
        </div>
        {mix !== 'pack' && (
          <Field label={l(...ui55.engine.uiFileName)}>
            <input value={o.name} maxLength={150} onChange={(e) => change({ ...o, name: e.target.value })} />
          </Field>
        )}
        <small className="dest">
          {projectFolder ? path.replace(/[^/\\]+$/, 'Exports') : folder}
          {mix !== 'pack' && '　/　' + o.name + '.' + o.format}
        </small>
        <div className="engPair">
          <button disabled={!path} aria-pressed={projectFolder} onClick={() => location(true)}>
            Exports
          </button>
          <button
            onClick={async () => {
              const r = await request({ op: 'folder' })
              if (r.state?.folder) location(false)
            }}
          >
            <FolderOpen size={13} /> {l(...ui55.engine.uiBrowse)}
          </button>
        </div>
        {!!recentFolders?.length && (
          <select
            aria-label={l(...ui55.engine.uiRecentFolders)}
            value=""
            onChange={async (e) => {
              const r = await request({ op: 'recentFolder', index: +e.target.value })
              if (r.state?.folder) location(false)
            }}
          >
            <option disabled value="">
              {l(...ui55.engine.uiRecentFolders)}
            </option>
            {recentFolders.map((p, i) => (
              <option key={p} value={i}>
                {p}
              </option>
            ))}
          </select>
        )}
        <Pick
          label={l(...ui55.engine.uiIfFileExists)}
          value={o.collision}
          list={['rename', 'stop', 'replace'] as const}
          on={(collision) => change({ ...o, collision })}
        />
        <hr />
        <label>
          <input type="checkbox" checked={!ignoreSolo} onChange={() => ignore(!ignoreSolo)} />{' '}
          {l(...ui55.engine.uiApplySoloToExport)}
        </label>
        {sound && (
          <>
            <Pick
              label={l(...ui55.engine.uiAudioSource)}
              value={mix}
              list={[
                'full',
                'tracks',
                'clips',
                'each',
                'role',
                'chosen',
                'bus',
                ...(o.format === 'wav' ? ['pack'] : [])
              ]}
              on={how}
              show={(k) =>
                ({
                  pack: l(...ui55.engine.uiProfessionalStemsMaster),
                  bus: l(...ui55.engine.uiBusSubmixReturn),
                  full: l(...ui55.engine.uiFullMix),
                  tracks: l(...ui55.engine.uiSelectedTracks),
                  clips: l(...ui55.engine.uiSelectedClips),
                  each: l(...ui55.engine.uiIndividualTracks),
                  role: l(...ui55.engine.uiStemsByRole),
                  chosen: l(...ui55.engine.uiSelectedStemsByRole)
                })[k]!
              }
            />
            {mix === 'pack' && o.format === 'wav' && (
              <small>
                {inputs.map((x) => x.output.name + '.wav').join(' · ')}
                <br />
                {l(...ui55.engine.uiIncludesAvailableRolesCustomTracksFeed)}
              </small>
            )}
            {mix === 'bus' && (
              <Field label={l(...ui55.engine.uiOutputBus)}>
                <select value={bus} onChange={(e) => selectBus(e.target.value)}>
                  <option value="">—</option>
                  {nodes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            {!['full', 'clips'].includes(mix) && (
              <>
                <Field label={l(...ui55.engine.uiStemSignal)}>
                  <select value={tap} onChange={(e) => tapping(e.target.value as Stage)}>
                    {stages.map((v, i) => (
                      <option key={v} value={v}>
                        {l(
                          v,
                          [
                            '입력 전',
                            '입력 후',
                            '효과 전',
                            '효과 후',
                            '페이더 전',
                            '페이더 후',
                            '팬 후',
                            '버스 후',
                            '마스터 출력'
                          ][i]
                        )}
                      </option>
                    ))}
                  </select>
                </Field>
                <small>{l(...ui55.engine.uiPostPanIncludesTheSelectedStrip)}</small>
              </>
            )}
            {(mix === 'tracks' || mix === 'chosen') &&
              tracks.map((x) => (
                <label key={x.id}>
                  <input
                    type="checkbox"
                    checked={choice.trackIds.includes(x.id)}
                    onChange={(e) =>
                      useSelectionStore.setState({
                        trackIds: e.target.checked
                          ? [...choice.trackIds, x.id]
                          : choice.trackIds.filter((id) => id !== x.id)
                      })
                    }
                  />{' '}
                  {x.name}
                </label>
              ))}
            {['each', 'role', 'chosen'].includes(mix) && (
              <>
                <Field label={l(...ui55.engine.uiStemNaming)}>
                  <input value={template} maxLength={120} onChange={(e) => setName(e.target.value)} />
                </Field>
                <small>{'{name} · {role} · {track} · {n}'}</small>
                <small>
                  {inputs
                    .slice(0, 6)
                    .map((v) => v.output.name)
                    .join(' · ')}
                </small>
                <small>
                  {inputs.length} {l(...ui55.engine.uiFilesTimelineAlignmentPreserved)}
                </small>
              </>
            )}
            <label>
              <input type="checkbox" checked={match} onChange={(e) => sourceChannels(e.target.checked)} />
              {l(...ui55.engine.uiMatchSourceStereoForMixedLayouts)}
            </label>
            {toggle('preFader', l(...ui55.engine.uiPreFaderBypassTrackProcessing))}

            {toggle('trackAutomation', l(...ui55.engine.uiIncludeTrackAutomation))}
            {toggle('clipEffects', l(...ui55.engine.uiIncludeClipEffects))}
            {o.format === 'wav' && (
              <button
                disabled={!o.audio.startsWith('pcm')}
                onClick={() => {
                  const prefs: Preferences = {
                    sample: o.sample === 44100 || o.sample === 96000 ? o.sample : 48000,
                    depth: o.audio as Preferences['depth'],
                    channels: match ? 'source' : o.channels === 1 ? 'mono' : 'stereo',
                    pre: !!extra.preFader,
                    effects: !!extra.clipEffects,
                    automation: !!extra.trackAutomation,
                    template
                  }
                  modify(
                    (p) => ({
                      sequences: p.sequences.map((s) => (s.id === seq.id ? { ...s, audioExport: prefs } : s))
                    }),
                    { type: 'project', label: 'audio' }
                  )
                }}
              >
                {l(...ui55.engine.uiRememberWAVSettingsInProject)}
              </button>
            )}
            {sound && (
              <label>
                {l(...ui55.engine.uiEffectTail)}
                <select value={tailMode} disabled={end !== count} onChange={(e) => setTail(e.target.value)}>
                  <option value="trim">{l(...ui55.engine.uiTrim)}</option>
                  <option value="extend">{l(...ui55.engine.uiPreserve)}</option>
                  <option value="fade">{l(...ui55.engine.uiExtendFade)}</option>
                </select>
                {end !== count
                  ? l(...ui55.engine.uiOnlyAtSequenceEnd)
                  : tailMode !== 'trim' && (
                      <>
                        {l(...ui55.common.uiMaxSeconds)}
                        <input
                          type="number"
                          min={0}
                          max={32}
                          value={seconds}
                          onChange={(e) => setSeconds(Math.max(0, Math.min(32, +e.target.value)))}
                        />
                      </>
                    )}
              </label>
            )}
            {toggle('includeMuted', l(...ui55.engine.uiIncludeMutedTracksAndClips))}
            {toggle('raw', l(...ui55.engine.uiRawLevelsBypassEffects))}
            {toggle('trackGain', l(...ui55.engine.uiApplyTrackVolume))}
            {toggle('clipGain', l(...ui55.engine.uiApplyClipVolume))}
          </>
        )}
        {seq.autoMix && (
          <label>
            {l(...ui55.common.uiAutoMix)}
            <select
              value={extra.autoMode ?? 'processed'}
              onChange={(e) => update({ ...extra, autoMode: e.target.value as RenderInput['autoMode'] })}
            >
              <option value="processed">{l(...ui55.engine.uiProcessed)}</option>
              <option value="original">{l(...ui55.common.uiOriginal)}</option>
              <option value="duck">{l(...ui55.engine.uiDuckingOnly)}</option>
            </select>
          </label>
        )}
        {details || sound ? (
          <Encoding o={o} set={set} sound={sound} render />
        ) : (
          <>
            <div className="engLine">
              <span>{l(...ui55.common.uiVideo)}</span>
              {o.video} · {o.format.toUpperCase()}
            </div>
            <div className="engLine">
              <span>{l(...ui55.common.uiAudio2)}</span>
              {o.audio} · {o.sample} Hz
            </div>
            <Pick
              label={l(...ui55.engine.uiScaling)}
              value={o.fit}
              list={['fit', 'fill', 'stretch', 'original'] as const}
              on={(fit) => set({ fit })}
            />
            <Pick
              label={l(...ui55.common.uiEncoder)}
              value={o.device}
              list={hw}
              show={(d) =>
                d === 'cpu' || d === 'auto' ? l(d, d === 'cpu' ? 'CPU' : '자동') : d.toUpperCase()
              }
              disable={(d) =>
                !['auto', 'cpu'].includes(d) &&
                !pickEncoder(
                  { ...o, device: d },
                  caps,
                  o.video === 'libx264'
                    ? 'h264'
                    : o.video === 'libx265'
                      ? 'hevc'
                      : o.video.includes('av1')
                        ? 'av1'
                        : ''
                ).hardware
              }
              on={(device) => set({ device })}
            />
            <small>{l(...ui55.engine.uiUseAdvancedToChangeFormatQuality)}</small>
          </>
        )}
        {details && !sound && o.video === 'libx264' && (
          <>
            <Pick
              label={l(...ui55.engine.uiProfile)}
              value={extra.profile}
              list={['auto', 'baseline', 'main', 'high'] as const}
              on={(profile) => {
                update({ ...extra, profile })
                setPreset('custom')
              }}
            />
            <Pick
              label={l(...ui55.engine.uiLevel)}
              value={extra.level}
              list={['auto', '4.0', '4.1', '4.2', '5.0', '5.1', '5.2'] as const}
              on={(level) => {
                update({ ...extra, level })
                setPreset('custom')
              }}
            />
            <Num
              label="B-frames"
              value={extra.bFrames}
              min={-1}
              max={8}
              on={(bFrames) => {
                update({ ...extra, bFrames })
                setPreset('custom')
              }}
            />
          </>
        )}
        <hr />
        {meter && <MixCheck items={inputs} request={validation} report={setPeaks} />}
        {toggle('thorough', l(...ui55.engine.uiFullDecodeVerification))}
        {toggle('openFolder', l(...ui55.engine.uiOpenFolderWhenComplete))}
      </section>
      <div className="engActions exportBar">
        <div>
          <strong>
            {busy
              ? l(...ui55.engine.uiPreparing)
              : errors.length
                ? t(errors[0].split('|')[0])
                : measuring
                  ? l(...ui55.engine.uiCheckingMix)
                  : check
                    ? l(...ui55.engine.uiReady)
                    : l(...ui55.engine.uiChecking)}
          </strong>
          <small>
            {duration.toFixed(2)} s · {l(...ui55.engine.uiEstimatedSize)}{' '}
            {outputSize === '—' ? l(...ui55.engine.uiVariable) : outputSize} · {l(...ui55.engine.uiFree)}{' '}
            {check ? fileSize(check.free) : '—'}
          </small>
        </div>
        <i />
        <button onClick={back}>{l(...ui55.common.uiCancel)}</button>
        <button onClick={() => openDialog('processingQueue')}>{l(...ui55.engine.uiQueue)}</button>
        <button disabled={disabled} onClick={() => void jobs(false)}>
          {l(...ui55.engine.uiAddToQueue)}
        </button>
        <button
          className="primary"
          disabled={disabled}
          data-testid="render-now"
          onClick={() => void jobs(true)}
        >
          {l(...ui55.common.uiExport)}
        </button>
      </div>
    </div>
  )
}
