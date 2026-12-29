import { BookOpen, ArchiveRestore, Import } from 'lucide-react'
import { samples } from '../../desktop/Samples'
import { format as format55 } from '../../i18n/runtime'
import { ui55 } from '../../i18n/labels'
import { launchThumbnail } from '../../thumbnail/session'
import { Image as Picture } from 'lucide-react'
import { launchShorts } from '../../shorts/Workspace'
import { launchCreator } from '../../oneclick/Workspace'
import { RankingLink } from '../../ranking/Workspace'
import { PlaySquare, ListVideo, Users } from 'lucide-react'
import { openAI } from '../../ai/state'
import { useLabel } from '../engine/state'
import { Clapperboard } from 'lucide-react'
import { useState, useEffect } from 'react'
import {
  LayoutGrid,
  List,
  Search,
  Pin,
  Ellipsis,
  Plus,
  FolderOpen,
  Home as HomeIcon,
  History,
  LayoutTemplate,
  Settings,
  ArrowLeft,
  FileVideo
} from 'lucide-react'
import { useWorkspaceStore } from '../../stores/editor'
import { useT, type Key } from '../../i18n'
import { Button, Logo, Empty } from '../common/UI'
import { commands } from '../../features/commands'
import { api, closeProject, openProject, useFiles, viewBackups } from '../../features/projects'
import { timecode } from '../../features/time'
import s from './Home.module.css'

