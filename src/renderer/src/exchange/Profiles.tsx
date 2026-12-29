import { useMemo, useState } from 'react'
import { targets, bind } from '../../../shared/exchange/profiles'
import type { Link } from '../../../shared/exchange/model'
import { useProjectStore } from '../stores/editor'
import { useCanvasText } from './labels'
import { commit, run } from './controller'
export function Profiles({ link }: { link: Link }) {
  const p = useProjectStore((s) => s.project),
    x = useCanvasText()
  const rows = useMemo(() => targets(p, link), [p, link])
  const [id, select] = useState('')
  const selected = rows.find((v) => v.id === id)
  const logo = link.role === 'brand'
  if (!logo && link.role !== 'character') return null
  return (
    <div>
      <select
        data-testid="canvas-bind"
        aria-label={x(logo ? 'BrandKit' : 'Profile')}
        value={id}
        onChange={(e) => select(e.target.value)}
      >
        <option value="">{x(logo ? 'BrandKit' : 'Profile')}</option>
        {rows.map((v) => (
          <option value={v.id} key={v.id}>
            {v.name}
            {v.applied ? ' ✓' : ''}
          </option>
        ))}
      </select>
      <small>{x(logo ? 'LogoPolicy' : 'CharacterPolicy')}</small>
      {selected && (
        <>
          <small>
            {x('Usage')} · {selected.clips.join(', ') || '—'}
          </small>
          <button
            type="button"
            disabled={selected.locked || selected.applied}
            onClick={() => run(async () => commit(p, bind(p, link, selected.id)))}
          >
            {x(logo ? 'UseLogo' : 'UseCharacter')}
          </button>
        </>
      )}
    </div>
  )
}
