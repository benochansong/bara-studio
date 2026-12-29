import { ui55 } from '../i18n/labels'
import { launch } from '../duck/state'
import { Workspace } from '../fx/Workspace'
import { useEffect, useMemo, useState } from 'react'
import { SlidersVertical, Play, Pause, X, Search, Pin } from 'lucide-react'
import { active } from '../../../shared/project'
import { boardFor } from '../../../shared/mixer/board'
import { reset } from '../../../shared/mixer/plan'
import { useLabel } from '../components/engine/state'
import { useProjectStore } from '../stores/editor'
import { Monitor } from '../components/preview/Monitor'
import { useLibrary } from '../features/media'
import { program } from '../preview/transport'
import { get, set, useMixer } from './session'
import { apply, cancel, choose, commit, multi, observe, review, toggle } from './actions'
import { Bus, ChannelSettings, Groups, Rack, Sends } from './Routing'
import { Lane, MonitorTools, Plans, Snapshots } from './Tools'
import { Strip, nameOf } from './Strip'
import css from './Mixer.module.css'
const tabs = ['strip', 'bus', 'send', 'fx', 'auto', 'group', 'snap', 'preset', 'output']
const inspectors = [ChannelSettings, Bus, Sends, Rack, Lane, Groups, Snapshots, Plans, MonitorTools]
export function Mixer() {
  const seq = useProjectStore((s) => active(s.project))
  const { size, master, dock, tab, open, ids, preview, pin, error, plan, armed } = useMixer()
  const [fxOpen, showFX] = useState(false)
  const [search, find] = useState(''),
    [filter, show] = useState('all')
  const playing = program.use((s) => s.playing),
    l = useLabel()
  const source = useMemo(() => boardFor(seq), [seq])
  const b = preview ?? source,
    main = b.channels.find((c) => c.type === 'master')!
  const c = b.channels.find((x) => x.id === ids[0]) ?? (master ? main : b.channels[0])
  const Inspector = inspectors[tabs.indexOf(tab)] ?? ChannelSettings
  useEffect(() => {
    useLibrary.setState({ source: false })
    return observe()
  }, [])
  useEffect(() => {
    if (!get().ids.some((id) => b.channels.some((x) => x.id === id))) choose(b.channels[0])
  }, [source])
  const strips = b.channels.filter((x) =>
    x.type === 'master'
      ? !pin
      : !master &&
        nameOf(x, l).toLowerCase().includes(search.toLowerCase()) &&
        (filter === 'all' ||
          filter === x.type ||
          (filter === 'selected' && ids.includes(x.id)) ||
          (filter === 'used' && (x.type !== 'track' || seq.tracks.find((t) => t.id === x.id)?.clips.length)))
  )
  const visible = master && pin ? [] : strips
  const message =
    error === 'cycle'
      ? l(...ui55.mixer.uiRoutingCycle)
      : error === 'duplicate'
        ? l(...ui55.mixer.uiDuplicateConnection)
        : error === 'preview'
          ? l(...ui55.mixer.uiFinishPreviewOrRecordingFirst)
          : error === 'stale'
            ? l(...ui55.mixer.uiProjectChanged)
            : error === 'tail'
              ? l(...ui55.mixer.uiDelayExceeds8S)
              : error === 'locked'
                ? l(...ui55.mixer.uiChannelLocked)
                : l(...ui55.mixer.uiCheckSelectionRoutingAndValues)
  const issue = error === 'conflict' ? l(...ui55.mixer.uiSomeTargetsAreLockedOrExceed) : message
  if (!open) return null
  return (
    <div className={css.mixer} data-size={size} data-dock={dock}>
      <header>
        <SlidersVertical size={15} />
        <b>{l(...ui55.common.uiMixer)}</b>
        <button onClick={() => program.toggle()} title={l(...ui55.common.uiPlayPause)}>
          {playing ? <Pause size={15} /> : <Play size={15} />}
        </button>
        <button
          disabled={!!plan || armed}
          aria-pressed={fxOpen}
          onClick={() => {
            cancel()
            showFX(!fxOpen)
          }}
        >
          {l(...ui55.mixer.uiAudioFX)}
        </button>
        <button disabled={!!plan || armed || !!preview} onClick={launch}>
          {l(...ui55.common.uiAutoMix)}
        </button>
        <select value={size} onChange={(e) => set({ size: e.target.value })}>
          {['compact', 'normal', 'expanded'].map((v, i) => (
            <option key={v} value={v}>
              {l(['Compact', 'Normal', 'Expanded'][i], ['좁게', '기본', '넓게'][i])}
            </option>
          ))}
        </select>
        <button aria-pressed={dock} onClick={() => set({ dock: !dock })}>
          {l(...ui55.common.uiTimeline)}
        </button>
        <button
          aria-pressed={master}
          onClick={() => {
            set({ master: !master })
            choose(main)
          }}
        >
          {l(...ui55.mixer.uiMasterOnly)}
        </button>
        <button aria-pressed={pin} onClick={() => set({ pin: !pin })} title={l(...ui55.mixer.uiPinMaster)}>
          <Pin size={14} />
        </button>
        <Search size={14} />
        <input
          aria-label={l(...ui55.mixer.uiSearchChannels)}
          placeholder={l(...ui55.mixer.uiFindChannel)}
          value={search}
          onChange={(e) => find(e.target.value)}
        />
        <select value={filter} onChange={(e) => show(e.target.value)}>
          {['all', 'track', 'bus', 'submix', 'return', 'selected', 'used'].map((v, i) => (
            <option key={v} value={v}>
              {l(v, '전체,트랙,버스,서브믹스,리턴,선택됨,사용 중'.split(',')[i])}
            </option>
          ))}
        </select>
        <button onClick={() => multi('solo', false)}>{l(...ui55.mixer.uiClearSolo)}</button>
        <button onClick={() => multi('muted', false)}>{l(...ui55.mixer.uiUnmute)}</button>
        <button aria-pressed={b.bypass} onClick={() => commit({ ...b, bypass: !b.bypass })}>
          {l(...ui55.mixer.uiBypassFX)}
        </button>
        <button
          onClick={() =>
            review(
              { ...source, channels: source.channels.map((x) => (x.locked ? x : reset(x))) },
              l(...ui55.common.uiReset)
            )
          }
        >
          {l(...ui55.common.uiReset)}
        </button>
        <button
          onClick={() => {
            set({ dock: false, master: false, pin: true, size: 'normal', collapsed: [], tab: 'strip' })
            show('all')
            find('')
          }}
        >
          {l(...ui55.common.uiResetView)}
        </button>
        <button title={l(...ui55.mixer.uiCloseMixer)} onClick={toggle}>
          <X size={16} />
        </button>
      </header>
      {error && (
        <button role="alert" onClick={() => set({ error: '' })}>
          ⚠ {issue} ×
        </button>
      )}
      {(plan || armed) && (
        <header>
          <b>{armed ? l(...ui55.mixer.uiRecordingArmed) : plan?.presetId}</b>
          {plan && <button onClick={apply}>{l(...ui55.mixer.uiApplyMix)}</button>}
          <button onClick={cancel}>{l(...ui55.common.uiCancel)}</button>
        </header>
      )}
      {fxOpen ? (
        <Workspace close={() => showFX(false)} />
      ) : (
        <div className={css.console}>
          <article>
            <div className={css.bank}>
              {visible.map((x) => (
                <Strip
                  key={x.id}
                  c={x}
                  n={
                    x.type === 'master'
                      ? 'Σ'
                      : x.id.length <= 4
                        ? x.id
                        : String(b.channels.indexOf(x) + 1).padStart(2, '0')
                  }
                  selected={ids.includes(x.id)}
                  b={b}
                />
              ))}
            </div>
            {pin && <Strip c={main} n="Σ" selected={ids.includes(main.id)} b={b} />}
          </article>
          <aside>
            <nav>
              {tabs.map((v, i) => (
                <button key={v} aria-pressed={tab === v} onClick={() => set({ tab: v })}>
                  {l(
                    ['Strip', 'Routing', 'Sends', 'FX', 'Auto', 'Groups', 'Snapshots', 'Presets', 'Output'][
                      i
                    ],
                    ['채널', '경로', '센드', '효과', '자동화', '그룹', '스냅샷', '프리셋', '출력'][i]
                  )}
                </button>
              ))}
            </nav>
            <div className={css.inspector}>
              <b style={{ color: c.color }}>
                {nameOf(c, l)} {c.locked ? '🔒' : ''}
              </b>
              {plan && (
                <fieldset>
                  <legend>{l(...ui55.mixer.uiMixPreview)}</legend>
                  {plan.warnings.length > 0 && <small>🔒 {plan.warnings.join(', ')}</small>}
                  {plan.conflicts.length > 0 && (
                    <small>
                      ⚠ {l(...ui55.common.uiAutomation)} {plan.conflicts.join(', ')}
                    </small>
                  )}
                  {[
                    plan.gainChanges,
                    plan.panChanges,
                    plan.routingChanges,
                    plan.sendChanges,
                    plan.effectChanges,
                    plan.automationChanges
                  ].map((group, i) =>
                    group.length ? (
                      <details key={i}>
                        <summary>
                          {l(
                            ['Gain', 'Pan', 'Routing', 'Sends', 'FX', 'Automation'][i],
                            ['게인', '팬', '경로', '센드', '효과', '자동화'][i]
                          )}{' '}
                          · {group.length}
                        </summary>
                        {group.map((d) => (
                          <p key={d.id}>
                            {d.name} · {d.before.slice(0, 180)} → {d.after.slice(0, 180)}
                          </p>
                        ))}
                      </details>
                    ) : null
                  )}
                </fieldset>
              )}
              <Inspector key={c.id + tab} b={b} c={c} />
            </div>
            <div className={css.preview}>
              <Monitor />
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}
