import { ui55 } from '../i18n/labels'
import { Presets } from './Bench'
import { LocalOptions } from './LocalOptions'
import { contract, priority } from '../../../shared/ai/tasks'
import { parts } from '../../../shared/ai/context'
import { same, asRef, choose } from '../../../shared/ai/models'
import { useLabel } from '../components/engine/state'
import { useAI, set, draft, prepare, saveRoute } from './state'
import { useWord, useError } from './labels'
import { Choices, Params } from './controls'
export function Inspector() {
  const { info, draft: d } = useAI(),
    l = useLabel(),
    w = useWord(),
    msg = useError()
  const r = prepare(d),
    all = info.providers.flatMap((p) => p.models)
  const models = all.filter((m) => m.capabilities.includes(contract(d.task).capability))
  const index = models.findIndex((x) => same(x, d.model))
  let reason = '',
    model
  try {
    const a = choose(r, info.settings, all, info.free)
    reason = a.model.name + ' · ' + w(a.reason)
    model = a.model
  } catch (e) {
    reason = msg((e as Error).message)
  }
  return (
    <>
      <h3>{l(...ui55.common.uiModel)}</h3>
      <select
        value={index}
        onChange={(e) =>
          draft({
            model: Number(e.target.value) < 0 ? undefined : asRef(models[Number(e.target.value)]),
            options: {
              ...d.options,
              stream:
                models[Number(e.target.value)]?.capabilities.includes('stream') === false
                  ? false
                  : d.options.stream
            }
          })
        }
      >
        <option value={-1}>{d.model && index < 0 ? d.model.model + ' · ' + w('offline') : w('auto')}</option>
        {models.map((m, i) => (
          <option disabled={!m.online} key={i} value={i}>
            {m.provider} · {m.name}
          </option>
        ))}
      </select>
      <p>{reason}</p>
      <button onClick={() => set({ tab: 'providers' })}>{w('providers')}</button>
      <button onClick={() => saveRoute(d.model)}>{l(...ui55.ai.uiSaveTaskDefaults)}</button>
      <h3>{l(...ui55.ai.uiGeneration)}</h3>
      <Presets />
      <Params
        o={d.options}
        change={(options) => draft({ options })}
        controls={(model ?? models[index])?.controls}
      />
      {model?.provider === 'ollama' && <LocalOptions />}
      <Choices
        name={l(...ui55.common.uiPriority)}
        items={priority.options}
        value={d.priority}
        change={(priority) => draft({ priority })}
      />
      <Choices
        name={w('cache')}
        items={['use', 'refresh', 'none', 'project', 'session'] as const}
        value={d.policy}
        change={(policy) => draft({ policy })}
      />
      <p>
        {l(...ui55.ai.uiInputEstimateBytesMargin)} · {parts(r).estimate}
      </p>
      <p>
        {l(...ui55.ai.uiApiFee)} · {model?.local ? l(...ui55.ai.uiLocalCompute) : '—'}
      </p>
    </>
  )
}
