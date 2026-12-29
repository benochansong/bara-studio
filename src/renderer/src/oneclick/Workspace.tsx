import { ui55 } from '../i18n/labels'
import { createPortal } from 'react-dom'
import { useEffect, useRef, useState } from 'react'
import { Clapperboard, X, Play, BookOpen, Layers, Users, ListVideo } from 'lucide-react'
import { type Tab, useCreator } from './session'
import { Wizard } from './Wizard'
import { Queue, Library, Summary } from './Center'
import { Review } from './Review'
import { label } from './labels'
import { program } from '../preview/transport'
import './creator.css'
export function launchCreator(tab: Tab) {
  window.dispatchEvent(new CustomEvent('bara-creator', { detail: tab }))
}
export function CreatorWorkspace() {
  const [tab, set] = useState<Tab>()
  useEffect(() => {
    function open(evt: Event) {
      program.pause()
      set((evt as CustomEvent<Tab>).detail)
    }
    function key(e: KeyboardEvent) {
      if (
        e.code === 'KeyV' &&
        e.ctrlKey &&
        e.altKey &&
        e.shiftKey &&
        !e.repeat &&
        !document.querySelector('dialog[open]')
      ) {
        e.preventDefault()
        e.stopPropagation()
        launchCreator('Create')
      }
    }
    window.addEventListener('bara-creator', open)
    window.addEventListener('keydown', key, true)
    return () => {
      window.removeEventListener('bara-creator', open)
      window.removeEventListener('keydown', key, true)
    }
  }, [])
  return tab ? createPortal(<Editor initial={tab} close={() => set(undefined)} />, document.body) : null
}
function Editor({ initial, close }: { initial: Tab; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null),
    s = useCreator(initial, close),
    { l, tab, go, busy, current, execute } = s
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  const tabs = [
    ['Create', 'Create', '만들기', Clapperboard],
    ['Review', 'Review', '검토', BookOpen],
    ['Queue', 'Queue', '대기열', ListVideo],
    ['Templates', 'Templates', '템플릿', Layers],
    ['Profiles', 'Profiles', '채널', Users]
  ] as const
  return (
    <dialog
      ref={ref}
      data-testid="oc"
      className="oc"
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <header>
        <Clapperboard />
        <strong>{l(...ui55.common.uiAiVideoCreator)}</strong>
        {tabs.map(([key, en, kr, Icon]) => (
          <button
            key={key}
            disabled={busy && !['Queue', 'Review'].includes(key)}
            data-testid={'oc-' + key}
            className={tab === key ? 'on' : ''}
            onClick={() => go(key)}
          >
            <Icon />
            {l(en, kr)}
          </button>
        ))}
        <span className="oc-grow" />
        <button data-testid="oc-close" aria-label={l(...ui55.common.uiClose)} disabled={busy} onClick={close}>
          <X />
        </button>
      </header>
      <section>
        <div className="oc-content" key={tab}>
          {tab === 'Create' ? (
            <Wizard s={s} />
          ) : tab === 'Review' ? (
            <Review s={s} />
          ) : tab === 'Queue' ? (
            <Queue s={s} />
          ) : (
            <Library s={s} />
          )}
        </div>
        <Summary s={s} />
      </section>
      {s.err && (
        <div data-testid="oc-error" role="alert">
          {label(l, s.err.length < 100 ? s.err : 'invalid')}
        </div>
      )}
      <footer>
        {busy ? (
          <>
            <button data-testid="oc-pause" onClick={() => s.pause()}>
              {s.paused ? l(...ui55.common.uiResume) : l(...ui55.common.uiPause2)}
            </button>
            <button data-testid="oc-cancel" onClick={s.cancel}>
              {l(...ui55.common.uiCancel)}
            </button>
          </>
        ) : (
          <>
            <button onClick={() => go('Templates')}>{l(...ui55.oneclick.uiSaveAsTemplate)}</button>
            {s.draft && current && s.r.inputType !== 'Existing' && (
              <button data-testid="oc-editor" onClick={s.editor}>
                {l(...ui55.oneclick.uiOpenInEditor)}
              </button>
            )}
            <span className="oc-grow" />
            {tab === 'Create' && (
              <button data-testid="oc-plan" onClick={() => execute('plan')}>
                {l(...ui55.oneclick.uiGeneratePlan)}
              </button>
            )}
            {tab !== 'Queue' && (
              <button data-testid="oc-add" onClick={() => execute('queue')}>
                {l(...ui55.oneclick.uiAddJob)}
              </button>
            )}
            {tab !== 'Queue' && !current && (
              <button data-testid="oc-preview" onClick={() => execute('preview')}>
                {l(...ui55.oneclick.uiGeneratePreview)}
              </button>
            )}
            {current?.state === 'Review' && s.draft ? (
              <button className="primary" data-testid="oc-export" onClick={() => execute('approve', current)}>
                {l(...ui55.oneclick.uiApproveExport)}
              </button>
            ) : (
              tab !== 'Queue' && (
                <button data-testid="oc-generate" className="primary" onClick={() => execute('start')}>
                  <Play />
                  {l(...ui55.oneclick.uiGenerateVideo)}
                </button>
              )
            )}
          </>
        )}
      </footer>
    </dialog>
  )
}
