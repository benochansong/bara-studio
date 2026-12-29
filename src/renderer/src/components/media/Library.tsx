import { ui55 } from '../../i18n/labels'
import { TitleLibrary } from '../../titles/Library'
import { useTitles, show as showTitles, close as closeTitles } from '../../titles/state'
import { TransitionLibrary } from '../../transitions/Library'
import { useFX, close as closeFX, show as showFX } from '../../transitions/state'
import { useLibrary } from '../../features/media'
import { useEffect, useState } from 'react'
import {
  FolderOpen,
  Film,
  Music2,
  Type,
  Blend,
  WandSparkles,
  LayoutTemplate,
  Sparkles,
  PanelLeftClose
} from 'lucide-react'
import { Browser } from './Browser'
import { useT } from '../../i18n'
import { commands, togglePanel } from '../../features/commands'
import { openAI, draft } from '../../ai/state'
import { useLabel } from '../engine/state'
import { useProjectStore, useSelectionStore } from '../../stores/editor'
import { Button, Empty } from '../common/UI'
import s from './Library.module.css'

const panels = {
  project: FolderOpen,
  media: Film,
  audio: Music2,
  titles: Type,
  transitions: Blend,
  effects: WandSparkles,
  templates: LayoutTemplate,
  aiTools: Sparkles
}
export function FolderArt() {
  return (
    <svg width="78" height="59" viewBox="0 0 78 59" aria-hidden>
      <path d="M9 43V13q0-4 4-4h16l7 6h24q4 0 4 4v24" stroke="#6c88b7" strokeWidth="1.4" fill="#273247" />
      <g transform="rotate(10 45 20)">
        <rect x="28" y="5" width="35" height="26" rx="4" fill="#284e88" stroke="#619dff" strokeWidth="1.4" />
        <path fill="#96bbff" d="M42 11l10 6-10 6z" />
      </g>
      <path
        d="M9 48 6 26q0-3 4-3h54q5 0 4 5l-4 21q-1 4-5 4H14q-4 0-5-5Z"
        stroke="#6c8abc"
        fill="#2b3b57"
        strokeWidth="1.5"
      />
      <path stroke="#779cd6" d="M30 36h13" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}
export function Library({ wide = false }: { wide?: boolean }) {
  const t = useT()
  const [tab, select] = useState<keyof typeof panels>('media')
  const openTitles = useTitles((s) => s.open)
  useEffect(() => {
    if (openTitles && !wide) select('titles')
  }, [openTitles, wide])
  const fxOpen = useFX((s) => s.open)
  useEffect(() => {
    if (fxOpen && !wide) select('transitions')
  }, [fxOpen, wide])
  const id = useLibrary((s) => s.revealId)
  useEffect(() => {
    if (id) select('media')
  }, [id])
  const l = useLabel(),
    selected = useSelectionStore((s) => s.mediaId)
  const Icon = panels[tab]
  const project = useProjectStore((s) => s.project)
  return (
    <section className={s.library}>
      {!wide && (
        <div className={s.rail}>
          {(Object.keys(panels) as (keyof typeof panels)[]).map((key) => {
            const Tool = panels[key]
            return (
              <Button
                key={key}
                label={key}
                active={tab === key}
                onClick={() => {
                  select(key)
                  if (key === 'titles') showTitles()
                  else closeTitles()
                  if (key === 'transitions') showFX()
                  else closeFX()
                }}
              >
                <Tool size={19} />
                {t(key)}
              </Button>
            )
          })}
        </div>
      )}
      <div className={s.body}>
        {tab === 'media' ? (
          <Browser wide={wide} art={<FolderArt />} />
        ) : (
          <>
            <div className="panelHeading">
              <h2>{t(tab)}</h2>
              <span className="spacer" />
              <Button label="collapse" onClick={() => togglePanel('left')}>
                <PanelLeftClose />
              </Button>
            </div>
            {tab === 'aiTools' ? (
              <Empty title="aiTools" icon={<Sparkles size={34} />}>
                <button onClick={() => openAI('stock')}>{l(...ui55.common.uiStockMedia)}</button>
                <button onClick={() => openAI('storyboard')}>{l(...ui55.common.uiStoryboard)}</button>
                <button onClick={() => openAI()}>{l(...ui55.common.uiAiWorkspace)}</button>
                <button
                  disabled={!selected}
                  onClick={() => {
                    const media = project.mediaAssets.find((m) => m.id === selected)
                    if (!media) return
                    draft({
                      task: 'KEYWORD_EXTRACTION',
                      format: 'text',
                      context: [],
                      prompt:
                        l(...ui55.media.uiSuggestTagsAndADescriptionFrom) +
                        '\n' +
                        media.name +
                        ' · ' +
                        media.type
                    })
                    openAI()
                  }}
                >
                  {l(...ui55.media.uiSuggestTagsForSelection)}
                </button>
              </Empty>
            ) : tab === 'titles' ? (
              <TitleLibrary />
            ) : tab === 'transitions' ? (
              <TransitionLibrary />
            ) : tab === 'project' ? (
              <Empty title="project" icon={<FolderOpen size={36} />}>
                <p>{project.name}</p>
                <Button label="projectSettings" className="secondary" onClick={commands.projectSettings} />
              </Empty>
            ) : (
              <Empty icon={<Icon size={34} />} title={tab}>
                <p>{t('future')}</p>
              </Empty>
            )}
          </>
        )}
      </div>
    </section>
  )
}
