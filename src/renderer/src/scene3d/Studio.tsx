import { useState, useEffect, useRef, useCallback } from 'react'
import { Box, Clapperboard, Image, Film, ArrowLeft, Undo2, Redo2 } from 'lucide-react'
import { useT, type Key, translations } from '../i18n'
import { usePreferencesStore } from '../stores/preferences'
import { useProjectStore, publish } from '../stores/editor'
import { step } from '../history/actions'
import { sequenceSettings } from '../../../shared/project'
import { program } from '../preview/transport'
import type { Link, Load, Edit } from '../../../shared/scene3d/model'
import { place } from '../../../shared/scene3d/timeline'
import { world, dispose } from './world'
import { Stage, initial } from './stage'
import { makeLink, send, saveLink, useStudio, project } from './controller'
import { texture } from './textures'
import { compatible, mergeRevision } from '../../../shared/scene3d/revision'
import { Desk } from './Desk'
import './studio.css'
export default function Studio() {
  const { pick, changes } = useStudio()
  const t = useT(),
    ko = usePreferencesStore((s) => s.lang) === 'ko'
  const tr = (en: string, k: string) => (ko ? k : en)
  const { project: p, path } = useProjectStore()
  const links = p.sceneLibrary ?? []
  const [active, set] = useState(''),
    [loading, wait] = useState(false),
    [busy, lock] = useState(false),
    [error, err] = useState(''),
    [message, info] = useState(''),
    [preview, show] = useState<{ load: Load; edit: Edit; old?: Link }>(),
    [embed, copy] = useState(false)
  const [view, display] = useState<{ load: Load; stage: Stage }>()
  const canvas = useRef<HTMLCanvasElement>(null),
    redraw = useRef(() => {}),
    live = useRef(true)
  const link = links.find((v) => v.id === active)
  const selected = preview?.edit ?? link?.current.edit
  const run = useCallback(async (task: () => Promise<void>) => {
    wait(true)
    err('')
    info('')
    try {
      await task()
    } catch (e) {
      const code = e instanceof Error ? e.message : ''
      if (code !== 'cancelled') err(code || 'badSource')
    } finally {
      wait(false)
    }
  }, [])
  const load = async (data: Load, item?: Link, inspect = false, automatic = false) => {
    const session = project().history.sessionId
    const w = await world(data.bundle)
    if (item)
      for (const id of new Set(
        Object.values(item.current.edit.overrides)
          .map((o) => o.texture)
          .filter(Boolean)
      )) {
        try {
          await texture(w, id!)
        } catch {
          err('missing')
        }
      }
    if (!live.current || !canvas.current || project().history.sessionId !== session) {
      dispose(w.root)
      w.maps.forEach((t) => t.dispose())
      return
    }
    const stage = new Stage(data.bundle, w, canvas.current, () => redraw.current())
    if (inspect) {
      const e = initial(w, data.bundle)
      const a = view?.load.bundle.scene
      const edit = item && a ? mergeRevision(a, data.bundle.scene, item.current.edit, e) : e
      if (
        automatic &&
        item &&
        a &&
        compatible(a, data.bundle.scene) &&
        project().project.sceneLibrary?.find((v) => v.id === item.id) === item
      ) {
        try {
          saveLink(makeLink(data, edit, false, item))
        } catch (ex) {
          stage.close()
          throw ex
        }
        show(undefined)
      } else {
        copy(item ? !item.current.handle : false)
        show({ load: data, edit, old: item })
      }
    } else show(undefined)
    set(item?.id ?? '')
    display({ load: data, stage })
  }
  const open = (v?: Link) =>
    run(async () => {
      const r = v ? await send({ op: 'open', digest: v.current.digest }) : await send({ op: 'pick' })
      await load(r.load!, v, !v)
    })
  useEffect(() => () => view?.stage.close(), [view])
  useEffect(() => {
    live.current = true
    if (pick && path) void open()
    else if (links[0]) void open(links[0])
    return () => {
      live.current = false
    }
  }, [])
  useEffect(() => {
    if (!preview && !busy && !loading && link && view?.load.digest !== link.current.digest) void open(link)
  }, [link?.current.digest, preview])
  const refresh = (v: Link, relink = false, automatic = false) =>
    run(async () => {
      const data = (await send(relink ? { op: 'pick' } : { op: 'refresh', handle: v.current.handle! })).load!
      const clear = () =>
        useStudio.setState((state) => {
          const changes = { ...state.changes }
          delete changes[v.current.handle!]
          return { changes }
        })
      if (data.digest === v.current.digest && !relink) {
        info(t('scReady'))
        clear()
        return
      }
      if (v.mode === 'locked') throw Error('conflict')
      const a = view?.load.bundle.scene,
        b = data.bundle.scene
      const diff = (old: { id: string }[], next: { id: string }[]) => {
        const prev = new Map(old.map((o) => [o.id, JSON.stringify(o)])),
          ids = new Set(next.map((o) => o.id))
        return [
          ...next
            .filter((o) => prev.get(o.id) !== JSON.stringify(o))
            .map((o) => (prev.has(o.id) ? 'Δ ' : '+ ') + o.id),
          ...old.filter((o) => !ids.has(o.id)).map((o) => '− ' + o.id)
        ]
      }
      const affected = new Set(v.takes.filter((t) => t.digest === v.current.digest).map((t) => t.assetId))
      const clips = p.sequences.flatMap((seq) =>
        seq.tracks.flatMap((t) => t.clips.filter((c) => affected.has(c.assetId ?? '')))
      )
      if (a)
        info(
          [
            tr('Clips to render', '재출력 대상') +
              ' ' +
              clips.length +
              ' ' +
              clips
                .slice(0, 4)
                .map((c) => c.startFrame + '–' + (c.startFrame + c.durationFrames))
                .join(', '),
            a.sourceRevision + ' → ' + b.sourceRevision,
            ...diff(a.entities, b.entities),
            ...diff(a.cameras, b.cameras),
            ...(
              ['animations', 'simulationCaches', 'lights', 'environment', 'textures', 'models'] as const
            ).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]))
          ]
            .slice(0, 14)
            .join(' · ')
        )
      await load(data, v, true, automatic)
      clear()
    })
  useEffect(() => {
    const h = link?.current.handle
    if (
      !h ||
      !link ||
      link.mode !== 'auto' ||
      !changes[h] ||
      busy ||
      loading ||
      preview ||
      view?.load.digest !== link.current.digest
    )
      return
    useStudio.setState((state) => {
      const changes = { ...state.changes }
      delete changes[h]
      return { changes }
    })
    void refresh(link, false, true)
  }, [changes, link, busy, loading, preview, view])
  const update = (edit: Edit, key?: string) => {
    if (preview) show({ ...preview, edit })
    else if (link) saveLink({ ...link, current: { ...link.current, edit } }, key)
  }
  const add = () => {
    if (!preview) return
    const { load, edit, old } = preview
    const l = makeLink(load, edit, embed, old)
    saveLink(l)
    set(l.id)
    show(undefined)
    info('')
  }
  const media = (movie: boolean) =>
    run(async () => {
      const rate = sequenceSettings(p).frameRate
      const { assets, frames } = await send(movie ? { op: 'movie', rate } : { op: 'sequence', rate })
      if (project().project !== p || !assets) throw Error('stale')
      if (
        !publish(
          {
            ...place(p, assets, program.get().frame, frames ?? assets.length, rate),
            updatedAt: new Date().toISOString()
          },
          { type: 'batch', label: 'scStudio' }
        )
      )
        throw Error('conflict')
      info(assets[0].name + ' · ' + assets.length)
    })
  const close = () => {
    if (!busy && !loading) useStudio.setState({ visible: false, pick: false })
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        e.isComposing ||
        e.keyCode === 229 ||
        (e.target instanceof Element && e.target.closest('input,select,textarea,[contenteditable=true]'))
      )
        return
      if (e.key === 'Escape') close()
      if (!busy && !loading && e.ctrlKey) {
        if (e.code === 'KeyZ' || e.code === 'KeyY') {
          e.preventDefault()
          step(e.code === 'KeyY' || e.shiftKey ? 1 : -1)
        }
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const issue = (code: string) =>
    t(Object.hasOwn(translations.en, 'sc' + code) ? (('sc' + code) as Key) : 'scbadSource')
  const disabled = busy || loading
  const s = view?.load.bundle.scene
  return (
    <div className="scStudio" role="dialog" aria-label={t('scStudio')} data-testid="scene-studio">
      <header>
        <strong>
          <Box size={19} /> {t('scStudio')}
        </strong>
        <button disabled={disabled || !path} data-testid="scene-pick" onClick={() => open()}>
          <Clapperboard size={15} />
          {t('scImport')}
        </button>
        <button data-testid="scene-movie" disabled={disabled || !path} onClick={() => media(true)}>
          <Film size={15} />
          {t('scMovie')}
        </button>
        <button data-testid="scene-sequence" disabled={disabled || !path} onClick={() => media(false)}>
          <Image size={15} />
          {t('scSequence')}
        </button>
        <span style={{ flex: 1 }} />
        <button title={tr('Undo', '실행 취소')} disabled={disabled || !!preview} onClick={() => step(-1)}>
          <Undo2 size={14} />
        </button>
        <button title={tr('Redo', '다시 실행')} disabled={disabled || !!preview} onClick={() => step(1)}>
          <Redo2 size={14} />
        </button>
        <button data-testid="scene-close" disabled={disabled} onClick={close}>
          <ArrowLeft size={14} />
          {t('scClose')}
        </button>
      </header>
      <div className="scRibbon">
        <label>
          {t('scLibrary')}{' '}
          <select
            disabled={disabled}
            data-testid="scene-library"
            value={active}
            onChange={(e) => open(links.find((l) => l.id === e.target.value))}
          >
            <option value="" disabled>
              —
            </option>
            {links.map((v) => (
              <option key={v.id} value={v.id}>
                {v.current.name} · {v.current.revision}
              </option>
            ))}
          </select>
        </label>
        {preview ? (
          <>
            <label>
              <input type="checkbox" checked={!embed} onChange={() => copy(!embed)} />
              {t('scSource')}
            </label>
            <button className="scPrimary" disabled={disabled} onClick={add} data-testid="scene-add">
              {t(preview.old ? 'scApply' : 'scAdd')}
            </button>
            {preview.old && (
              <button disabled={disabled} onClick={() => open(preview.old)}>
                {t('scCancel')}
              </button>
            )}
          </>
        ) : (
          link && (
            <>
              <select
                data-testid="scene-mode"
                value={link.mode}
                disabled={disabled}
                onChange={(e) => saveLink({ ...link, mode: e.target.value as Link['mode'] })}
              >
                {['ask', 'manual', 'locked', 'auto'].map((k) => (
                  <option value={k} key={k}>
                    {t(('bx' + k) as Key)}
                  </option>
                ))}
              </select>
              {link.current.handle && (
                <button disabled={disabled} onClick={() => refresh(link)}>
                  {changes[link.current.handle] ? t('scUpdate') : t('scCompare')}
                </button>
              )}
              <button disabled={disabled || link.mode === 'locked'} onClick={() => refresh(link, true)}>
                {t('bxLocate')}
              </button>
              {!!link.versions.length && (
                <select
                  value=""
                  disabled={disabled || link.mode === 'locked'}
                  onChange={(e) => {
                    const i = Number(e.target.value),
                      v = link.versions[i]
                    saveLink({
                      ...link,
                      mode: 'manual',
                      current: v,
                      versions: [...link.versions.filter((o) => o !== v), link.current]
                    })
                  }}
                >
                  <option value="" disabled>
                    {t('bxRestore')}
                  </option>
                  {link.versions.map((v, i) => (
                    <option key={i} value={i}>
                      {v.revision}
                    </option>
                  ))}
                </select>
              )}
            </>
          )
        )}
        {selected &&
          s &&
          Object.keys(selected.overrides).some((id) => !s.entities.some((o) => o.id === id)) && (
            <small>
              {tr('Missing objects', '누락된 오브젝트')} ·{' '}
              {Object.keys(selected.overrides)
                .filter((id) => !s.entities.some((o) => o.id === id))
                .slice(0, 5)
                .join(', ')}
            </small>
          )}
        {s && (
          <small>
            {s.sourceApplication} · {s.sceneName} · {s.frameRateNumerator}/{s.frameRateDenominator} fps
          </small>
        )}
      </div>
      {(!path || loading || error || message) && (
        <div className="scMessage" role="status">
          {!path ? t('scSave') : loading ? t('bxWait') : error ? issue(error) : message}
        </div>
      )}
      <main>
        <canvas
          ref={canvas}
          className="scCanvas"
          hidden={!view || !selected}
          data-testid="scene-canvas"
          tabIndex={0}
        />
        {view && s && selected ? (
          <Desk
            key={view.load.digest}
            stage={view.stage}
            edit={selected}
            link={preview ? undefined : link}
            canvas={canvas}
            redraw={redraw}
            update={update}
            tr={tr}
            busy={busy}
            lock={lock}
            info={info}
            err={err}
            disabled={disabled}
          />
        ) : (
          <div className="scEmpty">
            <Box size={54} />
            <h2>{t('scEmpty')}</h2>
            <p>{t('scImportHint')}</p>
            <small>{t('scSupport')}</small>
          </div>
        )}
      </main>
      <footer>{view?.load.bundle.warnings.map(issue).join(' · ') || t('scSupport')}</footer>
    </div>
  )
}
