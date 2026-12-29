import { ui55 } from '../i18n/labels'
import { matches } from '../i18n/search'
import { useEffect, useState } from 'react'
import { useLabel } from '../components/engine/state'
import { WorkList } from '../audio/WorkList'
import { openSpeech } from '../speech/jobs'
import { useProjectStore, useWorkspaceStore } from '../stores/editor'
import { useAI, set, refresh, call } from './state'
import { useWord, useError } from './labels'
import { Models, mb } from './Models'
import { Inspector } from './Inspector'
import { SettingsPanel } from './Settings'
import { Library } from './Library'
import { History } from './History'
import { CloudPanel } from './Cloud'
import { Budget } from './Budget'
import { Compare } from './Compare'
import { Bench } from './Bench'
import { Local } from './Local'
import { Chat } from './Chat'
import { Assistant } from './Assistant'
import { Director } from '../director/Workspace'
import { Production } from '../production/Workspace'
import { Stock } from '../stock/Workspace'
import { ImageStudio } from '../imageGen/Workspace'
import { VisualPrompts } from '../visualPrompt/Workspace'
import { Storyboard } from '../storyboard/Workspace'
import { ResearchDesk } from '../research/Desk'
import { Writer } from '../script/Writer'
import { Play } from './Play'
import './ai.css'
const tabs = {
  production: Production,
  director: Director,
  play: Play,
  writer: Writer,
  research: ResearchDesk,
  storyboard: Storyboard,
  visualPrompts: VisualPrompts,
  imageGen: ImageStudio,
  stock: Stock,
  bench: Bench,
  local: Local,
  cloud: CloudPanel,
  compare: Compare,
  budget: Budget,
  chat: Chat,
  assistant: Assistant,
  models: Models,
  providers: Models,
  library: Library,
  history: History,
  usage: History,
  settings: SettingsPanel
}
const sections = [
  { en: 'Create', ko: '제작', keys: ['production', 'director', 'research', 'writer', 'storyboard'] },
  { en: 'Assets', ko: '자료', keys: ['visualPrompts', 'imageGen', 'stock'] },
  {
    en: 'AI',
    ko: 'AI',
    keys: [
      'play',
      'chat',
      'assistant',
      'library',
      'models',
      'providers',
      'local',
      'cloud',
      'compare',
      'bench'
    ]
  },
  { en: 'Manage', ko: '관리', keys: ['history', 'usage', 'budget', 'settings'] }
] as const satisfies readonly { en: string; ko: string; keys: readonly (keyof typeof tabs)[] }[]
export function AIWorkspace() {
  const l = useLabel(),
    w = useWord(),
    msg = useError(),
    { info, tab, entries, error, checking, current, ready } = useAI()
  useEffect(() => {
    if (!ready) void refresh()
  }, [])
  const session = useProjectStore((s) => s.history.sessionId)
  const Body = tabs[tab]
  const [query, filter] = useState('')
  const sectionKeys = (group: (typeof sections)[number]) =>
    group.keys.filter((k) => matches(query, k, w(k), group.en, group.ko))
  return (
    <div
      className="ai-space"
      data-testid="ai-space"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && current) void call({ op: 'cancel', id: current })
        if (e.ctrlKey && e.key === 'Enter' && tab === 'play') {
          e.preventDefault()
          e.currentTarget.querySelector<HTMLButtonElement>('[data-testid="ai-run"]')?.click()
        }
      }}
    >
      <header className="ai-row">
        <input
          type="search"
          className="aiLookup"
          aria-label={l('Find AI tools', 'AI 기능 검색')}
          placeholder={l('Find AI tools', 'AI 기능 검색')}
          value={query}
          onChange={(e) => filter(e.target.value)}
        />
        {sections
          .filter((group) => sectionKeys(group).length > 0)
          .map((group) => (
            <div className="ai-nav-group" role="group" aria-label={l(group.en, group.ko)} key={group.en}>
              <b>{l(group.en, group.ko)}</b>
              {sectionKeys(group).map((k) => (
                <button
                  data-testid={'ai-' + k}
                  aria-pressed={tab === k}
                  key={k}
                  onClick={() => set({ tab: k, error: '' })}
                >
                  {k === 'director'
                    ? l(...ui55.ai.uiAiDirector)
                    : k === 'production'
                      ? l(...ui55.ai.uiProduction)
                      : k === 'play'
                        ? l(...ui55.ai.uiPlayground)
                        : k === 'library'
                          ? l(...ui55.ai.uiPromptLibrary)
                          : k === 'stock'
                            ? l(...ui55.common.uiStockMedia)
                            : k === 'imageGen'
                              ? l(...ui55.ai.uiImageGeneration)
                              : k === 'visualPrompts'
                                ? l(...ui55.common.uiVisualPrompts)
                                : k === 'storyboard'
                                  ? l(...ui55.common.uiStoryboard)
                                  : k === 'research'
                                    ? l(...ui55.common.uiResearch)
                                    : k === 'writer'
                                      ? l(...ui55.common.uiYoutubeScript)
                                      : w(k)}
                </button>
              ))}
            </div>
          ))}
        <button disabled={checking} onClick={refresh}>
          {checking ? l(...ui55.ai.uiChecking) : l(...ui55.common.uiRefresh)}
        </button>
      </header>
      {tab === 'director' ? (
        ready && <Director key={session} />
      ) : tab === 'production' ? (
        ready && <Production key={session} />
      ) : tab === 'stock' ? (
        ready && <Stock key={session} />
      ) : tab === 'imageGen' ? (
        ready && <ImageStudio key={session} />
      ) : tab === 'visualPrompts' ? (
        ready && <VisualPrompts key={session} />
      ) : tab === 'storyboard' ? (
        ready && <Storyboard key={session} />
      ) : tab === 'research' ? (
        ready && <ResearchDesk key={session} />
      ) : tab === 'writer' ? (
        ready && <Writer key={session} />
      ) : (
        <>
          <aside>
            <h3>{l(...ui55.ai.uiLocalAI)}</h3>
            <button className="ai-link" onClick={() => openSpeech()}>
              Whisper
            </button>
            <button className="ai-link" onClick={() => useWorkspaceStore.setState({ space: 'script' })}>
              {l(...ui55.ai.uiNarration)}
            </button>
            <button className="ai-link" onClick={() => openSpeech('sync')}>
              {l(...ui55.common.uiAutoSync)}
            </button>
            <h3>{l(...ui55.ai.uiRecentJobs)}</h3>
            {entries.map((e) => (
              <div key={e.r.id}>
                <button
                  className="ai-link"
                  aria-pressed={current === e.r.id}
                  onClick={() => set({ current: e.r.id, tab: 'play' })}
                >
                  {w(e.r.task)} · {w(e.stage)}
                </button>
                {e.stage === 'queued' && (
                  <button onClick={() => call({ op: 'priority', id: e.r.id, priority: 'interactive' })}>
                    {l(...ui55.ai.uiPrioritize)}
                  </button>
                )}
              </div>
            ))}
          </aside>
          <div className="ai-body">{ready && <Body key={session} />}</div>
          <aside>
            <Inspector />
          </aside>
        </>
      )}
      <footer>
        {error && (
          <strong role="alert" onClick={() => set({ error: '' })}>
            {msg(error)} ×
          </strong>
        )}
        <span>
          {l(...ui55.common.uiFreeRAM)} {mb(info.free)} · CPU {info.cpu} · {w(info.settings.privacy)}
        </span>
        <WorkList />
      </footer>
    </div>
  )
}