export function Home() {
  const l = useLabel()
  const t = useT()
  const recent = useFiles((s) => s.recent)
  const [query, search] = useState(''),
    [grid, set] = useState(true),
    [sort, order] = useState('byDate')
  const [tab, select] = useState<Key>('home'),
    [menu, more] = useState('')
  const waiting = useFiles((s) => s.pending)
  useEffect(() => {
    void api({ op: 'recent' })
  }, [])
  const list = recent.filter(
    (r) => (tab !== 'pinned' || r.pinned) && r.name.toLowerCase().includes(query.toLowerCase())
  )
  if (sort === 'byName')
    list.sort(
      (a, b) =>
        Number(b.pinned) - Number(a.pinned) || a.name.localeCompare(b.name, undefined, { numeric: true })
    )
  return (
    <div
      className={s.home}
      onClick={() => more('')}
      onKeyDown={(e) => {
        if (e.key === 'Escape') more('')
      }}
    >
      <aside>
        <Logo />
        {(
          [
            ['home', HomeIcon],
            ['newProject', Plus],
            ['open', FolderOpen],
            ['recent', History],
            ['pinned', Pin],
            ['templates', LayoutTemplate],
            ['samples60', FileVideo],
            ['settings', Settings]
          ] as const
        ).map(([k, Icon]) => (
          <Button
            key={k}
            label={k}
            active={tab === k}

            onClick={() =>
              k === 'templates'
                ? launchCreator('Templates')
                : k === 'settings'
                  ? commands.preferences?.()
                  : k === 'newProject' || k === 'open'
                    ? commands[k]?.()
                    : select(k)
            }
          >
            <Icon />
            {t(k)}
          </Button>
        ))}
        <Button
          label="import"
          onClick={() => {
            useWorkspaceStore.setState({ space: 'edit' })
            commands.import?.()
          }}
        >
          <Import />
          {t('import')}
        </Button>
        <Button label="recovery54" onClick={commands.recovery54}>
          <ArchiveRestore />
          {t('recovery54')}
        </Button>
        <Button label="docs" onClick={commands.docs}>
          <BookOpen />
          {t('docs')}
        </Button>
        <button data-testid="home-creator" onClick={() => launchCreator('Create')}>
          <PlaySquare size={16} />
          {l(...ui55.common.uiAiVideoCreator)}
        </button>
        <button data-testid="home-shorts" onClick={launchShorts}>
          <PlaySquare size={16} />
          {l(...ui55.common.uiShortsStudio)}
        </button>
        <button data-testid="home-thumbnail" onClick={() => launchThumbnail()}>
          <Picture size={16} />
          {l(...ui55.common.uiThumbnailStudio)}
        </button>
        <RankingLink />
        <button onClick={() => launchCreator('Queue')}>
          <ListVideo size={16} />
          {l(...ui55.layout.uiProductionQueue)}
        </button>
        <button onClick={() => launchCreator('Profiles')}>
          <Users size={16} />
          {l(...ui55.layout.uiChannelProfiles)}
        </button>
        <button type="button" data-testid="home-production" onClick={() => openAI('production')}>
          <Clapperboard size={16} />
          {l(...ui55.layout.uiAiProduction)}
        </button>
        <span className="spacer" />
        <Button label="demo" extra={t('demoHint')} onClick={() => closeProject(true)}>
          <FileVideo />
          {t('demo')}
        </Button>
        <Button label="switchEdit" onClick={() => useWorkspaceStore.setState({ space: 'edit' })}>
          <ArrowLeft />
          {t('switchEdit')}
        </Button>
      </aside>
      <div className={s.projects}>
        <header className="inline">
          <h1>{t(tab === 'samples60' ? 'samples60' : tab === 'pinned' ? 'pinned' : 'recent')}</h1>
          <span className="spacer" />
          <Button label="open" className="secondary" onClick={commands.open}>
            <FolderOpen />
            {t('open')}
          </Button>
          <Button label="newProject" className="primary" onClick={commands.newProject}>
            <Plus />
            {t('newProject')}
          </Button>
        </header>
        {(tab === 'home' || tab === 'samples60') && (
          <section className={s.samples} aria-label={t('samples60')}>
            <div className="inline">
              <strong>{t('samples60')}</strong>
              <span>
                {l('Choose a folder for a new editable copy.', '편집할 사본을 저장할 폴더를 선택하세요.')}
              </span>
            </div>
            <div>
              {samples.map(([id, en, ko, duration], i) => (
                <button
                  data-testid={'example-' + id}
                  disabled={waiting}
                  key={id}
                  onClick={() => void openProject({ op: 'example', id })}
                >
                  <img alt="" src={new URL(`../../desktop/covers/${id}.jpg`, import.meta.url).href} />
                  <strong>{l(en, ko)}</strong>
                  <small>
                    00:{duration} · {i === 5 ? '9:16' : '16:9'}
                  </small>
                </button>
              ))}
            </div>
          </section>
        )}
        {tab !== 'samples60' && (
          <>
            <div className="inline">
              <label className={s.search}>
                <Search />
                <input
                  type="search"
                  aria-label={t('searchProjects')}
                  placeholder={t('searchProjects')}
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
              </label>
              <span className="spacer" />
              {!!recent.length && <Button label="clear" onClick={() => api({ op: 'clear' })} />}
              <select aria-label={t('sort')} value={sort} onChange={(e) => order(e.target.value)}>
                <option value="byDate">{t('byDate')}</option>
                <option value="byName">{t('byName')}</option>
              </select>
              <Button label="grid" active={grid} onClick={() => set(true)}>
                <LayoutGrid />
              </Button>
              <Button label="list" active={!grid} onClick={() => set(false)}>
                <List />
              </Button>
            </div>
            {list.length ? (
              <div className={grid ? s.grid : s.list}>
                {list.map((r) => {
                  const open = () => openProject({ op: r.missing ? 'locate' : 'openRecent', path: r.path })
                  return (
                    <article key={r.path}>
                      <button className={s.art} onClick={open} aria-label={t('open') + ' ' + r.name}>
                        {r.thumbnail?.startsWith('data:image/jpeg;base64,') ? (
                          <img src={r.thumbnail} alt="" />
                        ) : (
                          <Logo />
                        )}
                        <time>{timecode(r.duration, { num: r.fps, den: 1 })}</time>
                      </button>
                      <div className={s.info}>
                        <button onClick={open} data-tip={r.path}>
                          {r.name}
                        </button>
                        <small>
                          {r.resolution} · {+r.fps.toFixed(3)} {t('fps')}
                        </small>
                        <small>
                          {format55().dateTime(r.modified, 'date')} ·{' '}
                          <span className={r.missing ? 'warn' : ''}>
                            {t(r.missing ? 'missing' : 'available')}
                          </span>
                        </small>
                        <small title={r.path}>{r.path}</small>
                        {r.lastOffline !== undefined && (
                          <small className={r.lastOffline ? 'warn' : ''}>
                            {l('Offline at last check', '마지막 확인 시 오프라인')} · {r.lastOffline}
                          </small>
                        )}
                      </div>
                      <div className="inline">
                        <Button
                          label={r.pinned ? 'unpin' : 'pin'}
                          active={r.pinned}
                          onClick={() => api({ op: 'pin', path: r.path })}
                        >
                          <Pin />
                        </Button>
                        <Button
                          label="more"
                          onClick={(e) => {
                            e.stopPropagation()
                            more(menu === r.path ? '' : r.path)
                          }}
                        >
                          <Ellipsis />
                        </Button>
                      </div>
                      {menu === r.path && (
                        <div className={s.menu}>
                          <Button label={r.missing ? 'locate' : 'open'} onClick={open} />
                          <Button label="showFolder" onClick={() => api({ op: 'show', path: r.path })} />
                          <Button label="backups" onClick={() => viewBackups(r.path)} />
                          <Button label="remove" onClick={() => api({ op: 'remove', path: r.path })} />
                        </div>
                      )}
                    </article>
                  )
                })}
              </div>
            ) : (
              <Empty icon={<FolderOpen size={44} />} title={!recent.length ? 'emptyRecent' : 'emptySearch'} />
            )}
          </>
        )}
      </div>
    </div>
  )
}
