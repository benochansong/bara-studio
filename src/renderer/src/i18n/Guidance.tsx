import { useT } from './index'
import { reason, scrub } from '../../../shared/i18n/issues'
export function Guidance({
  code,
  detail,
  engine = false
}: {
  code: string
  detail?: string
  engine?: boolean
}) {
  const t = useT(),
    group = reason(code, engine ? 'Engine' : 'General')
  return (
    <details className="localeIssue">
      <summary>{t('details')}</summary>
      <div>
        <b>{t('locReason')}</b> · {t(`check${group}`)}
      </div>
      <div>
        <b>{t('locAction')}</b> · {t(`action${group}`)}
      </div>
      <div>
        {t('locCode')} · <code>{scrub(code)}</code>
      </div>
      {detail && <pre>{scrub(detail)}</pre>}
    </details>
  )
}
