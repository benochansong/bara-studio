import { TitlePanel } from '../../titles/Panel'
import { useTitles } from '../../titles/state'
import { TransitionPanel } from '../../transitions/Panel'
import { useFX, show as showFX, close as closeFX } from '../../transitions/state'
import { CameraPanel } from '../../camera/Panel'
import { useCamera, setCamera, clear } from '../../camera/state'
import { useWorkspaceStore } from '../../stores/editor'
import { Camera as CameraIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import {
  PanelRightClose,
  SlidersHorizontal,
  Video,
  AudioLines,
  Type,
  Blend,
  ChevronRight,
  MousePointer2,
  Link2,
  Diamond
} from 'lucide-react'
import { active, initialTransform, type Transform } from '../../../../shared/project'
import { run } from '../../timeline/actions'
import { TransformInspector } from '../../transform/Inspector'
import { ClipInfo } from './ClipInfo'
import { useProjectStore, useSelectionStore } from '../../stores/editor'
import { togglePanel } from '../../features/commands'
import { useT, type Key } from '../../i18n'
import { Button, Empty, Numeric, Range } from '../common/UI'
import s from './Inspector.module.css'
const tabs = { video: Video, audio: AudioLines, text: Type, effects: Blend }
function Group({ name, children }: { name: Key; children: ReactNode }) {
  const t = useT()
  return (
    <details open={name === 'transform'}>
      <summary>
        <ChevronRight size={14} />
        {t(name)}
      </summary>
      {children}
    </details>
  )
}
export function Inspector() {
  const t = useT()
  const rejected = useProjectStore((s) => active(s.project).rejectedTransitions?.length)
  const titleOpen = useTitles((s) => s.open)
  const fx = useFX((s) => s.open)
  const workspace = useWorkspaceStore((s) => s.space),
    editing = useCamera((s) => s.editing)
  const [tab, setTab] = useState<keyof typeof tabs>('video')
  const tracks = useProjectStore((s) => active(s.project).tracks)
  const selected = useSelectionStore((s) => s.clipId)
  const track = tracks.find((tr) => tr.clips.some((c) => c.id === selected))
  const clip = track?.clips.find((c) => c.id === selected)
  const v = clip?.transform ?? initialTransform
  const set = (value: Partial<Transform>) => {
    if (clip && !track?.locked) run({ type: 'transform', id: clip.id, values: value })
  }
  const number = (
    key: Exclude<keyof Transform, 'linked' | 'blend' | 'animate'>,
    label: Key = key as Key,
    percent = false
  ) => (
    <Numeric
      label={label}
      value={v[key]}
      min={percent ? 0 : undefined}
      max={percent ? 100 : undefined}
      reset={initialTransform[key]}
      onChange={(val) =>
        set(
          v.linked && (key === 'scaleX' || key === 'scaleY') ? { scaleX: val, scaleY: val } : { [key]: val }
        )
      }
    />
  )
  const opacity = (
    <>
      {number('opacity', 'opacity', true)}
      <Range label="opacity" min={0} max={100} value={v.opacity} onChange={(opacity) => set({ opacity })} />
    </>
  )
  return (
    <section className={s.inspector}>
      <div className="panelHeading">
        <SlidersHorizontal />
        <h2>{t('right')}</h2>
        <span className="spacer" />
        <Button
          label="cameraMotion"
          active={editing || workspace === 'motion'}
          onClick={() => {
            if (fx) {
              closeFX()
              setCamera({ editing: true })
              return
            }
            clear()
            if (workspace === 'motion') useWorkspaceStore.setState({ space: 'edit' })
            else setCamera({ editing: !editing })
          }}
        >
          <CameraIcon size={16} />
        </Button>
        <Button label="collapse" onClick={() => togglePanel('right')}>
          <PanelRightClose />
        </Button>
      </div>
      {!fx && !!rejected && (
        <button
          role="alert"
          onClick={() => showFX()}
          style={{ color: '#F5A623', whiteSpace: 'normal', padding: 8 }}
        >
          {t('transitionInvalid')} · {rejected}
        </button>
      )}
      {fx ? (
        <TransitionPanel />
      ) : titleOpen && !editing && workspace === 'edit' ? (
        <TitlePanel />
      ) : editing || workspace === 'motion' ? (
        <CameraPanel />
      ) : (
        <>
          <div className={s.tabs}>
            {(Object.keys(tabs) as (keyof typeof tabs)[]).map((k) => {
              const Icon = tabs[k]
              return (
                <Button key={k} label={k} active={tab === k} onClick={() => setTab(k)}>
                  <Icon size={15} />
                  {t(k)}
                </Button>
              )
            })}
          </div>
          {!clip ? (
            <Empty
              icon={
                <div className={s.pointer}>
                  <MousePointer2 size={26} />
                </div>
              }
              title={tab === 'video' ? 'noVisual' : 'noClip'}
            >
              <p>{t('clipHint')}</p>
            </Empty>
          ) : (
            <div className={s.properties}>
              {tab === 'video' && clip.type !== 'text' && <TransformInspector />}
              <ClipInfo clip={clip} />
              {(tab !== 'video' || clip.type === 'text') && (
                <fieldset style={{ border: 0, padding: 0, minWidth: 0 }} disabled={track?.locked}>
                  <h3>
                    {clip.name} {track?.locked && t('locked')}
                  </h3>
                  {tab === 'video' ? (
                    <>
                      <Group name="transform">
                        {number('x')}
                        {number('y')}
                        {number('scaleX')}
                        {number('scaleY')}
                        <Button label="linked" active={v.linked} onClick={() => set({ linked: !v.linked })}>
                          <Link2 />
                          {t('linked')}
                        </Button>
                        {number('rotation')}
                        {number('anchorX')}
                        {number('anchorY')}
                        {opacity}
                      </Group>
                      <Group name="crop">
                        {number('left', 'cropLeft', true)}
                        {number('right', 'cropRight', true)}
                        {number('top', 'top', true)}
                        {number('bottom', 'bottom', true)}
                      </Group>
                      <Group name="blend">
                        <label className="field">
                          {t('blendMode')}
                          <select
                            value={v.blend}
                            onChange={(e) => set({ blend: e.target.value as Transform['blend'] })}
                          >
                            {(['normal', 'multiply', 'screen', 'overlay'] as const).map((b) => (
                              <option value={b} key={b}>
                                {t(b)}
                              </option>
                            ))}
                          </select>
                        </label>
                        {opacity}
                      </Group>
                      <Group name="animation">
                        <Button
                          disabled
                          label="keyframe"
                          active={v.animate}
                          onClick={() => set({ animate: !v.animate })}
                        >
                          <Diamond />
                          {t('keyframe')}
                        </Button>
                      </Group>
                    </>
                  ) : (
                    <p>
                      {tab === 'text' && clip.type === 'text'
                        ? clip.text.value
                        : tab === 'effects'
                          ? clip.effects.map((e) => e.type).join(', ') || t('noEffects')
                          : t('future')}
                    </p>
                  )}
                </fieldset>
              )}
            </div>
          )}
        </>
      )}
    </section>
  )
}
