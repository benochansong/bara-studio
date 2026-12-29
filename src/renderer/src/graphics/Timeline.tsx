import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { Eye, EyeOff, Lock, Unlock, Trash2, Copy, ArrowUp, ArrowDown, Group, Ungroup } from 'lucide-react'
import { modes, type Mode } from '../../../shared/animation/model'
import { channelValue } from '../../../shared/graphics/animation'
import { uid, properties, type GraphicAnimation } from '../../../shared/graphics/model'
import type { Session } from './session'
import { tr } from './labels'
export function Timeline({ s }: { s: Session }) {
  const uiText55 = useLocaleText()

  const { d, v, n, ko, l, length, change, patch, select, selected } = s
  const [prop, field] = useState<GraphicAnimation['property']>('x'),
    [mode, curve] = useState<Mode>('ease-in-out')
  const c = v.channels.find((z) => z.property === prop),
    at = Math.max(0, n + d.offset - v.start)
  const time = c ? Math.round(Math.max(0, at - c.delay) / c.stretch) : at
  const raw = v[prop],
    value = typeof raw === 'number' ? raw : parseInt(raw.slice(1), 16)
  function write(ch?: GraphicAnimation) {
    patch({ channels: [...v.channels.filter((z) => z !== c), ...(ch ? [ch] : [])] })
  }
  function key(remove = false) {
    const keys = c?.keys.filter((k) => k.frame !== time) ?? []
    if (!remove)
      keys.push({
        id: uid(),
        frame: time,
        value,
        mode,
        easing: mode === 'cubic-bezier' ? { x1: 0.25, y1: 0, x2: 0.75, y2: 1 } : undefined
      })
    write(
      keys.length
        ? {
            id: uid(),
            property: prop,
            enabled: true,
            delay: 0,
            loop: false,
            reverse: false,
            stretch: 1,
            ...c,
            keys: keys.sort((a, b) => a.frame - b.frame)
          }
        : undefined
    )
  }
  const samples = c ? Array.from({ length: 80 }, (_, i) => channelValue(c, (i * (length - 1)) / 79)) : [0]
  const line = (a: number[]) =>
    a
      .map(
        (v, i) =>
          i * 4 + ',' + (52 - (48 * (v - Math.min(...a))) / Math.max(0.0001, Math.max(...a) - Math.min(...a)))
      )
      .join(' ')
  const tools = [
    ['duplicate', Copy, l(...ui55.common.uiDuplicate)],
    ['remove', Trash2, l(...ui55.common.uiDelete)],
    ['group', Group, l(...ui55.graphics.uiGroup)],
    ['ungroup', Ungroup, l(...ui55.common.uiUngroup)],
    ['up', ArrowUp, l(...ui55.graphics.uiUp)],
    ['down', ArrowDown, l(...ui55.graphics.uiDown)]
  ] as const
  return (
    <footer className="gc-timeline">
      <div>
        <div className="gc-row">
          {tools.map(([key, Icon, name]) => (
            <button key={key} title={name} onClick={() => s.edit(key)}>
              <Icon size={14} />
            </button>
          ))}
          {['alignX', 'alignY', 'spaceX', 'spaceY'].map((key, i) => (
            <button key={key} onClick={() => s.edit(key)}>
              {i < 2 ? l(...ui55.common.uiAlign) : l(...ui55.graphics.uiSpace2)} {key.slice(-1)}
            </button>
          ))}
        </div>
        <div className="gc-stack">
          {d.layers
            .slice()
            .reverse()
            .map((x) => (
              <div className="gc-lane" key={x.id}>
                <button
                  aria-pressed={selected.includes(x.id)}
                  onClick={(e) =>
                    select(e.shiftKey ? [x.id, ...selected.filter((id) => id !== x.id)] : [x.id])
                  }
                >
                  {x.parent ? '↳ ' : ''}
                  {tr(ko, x.name)} {x.text}
                </button>
                <button onClick={() => patch({ visible: !x.visible }, [x.id])}>
                  {x.visible ? <Eye size={13} /> : <EyeOff size={13} />}
                </button>
                <button onClick={() => patch({ locked: !x.locked }, [x.id])}>
                  {x.locked ? <Lock size={13} /> : <Unlock size={13} />}
                </button>
                <div
                  onClick={(e) =>
                    s.seek(
                      Math.min(
                        length - 1,
                        Math.floor(
                          ((e.clientX - e.currentTarget.getBoundingClientRect().left) * length) /
                            e.currentTarget.clientWidth
                        )
                      )
                    )
                  }
                >
                  <b
                    style={{
                      left: Math.min(100, ((x.start + x.delay) / length) * 100) + '%',
                      right: Math.max(0, 100 - (x.end / length) * 100) + '%'
                    }}
                  />
                  {x.channels.flatMap((z) =>
                    z.keys.map((k) => (
                      <i
                        key={k.id}
                        style={{
                          left: ((k.frame * z.stretch + z.delay + x.start - d.offset) / length) * 100 + '%'
                        }}
                      />
                    ))
                  )}
                  <span style={{ left: (n / length) * 100 + '%' }} />
                </div>
              </div>
            ))}
        </div>
      </div>
      <div>
        <div className="gc-row">
          {(['startFrame', 'entry', 'hold', 'exit'] as const).map((k, i) => (
            <label key={k}>
              {l(['Start', 'IN', 'HOLD', 'OUT'][i], ['시작', '등장', '유지', '퇴장'][i])}
              <input
                type="number"
                disabled={d.timeLocked}
                min={0}
                value={k === 'hold' ? Math.max(0, length - d.entry - d.exit) : d[k]}
                onChange={(e) => {
                  const x = +e.target.value
                  change(
                    k === 'hold'
                      ? { ...d, endFrame: d.startFrame + x + d.entry + d.exit }
                      : k === 'startFrame'
                        ? { ...d, startFrame: x, endFrame: x + length }
                        : { ...d, [k]: x }
                  )
                }}
              />
            </label>
          ))}
        </div>
        <div className="gc-row">
          <select value={prop} onChange={(e) => field(e.target.value as typeof prop)}>
            {properties.map((k) => (
              <option value={k} key={k}>
                {tr(ko, k)}
              </option>
            ))}
          </select>
          <select value={mode} onChange={(e) => curve(e.target.value as Mode)}>
            {modes.map((k) => (
              <option key={k} value={k}>
                {tr(ko, k)}
              </option>
            ))}
          </select>
          <button aria-label={uiText55('aAddKey')} data-testid="gc-key" onClick={() => key()}>
            ◆ +
          </button>
          <button aria-label={uiText55('aRemoveKey')} onClick={() => key(true)}>
            ◆ −
          </button>
          {c && (
            <>
              <button aria-pressed={c.loop} onClick={() => write({ ...c, loop: !c.loop })}>
                {l(...ui55.common.uiLoop)}
              </button>
              <button aria-pressed={c.reverse} onClick={() => write({ ...c, reverse: !c.reverse })}>
                {l(...ui55.graphics.uiReverse2)}
              </button>
            </>
          )}
        </div>
        {c ? (
          <>
            <div className="gc-row">
              {(['delay', 'stretch'] as const).map((k) => (
                <label key={k}>
                  {k === 'delay' ? l(...ui55.graphics.uiDelay) : l(...ui55.graphics.uiStretch)}
                  <input
                    type="number"
                    value={c[k]}
                    step={k === 'delay' ? 1 : 0.1}
                    onChange={(e) => write({ ...c, [k]: +e.target.value })}
                  />
                </label>
              ))}
              <select
                value={time}
                onChange={(e) =>
                  s.seek(
                    Math.max(
                      0,
                      Math.min(
                        length - 1,
                        Math.round(+e.target.value * c.stretch + c.delay + v.start - d.offset)
                      )
                    )
                  )
                }
              >
                <option value={time}>
                  {l(...ui55.common.uiFrame)} {time}
                </option>
                {c.keys.map((k) => (
                  <option key={k.id} value={k.frame}>
                    ◆ {k.frame} · {k.value}
                  </option>
                ))}
              </select>
            </div>
            <svg viewBox="0 0 320 56" style={{ height: 62, width: '100%' }}>
              <polyline points={line(samples)} stroke="#75e5d7" fill="none" />
              <polyline
                points={line(samples.map((v, i) => (i ? v - samples[i - 1] : 0)))}
                stroke="#e9af52"
                fill="none"
              />
            </svg>
          </>
        ) : (
          <p>{l(...ui55.graphics.uiSelectAPropertySetAValue)}</p>
        )}
      </div>
    </footer>
  )
}
