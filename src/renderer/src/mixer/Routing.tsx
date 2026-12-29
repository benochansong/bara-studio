import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { isAdvanced, names, kor } from '../../../shared/fx/registry'
import { useState } from 'react'
import { roles } from '../../../shared/audio/model'
import { createBus, removeBus } from '../../../shared/mixer/board'
import {
  makeEffect,
  types,
  type Channel,
  type Effect,
  type Send,
  type Group
} from '../../../shared/mixer/schema'
import { compatible } from '../../../shared/mixer/plan'
import { useLabel } from '../components/engine/state'
import { commit, multi, patch, paste, safe, choose } from './actions'
import { set, useMixer } from './session'
import { nameOf, NumberField, Param, Route, type Props } from './Strip'
export function ChannelSettings({ c, b }: Props) {
  const l = useLabel(),
    copy = useMixer((s) => s.copy)
  return (
    <>
      <label>
        {l(...ui55.common.uiName)}
        <input
          key={c.name}
          defaultValue={nameOf(c, l)}
          maxLength={100}
          onBlur={(e) => {
            if (e.target.value.trim() && e.target.value !== nameOf(c, l))
              patch(c, { name: e.target.value.trim() })
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
        />
      </label>
      <label>
        <input type="color" value={c.color} onChange={(e) => patch(c, { color: e.target.value })} />
        <select value={c.role} onChange={(e) => patch(c, { role: e.target.value as Channel['role'] })}>
          {roles.map((v, i) => (
            <option value={v} key={v}>
              {l(
                v,
                '내레이션,음악,효과음,환경음,대화,인터뷰,보이스오버,폴리,디자인,효과,사용자 지정'.split(',')[
                  i
                ]
              )}
            </option>
          ))}
        </select>
      </label>
      <Param c={c} id="mix-input" path="input" label={l(...ui55.mixer.uiInputGainDB)} />
      <Param c={c} path="pan" label={l(...ui55.common.uiPan)} />
      <Param c={c} path="balance" label={l(...ui55.common.uiBalance)} />
      <Param c={c} path="width" label={l(...ui55.mixer.uiStereoWidth)} />
      <div>
        {[0, 50, 100, 150, 200].map((width) => (
          <button key={width} onClick={() => patch(c, { width })}>
            {width}
          </button>
        ))}
      </div>
      <div>
        {(['phaseInvert', 'swap', 'dual'] as const).map((k, i) => (
          <button key={k} aria-pressed={c[k]} onClick={() => patch(c, { [k]: !c[k] })}>
            {l(['Phase Ø', 'Swap', 'Dual pan'][i], ['위상 Ø', '교환', '듀얼 팬'][i])}
          </button>
        ))}
      </div>
      {c.dual &&
        (['left', 'right'] as const).map((k) => (
          <label key={k}>
            {k === 'left' ? 'L' : 'R'}
            <NumberField value={c[k]} label={k} min={-100} max={100} on={(v) => patch(c, { [k]: v })} />
          </label>
        ))}
      <Route b={b} c={c} />
      {c.type !== 'master' && (
        <div>
          <button aria-pressed={c.enabled} onClick={() => patch(c, { enabled: !c.enabled })}>
            {l(...ui55.mixer.uiEnabled)}
          </button>
          <button aria-pressed={c.soloSafe} onClick={() => patch(c, { soloSafe: !c.soloSafe })}>
            {l(...ui55.mixer.uiSoloSafe)}
          </button>
        </div>
      )}
      <div>
        <button onClick={() => set({ copy: c })}>{l(...ui55.mixer.uiCopySettings)}</button>
        <button disabled={!copy} onClick={() => paste(c)}>
          {l(...ui55.common.uiPaste)}
        </button>
      </div>
      <div>
        <button onClick={() => multi('muted', true)}>{l(...ui55.mixer.uiMuteSelection)}</button>
        <button onClick={() => multi('solo', true)}>{l(...ui55.mixer.uiSoloSelection)}</button>
      </div>
    </>
  )
}
export function Bus({ b, c }: Props) {
  const l = useLabel(),
    ids = useMixer((s) => s.ids),
    [type, kind] = useState<'bus' | 'submix' | 'return'>('bus'),
    [name, edit] = useState(''),
    [assign, add] = useState(false),
    [confirm, ask] = useState(false)
  const affected = b.channels.filter((x) => x.output === c.id || x.sends.some((s) => s.target === c.id))
  return (
    <>
      <strong>{l(...ui55.mixer.uiRouting)}</strong>
      <div>
        {(['bus', 'submix', 'return'] as const).map((k, i) => (
          <button aria-pressed={type === k} key={k} onClick={() => kind(k)}>
            {l(k, ['버스', '서브믹스', '리턴'][i])}
          </button>
        ))}
      </div>
      <input
        placeholder={l(...ui55.mixer.uiBusName)}
        value={name}
        list="busNames"
        onChange={(e) => edit(e.target.value)}
      />
      <datalist id="busNames">
        {['Voice', 'Music', 'Sound Effects', 'Ambient', 'Dialogue', 'Foley', 'Reverb', 'Delay', 'Custom'].map(
          (x) => (
            <option key={x}>{x} Bus</option>
          )
        )}
      </datalist>
      <label>
        <input type="checkbox" checked={assign} onChange={() => add(!assign)} />
        {l(...ui55.mixer.uiAssignSelectedOutputs)} ({ids.length})
      </label>
      <button
        onClick={() =>
          safe(() => {
            const next = createBus(b, name.trim() || type + ' ' + b.channels.length, type, assign ? ids : [])
            commit(next)
            choose(next.channels.at(-2)!)
          })
        }
      >
        ＋ {l(...ui55.mixer.uiCreate)}
      </button>
      <hr />
      <strong>{nameOf(c, l)}</strong>
      <Route b={b} c={c} />
      {c.type !== 'master' && c.type !== 'track' && (
        <>
          <button
            onClick={() => {
              const next = createBus(b, c.name + ' 2', c.type as 'bus' | 'return' | 'submix')
              const x = next.channels.at(-2)!
              Object.assign(x, { ...c, id: x.id, name: x.name, locked: false })
              commit(next)
            }}
          >
            {l(...ui55.mixer.uiDuplicateBus)}
          </button>
          <small>
            {l(...ui55.mixer.uiDeleteRedirectsDirectInputsAndRemoves)} →{' '}
            {b.channels.find((x) => x.id === c.output)?.name}
          </small>
          <small>{affected.map((x) => nameOf(x, l)).join(' · ') || '—'}</small>
          <button
            disabled={c.locked}
            onClick={() => (confirm ? safe(() => commit(removeBus(b, c.id))) : ask(true))}
          >
            {confirm ? l(...ui55.mixer.uiConfirmDeletion) : l(...ui55.mixer.uiDeleteBus)}
          </button>
        </>
      )}
      <hr />
      {b.channels
        .filter((x) => x.output)
        .map((x) => (
          <button key={x.id} onClick={() => choose(x)}>
            {nameOf(x, l)} → {b.channels.find((v) => v.id === x.output)?.name}{' '}
            {x.sends.map((s) => ' + ' + b.channels.find((t) => t.id === s.target)?.name)}
          </button>
        ))}
    </>
  )
}
export function Sends({ c, b }: Props) {
  const l = useLabel()
  if (c.type === 'master') return <p>{l(...ui55.mixer.uiMasterOutput)}</p>
  function save(sends: Send[]) {
    patch(c, { sends, lanes: compatible({ ...c, sends }) })
  }
  const count = Math.min(16, Math.max(4, ...c.sends.map((s) => s.slot + 2)))
  return (
    <>
      <strong>{l(...ui55.mixer.uiParallelSends)}</strong>
      {Array.from({ length: count }, (_, slot) => {
        const s = c.sends.find((x) => x.slot === slot)
        const update = (values: Partial<Send>) =>
          save(c.sends.map((x) => (x === s ? { ...s, ...values } : x)))
        return (
          <fieldset key={slot}>
            <legend>{String.fromCharCode(65 + slot)}</legend>
            <select
              value={s?.target ?? ''}
              onChange={(e) => {
                const target = e.target.value
                if (!target) save(c.sends.filter((x) => x !== s))
                else if (s) update({ target })
                else
                  save([
                    ...c.sends,
                    {
                      slot,
                      id: crypto.randomUUID(),
                      target,
                      mode: 'post',
                      pan: 0,
                      enabled: true,
                      muted: false,
                      gainDb: -12
                    }
                  ])
              }}
            >
              <option value="">—</option>
              {b.channels
                .filter((x) => x.type !== 'track' && x.id !== c.id && x.id !== c.output)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    + {x.name}
                  </option>
                ))}
            </select>
            {s && (
              <>
                <Param c={c} path={'send/' + s.id} label="dB" />
                <label>
                  {l(...ui55.common.uiPan)}
                  <NumberField value={s.pan} min={-100} max={100} label="Pan" on={(pan) => update({ pan })} />
                </label>
                <div>
                  <button aria-pressed={s.enabled} onClick={() => update({ enabled: !s.enabled })}>
                    ON
                  </button>
                  <button aria-pressed={s.muted} onClick={() => update({ muted: !s.muted })}>
                    M
                  </button>
                  <button onClick={() => update({ mode: s.mode === 'pre' ? 'post' : 'pre' })}>
                    {l(s.mode, s.mode === 'pre' ? '페이더 전' : '페이더 후')}
                  </button>
                </div>
              </>
            )}
          </fieldset>
        )
      })}
    </>
  )
}
export function Rack({ c }: Props) {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    fx = useMixer((s) => s.fx)
  function save(inserts: Effect[]) {
    patch(c, { inserts, lanes: compatible({ ...c, inserts }) })
  }
  return (
    <>
      <button aria-pressed={c.bypass} onClick={() => patch(c, { bypass: !c.bypass })}>
        {l(...ui55.mixer.uiBypassStripFX)}
      </button>
      {Array.from({ length: 8 }, (_, i) => {
        const f = c.inserts[i]
        const update = (values: Partial<Effect>) =>
          save(c.inserts.map((x) => (x === f ? { ...x, ...values } : x)))
        const move = (n: number) => {
          const next = c.inserts.slice()
          next.splice(i, 1)
          next.splice(i + n, 0, f)
          save(next)
        }
        return (
          <fieldset key={f?.id ?? i}>
            <legend>FX {i + 1}</legend>
            <select
              value={f?.type ?? ''}
              onChange={(e) => {
                const type = e.target.value as Effect['type']
                if (!type) save(c.inserts.filter((x) => x !== f))
                else {
                  const x = makeEffect(type)
                  save(f ? c.inserts.map((y) => (y === f ? x : y)) : [...c.inserts, x])
                }
              }}
            >
              <option value="">—</option>
              {types.map((x, j) => (
                <option key={x} value={x}>
                  {isAdvanced(x)
                    ? l(names[j - 6], kor[j - 6])
                    : l(x, ['게인', '팬', '밸런스', '폭', '위상 반전', '딜레이'][j])}
                </option>
              ))}
            </select>
            {f && (
              <>
                {!isAdvanced(f.type) && (
                  <Param
                    c={c}
                    path={'fx/' + f.id}
                    label={f.type === 'delay' ? 'ms' : f.type === 'gain' ? 'dB' : l(...ui55.common.uiValue)}
                  />
                )}
                <label>
                  {l(...ui55.common.uiWet)} %
                  <NumberField value={f.wet} min={0} max={100} on={(wet) => update({ wet })} label="Wet" />
                </label>
                <div>
                  <button onClick={() => update({ enabled: !f.enabled })} aria-pressed={f.enabled}>
                    ON
                  </button>
                  <button onClick={() => update({ bypass: !f.bypass })} aria-pressed={f.bypass}>
                    {l(...ui55.common.uiBypass)}
                  </button>
                  <button aria-label={uiText55('aUp')} disabled={!i} onClick={() => move(-1)}>
                    ↑
                  </button>
                  <button aria-label={uiText55('aDown')} disabled={!c.inserts[i + 1]} onClick={() => move(1)}>
                    ↓
                  </button>
                </div>
                <div>
                  <button onClick={() => set({ fx: f })}>{l(...ui55.common.uiCopy)}</button>
                  <button
                    aria-label={uiText55('aAdd')}
                    disabled={c.inserts.length >= 8}
                    onClick={() => save([...c.inserts, { ...f, id: crypto.randomUUID() }])}
                  >
                    ＋
                  </button>
                  <button
                    aria-label={uiText55('aReset')}
                    onClick={() => update({ ...makeEffect(f.type), id: f.id })}
                  >
                    ↺
                  </button>
                  <button
                    aria-label={uiText55('aRemove')}
                    onClick={() => save(c.inserts.filter((x) => x !== f))}
                  >
                    ×
                  </button>
                </div>
              </>
            )}
            {fx && (
              <button
                disabled={!f && c.inserts.length === 8}
                onClick={() => {
                  const next = { ...fx, id: crypto.randomUUID() }
                  save(f ? c.inserts.map((x) => (x === f ? next : x)) : [...c.inserts, next])
                }}
              >
                {l(...ui55.common.uiPaste)} · {fx.type}
              </button>
            )}
          </fieldset>
        )
      })}
    </>
  )
}
export function Groups({ b }: Props) {
  const l = useLabel(),
    ids = useMixer((s) => s.ids)
  return (
    <>
      <small>{l(...ui55.mixer.uiCtrlClickToSelectMultipleStrips)}</small>
      <button
        disabled={!ids.length}
        onClick={() =>
          commit({
            ...b,
            groups: [
              ...b.groups,
              {
                name: l(...ui55.common.uiGroup) + ' ' + (b.groups.length + 1),
                id: crypto.randomUUID(),
                color: '#4285ff',
                members: ids,
                links: ['faderDb'],
                suspended: false
              }
            ]
          })
        }
      >
        {l(...ui55.mixer.uiLinkSelection)} · {ids.length}
      </button>
      {b.groups.map((g) => {
        const change = (patch: Partial<Group>) =>
          commit({ ...b, groups: b.groups.map((x) => (x === g ? { ...x, ...patch } : x)) })
        return (
          <fieldset key={g.id} style={{ borderColor: g.color }}>
            <label>
              <input type="color" value={g.color} onChange={(e) => change({ color: e.target.value })} />
              <input defaultValue={g.name} onBlur={(e) => change({ name: e.target.value })} />
            </label>
            <div>
              {(['faderDb', 'pan', 'muted', 'solo'] as const).map((v, i) => (
                <button
                  key={v}
                  aria-pressed={g.links.includes(v)}
                  onClick={() =>
                    change({ links: g.links.includes(v) ? g.links.filter((x) => x !== v) : [...g.links, v] })
                  }
                >
                  {['dB', l(...ui55.common.uiPan), 'M', 'S'][i]}
                </button>
              ))}
            </div>
            <button aria-pressed={g.suspended} onClick={() => change({ suspended: !g.suspended })}>
              {l(...ui55.mixer.uiSuspend)}
            </button>
            {b.channels.map((c) => (
              <label key={c.id}>
                <input
                  type="checkbox"
                  checked={g.members.includes(c.id)}
                  onChange={(e) =>
                    change({
                      members: e.target.checked ? [...g.members, c.id] : g.members.filter((x) => x !== c.id)
                    })
                  }
                />
                {nameOf(c, l)}
              </label>
            ))}
            <button onClick={() => commit({ ...b, groups: b.groups.filter((x) => x !== g) })}>
              {l(...ui55.mixer.uiDissolve)}
            </button>
          </fieldset>
        )
      })}
    </>
  )
}
