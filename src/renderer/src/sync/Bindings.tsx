import { ui55 } from '../i18n/labels'
import { useLabel } from '../components/engine/state'
import { choices, rebind, useBinds, type Bind } from './state'
export function Bindings() {
  const l = useLabel(),
    bindings = useBinds()
  return (
    <>
      <h3>{l(...ui55.common.uiAutoSync)}</h3>
      {(Object.keys(bindings) as Bind[]).map((k, i) => (
        <label className="shortcut" key={k}>
          {
            l(
              'Open|Selected scenes|Preview|Previous scene|Next scene|Apply|Cancel',
              '패널 열기|선택 장면|미리보기|이전 장면|다음 장면|적용|취소'
            ).split('|')[i]
          }
          <select value={bindings[k]} onChange={(e) => rebind(k, e.target.value)}>
            {choices(k).map((x) => (
              <option key={x} disabled={bindings[k] !== x && Object.values(bindings).includes(x)}>
                {x}
              </option>
            ))}
          </select>
        </label>
      ))}
    </>
  )
}
