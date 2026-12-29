import { useEffect, useState } from 'react'
import { BookOpen, Copy, HardDrive, LifeBuoy } from 'lucide-react'
import type { ShellInfo } from '../../../shared/desktop'
import { usePreferencesStore } from '../stores/preferences'
import { useT } from '../i18n'
import { openDialog, showError, useWorkspaceStore } from '../stores/editor'
import { useNative, useLabel } from '../components/engine/state'
import { Logo } from '../components/common/UI'
import { Dashboard } from '../qa/Dashboard'
import './help.css'

const readers = {
  docs: [
    () => import('../../../../docs/BARA_STUDIO_User_Manual_EN.md?raw'),
    () => import('../../../../docs/BARA_STUDIO_User_Manual_KO.md?raw')
  ],
  quick60: [
    () => import('../../../../docs/QUICK_START_EN.md?raw'),
    () => import('../../../../docs/QUICK_START_KO.md?raw')
  ],
  licenses60: [
    () => import('../../../../THIRD_PARTY_NOTICES.md?raw'),
    () => import('../../../../THIRD_PARTY_NOTICES.md?raw')
  ]
}
type Kind = keyof typeof readers | 'trouble60'
export function Help({ kind }: { kind: Kind }) {
  const ko = usePreferencesStore((s) => s.lang === 'ko'),
    t = useT(),
    l = useLabel()
  const [body, set] = useState(''),
    [query, search] = useState('')
  const space = useWorkspaceStore((s) => s.space)
  const chapter = {
    home: 5,
    media: 6,
    edit: 7,
    motion: 9,
    script: 13,
    grading: 11,
    captions: 8,
    audio: 12,
    director: 16,
    export: 22
  }[space]
  const [page, select] = useState(kind === 'trouble60' ? 26 : kind === 'docs' ? chapter : 0)
  useEffect(() => {
    let current = true
    const read = readers[kind === 'trouble60' ? 'docs' : kind][ko ? 1 : 0]
    void read()
      .then((m) => {
        if (current) set(m.default)
      })
      .catch(() => {
        if (current) showError('missing')
      })
    return () => {
      current = false
    }
  }, [ko, kind])
  const parts = body.split(/^## /m)
  return (
    <div className="help60" data-testid="manual60">
      <nav>
        {(['docs', 'quick60', 'shortcuts', 'qaDashboard', 'recovery54', 'licenses60'] as const).map((k) => (
          <button key={k} aria-pressed={kind === k} onClick={() => openDialog(k)}>
            {t(k)}
          </button>
        ))}
      </nav>
      <div className="read60">
        <aside>
          <input
            type="search"
            aria-label={t('shortSearch')}
            placeholder={t('shortSearch')}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          {parts.map(
            (p, i) =>
              p.toLocaleLowerCase().includes(query.toLocaleLowerCase()) && (
                <button key={i} aria-pressed={page === i} onClick={() => select(i)}>
                  {i ? p.split('\n')[0] : t(kind === 'trouble60' ? 'docs' : kind)}
                </button>
              )
          )}
        </aside>
        <section key={page} tabIndex={0}>
          <Logo />
          {body
            ? (parts[page] ?? parts[0])
                .trim()
                .split(/\r?\n/)
                .map((line, i) =>
                  i === 0 ? (
                    <h2 key={i}>{line.replace(/^# /, '')}</h2>
                  ) : (
                    line.trim() && <p key={i}>{line.replace(/^### /, '').replace(/\*\*/g, '')}</p>
                  )
                )
            : l('Loading…', '불러오는 중…')}
        </section>
      </div>
    </div>
  )
}

export function Diagnostics() {
  const ko = usePreferencesStore((s) => s.lang === 'ko')
  const t = useT(),
    l = useLabel()
  return (
    <div className="diag60">
      <nav>
        <button onClick={() => openDialog('about')}>{t('about')}</button>
        <button onClick={() => openDialog('recovery54')}>{t('recovery54')}</button>
        <button onClick={() => openDialog('preferences')}>{t('preferences')}</button>
        <button onClick={() => void window.studio?.desktop('logs').catch(() => showError('missing'))}>
          {l('Open log folder', '로그 폴더 열기')}
        </button>
      </nav>
      <Dashboard ko={ko} />
    </div>
  )
}
export function About() {
  const [info, set] = useState<ShellInfo | null>(),
    [msg, notify] = useState('')
  const l = useLabel(),
    t = useT(),
    lang = usePreferencesStore((s) => s.lang),
    { caps } = useNative()
  useEffect(() => {
    void window.studio
      ?.desktop('info')
      .then(set)
      .catch(() => set(null))
  }, [])
  const build = __BUILT__
  const rows = [
    [t('version'), __VERSION__],
    [
      l('Build', '빌드'),
      build.replace(/\D/g, '').slice(0, 14) + ' · ' + new Date(build).toLocaleString(lang)
    ],
    [l('Operating system', '운영체제'), info && [info.os, info.arch].join(' ')],
    ['Electron', info?.electron],
    ['FFmpeg', caps.ffmpeg?.version ?? caps.status],
    ['FFprobe', caps.ffprobe?.version ?? caps.status],
    ['CPU', info?.cpu],
    ['RAM', info?.memory == null ? '' : info.memory + ' GiB'],
    [l('Available storage', '사용 가능 공간'), info?.disk == null ? '' : info.disk + ' GiB'],
    ['GPU', info?.gpu],
    [l('GPU compositing', 'GPU 합성'), info?.acceleration],
    [l('Language', '언어'), lang === 'ko' ? '한국어' : 'English']
  ]
  return (
    <section className="about60" data-testid="about60">
      <Logo />
      <p>{t('tagline')}</p>
      <dl>
        {rows.map(([key, value]) => (
          <div key={key}>
            <dt>{key}</dt>
            <dd>{value || '—'}</dd>
          </div>
        ))}
      </dl>
      <nav>
        <button
          onClick={() =>
            void navigator.clipboard
              .writeText('BARA STUDIO\n' + rows.map((r) => r.join(' · ')).join('\n'))
              .then(() => notify(l('System information copied.', '시스템 정보를 복사했습니다.')))
              .catch(() => notify(l('Clipboard unavailable.', '클립보드를 사용할 수 없습니다.')))
          }
        >
          <Copy size={14} />
          {l('Copy system information', '시스템 정보 복사')}
        </button>
        <button onClick={() => openDialog('docs')}>
          <BookOpen size={14} />
          {t('docs')}
        </button>
        <button onClick={() => openDialog('licenses60')}>{t('licenses60')}</button>
        <button onClick={() => openDialog('qaDashboard')}>
          <HardDrive size={14} />
          {t('qaDashboard')}
        </button>
        <button
          onClick={() =>
            void window.studio
              ?.qa({ op: 'save', ko: lang === 'ko' })
              .then((r) =>
                notify(r.saved ? l('Report saved.', '보고서를 저장했습니다.') : r.error ? t('error') : '')
              )
              .catch(() => notify(t('error')))
          }
        >
          {l('Export report', '진단 보고서 저장')}
        </button>
      </nav>
      <p>
        <LifeBuoy size={13} />{' '}
        {l(
          'Local build · Remote updates are disabled. No signed update service is configured.',
          '로컬 빌드 · 서명된 업데이트 서비스가 없어 원격 업데이트가 꺼져 있습니다.'
        )}
      </p>
      <output role="status">{msg}</output>
    </section>
  )
}
