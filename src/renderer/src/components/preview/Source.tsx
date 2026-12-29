import { useEffect, useState } from 'react'
import { duration, type Cue } from '../../../../shared/media'
import type { MediaAsset } from '../../../../shared/project'
import { useT } from '../../i18n'
import { media } from '../../features/media'
import s from './Source.module.css'
export function Subtitles({ asset }: { asset: MediaAsset }) {
  const t = useT()
  const [query, search] = useState('')
  const [encoding, set] = useState('auto'),
    [cues, show] = useState<Cue[]>([])
  useEffect(() => {
    let active = true
    void media({ op: 'subtitle', id: asset.id, encoding }).then((r) => {
      if (active) show(r.cues ?? [])
    })
    return () => {
      active = false
    }
  }, [asset, encoding])
  return (
    <div className={s.cues}>
      <label className="field">
        {t('encoding')}
        <select value={encoding} onChange={(e) => set(e.target.value)}>
          <option value="auto">{t('auto')}</option>
          <option value="utf-8">UTF-8</option>
          <option value="euc-kr">CP949</option>
        </select>
      </label>
      {!cues.length && <p>{t('invalidMedia')}</p>}
      <input
        value={query}
        onChange={(e) => search(e.target.value)}
        placeholder={t('shortSearch')}
        aria-label={t('shortSearch')}
      />
      {cues
        .filter((c) => c.text.toLowerCase().includes(query.toLowerCase()))
        .map((cue, i) => (
          <div key={i}>
            <time>
              {duration(cue.start)} – {duration(cue.end)}
            </time>
            {cue.text}
          </div>
        ))}
    </div>
  )
}
