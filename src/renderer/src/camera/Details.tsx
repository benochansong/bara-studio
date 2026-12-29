import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { Focus, Settings2 } from 'lucide-react'
import { type Camera, type Pose } from '../../../shared/camera/model'
import { smooth } from '../../../shared/animation/curves'
import { cameraFrame, evaluateCameraAtFrame } from '../../../shared/camera/optics'
import type { Visual } from '../transform/state'
import { program } from '../preview/transport'
import { useLabel } from '../components/engine/state'
import { changeAspect, guides, now, propose, setCamera, useCamera } from './state'
import { Group, Check, Pick, Value, Ease, Metrics } from './Controls'
import s from './camera.module.css'
export function currentFrame(c: Camera) {
  return Math.round(cameraFrame(c, now()))
}
export function Keys({ c, rate, v }: { c: Camera; rate: number; v: Visual }) {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    index = Math.min(
      useCamera((a) => a.pose),
      c.poses.length - 1
    )
  const k = c.poses[index],
    last = c.poses.length - 1
  const put = (change: Partial<Pose>) =>
    propose({ ...c, enabled: true, poses: c.poses.map((p, i) => (index === i ? { ...p, ...change } : p)) })
  function select(i: number) {
    setCamera({ pose: i })
    const end = c.duration - 1,
      t = c.reverse ? end - c.poses[i].frame : c.poses[i].frame
    const raw = end ? end * (1 - (1 - t / end) ** (1 / c.speed)) : 0
    program.seek(
      v.clip.startFrame +
        Math.max(0, Math.min(v.clip.durationFrames - 1, Math.round((raw - c.offset) / (c.step || 1))))
    )
  }
  function add() {
    const frame = currentFrame(c),
      { x, y, z, rotation, zoom } = evaluateCameraAtFrame(c, now(), rate)
    const poses = [
      ...c.poses.filter((a) => a.frame !== frame),
      { x, y, z, rotation, zoom, frame, mode: k.mode }
    ].sort((a, b) => a.frame - b.frame)
    setCamera({ pose: poses.findIndex((a) => a.frame === frame) })
    propose({ ...c, poses, enabled: true })
  }
  return (
    <Group title={l(...ui55.camera.uiKenBurns)} open>
      <div className={s.actions}>
        <button aria-pressed={!index} className={s.start} onClick={() => select(0)}>
          {l(...ui55.common.uiStart)}
        </button>
        <button aria-pressed={index === last} className={s.end} onClick={() => select(last)}>
          {l(...ui55.common.uiEnd)}
        </button>
        <button onClick={add} title={l(...ui55.common.uiAddAtPlayhead)}>
          ＋
        </button>
        <button
          aria-label={uiText55('aRemove')}
          disabled={!last}
          onClick={() => {
            setCamera({ pose: Math.max(0, index - 1) })
            propose({ ...c, poses: c.poses.filter((_, i) => i !== index) })
          }}
        >
          −
        </button>
      </div>
      <Pick
        label={l(...ui55.camera.uiCameraKey)}
        value={String(index)}
        options={c.poses.map((_, i) => String(i))}
        labels={c.poses.map((k, i) => '◆ ' + (i + 1) + '   ·   ' + k.frame + ' f')}
        on={(v) => select(+v)}
      />
      <Value
        label={l(...ui55.common.uiFrame)}
        n={k.frame}
        min={index ? c.poses[index - 1].frame + 1 : 0}
        max={index === last ? c.duration - 1 : c.poses[index + 1].frame - 1}
        step={1}
        change={(frame) => put({ frame })}
      />
      <Value
        label={l(...ui55.camera.uiPositionX)}
        n={k.x}
        min={-v.frame.width}
        max={v.frame.width}
        change={(x) => put({ x })}
      />
      <Value
        label={l(...ui55.camera.uiPositionY)}
        n={k.y}
        min={-v.frame.height}
        max={v.frame.height}
        change={(y) => put({ y })}
      />
      <Value
        label={l(...ui55.camera.uiZoom)}
        n={k.zoom}
        min={c.minZoom}
        max={c.maxZoom}
        step={0.001}
        change={(zoom) => put({ zoom })}
      />
      <Value
        label={l(...ui55.camera.uiRotation)}
        n={k.rotation}
        min={-c.maxRotation}
        max={c.maxRotation}
        change={(rotation) => put({ rotation })}
      />
      <Ease value={k.mode} on={(mode) => put({ mode })} />
      {k.mode === 'cubic-bezier' &&
        (['x1', 'y1', 'x2', 'y2'] as const).map((key) => (
          <Value
            label={key}
            key={key}
            n={(k.easing ?? smooth)[key]}
            min={key[0] === 'x' ? 0 : -5}
            max={key[0] === 'x' ? 1 : 6}
            change={(x) => put({ easing: { ...(k.easing ?? smooth), [key]: x } })}
          />
        ))}
      <Pick
        label={l(...ui55.camera.uiFraming)}
        value={c.fit}
        options={['fit', 'fill']}
        labels={l('Auto fit|Auto fill', '자동 맞춤|자동 채움').split('|')}
        on={(fit) => propose({ ...c, fit })}
      />
      <p>
        {l(...ui55.camera.uiAspectLockedToSequence)} · {v.frame.width} × {v.frame.height}
      </p>
      <Aspect v={v} />
    </Group>
  )
}
function Aspect({ v }: { v: Visual }) {
  const l = useLabel(),
    [w, x] = useState(v.frame.width),
    [h, y] = useState(v.frame.height),
    draft = useCamera((a) => a.draft)
  return (
    <Group title={l(...ui55.camera.uiSequenceAspect)}>
      <div className={s.actions}>
        {[
          [16, 9],
          [9, 16],
          [1, 1],
          [4, 3],
          [21, 9]
        ].map(([a, b]) => (
          <button
            key={a}
            onClick={() => {
              x(120 * a)
              y(120 * b)
            }}
          >
            {a}:{b}
          </button>
        ))}
      </div>
      <Value label={l(...ui55.common.uiWidth)} range={false} n={w} step={1} min={16} max={8192} change={x} />
      <Value label={l(...ui55.common.uiHeight)} n={h} range={false} step={1} min={16} max={8192} change={y} />
      <button disabled={!!draft} onClick={() => changeAspect(w, h)}>
        {l(...ui55.camera.uiResizeEntireSequence)}
      </button>
      {draft && <p>{l(...ui55.camera.uiApplyDraftFirst)}</p>}
    </Group>
  )
}
export function Lens({ c }: { c: Camera }) {
  const l = useLabel(),
    s0 = useCamera(),
    k = Math.min(s0.pose, c.poses.length - 1)
  const set = (change: Partial<Camera>) => propose({ ...c, ...change })
  return (
    <>
      <Group title={l(...ui55.camera.uiVirtualCamera)}>
        <p>{l(...ui55.camera.uiZFieldOfViewAndClipping)}</p>
        <fieldset disabled={!c.layers.length}>
          <Value
            label={'Z · ◆ ' + (k + 1)}
            n={c.poses[k].z}
            min={-5}
            max={5}
            change={(z) => set({ poses: c.poses.map((p, i) => (i === k ? { ...p, z } : p)) })}
          />
          <Value
            label={l(...ui55.camera.uiFieldOfView)}
            n={c.fov}
            min={10}
            max={140}
            change={(fov) => set({ fov })}
          />
          <Value
            label={l(...ui55.camera.uiNear)}
            n={c.near}
            min={0.01}
            max={5}
            change={(near) => set({ near })}
          />
          <Value
            label={l(...ui55.camera.uiFar)}
            n={c.far}
            min={0.02}
            max={100}
            change={(far) => set({ far })}
          />
        </fieldset>
        <Value
          label={l(...ui55.camera.uiTargetX)}
          n={c.targetX}
          min={-4000}
          max={4000}
          change={(targetX) => set({ targetX })}
        />
        <Value
          label={l(...ui55.camera.uiTargetY)}
          n={c.targetY}
          min={-4000}
          max={4000}
          change={(targetY) => set({ targetY })}
        />
        <Value
          label={l(...ui55.camera.uiTargetZ)}
          n={c.targetZ}
          min={0.1}
          max={20}
          change={(targetZ) => set({ targetZ })}
        />
      </Group>
      <Group title={l(...ui55.camera.uiFocusPoint) + ' · ' + c.focus.length} icon={<Focus size={14} />}>
        <button aria-pressed={s0.focusMode} onClick={() => setCamera({ focusMode: !s0.focusMode })}>
          {s0.focusMode ? l(...ui55.camera.uiClickOnProgramMonitor) : l(...ui55.camera.uiAddFocusPoint)}
        </button>
        <div className={s.actions}>
          <button
            onClick={() => {
              const frame = currentFrame(c)
              set({
                enabled: true,
                focus: [...c.focus.filter((p) => p.frame !== frame), { frame, x: 0.5, y: 0.5 }].sort(
                  (a, b) => a.frame - b.frame
                )
              })
            }}
          >
            {l(...ui55.camera.uiCenterHere)}
          </button>
          <button onClick={() => set({ focus: [] })}>{l(...ui55.camera.uiResetFocus)}</button>
        </div>
        {c.focus.map((p, i) => (
          <Group title={'◎ ' + (i + 1) + ' · ' + p.frame + ' f'} key={p.frame}>
            {(['frame', 'x', 'y'] as const).map((key) => (
              <Value
                key={key}
                label={key === 'frame' ? l(...ui55.common.uiFrame) : key.toUpperCase()}
                n={p[key]}
                max={key === 'frame' ? c.duration - 1 : 1}
                step={key === 'frame' ? 1 : 0.001}
                change={(x) =>
                  set({
                    focus: c.focus
                      .map((a) => (p === a ? { ...p, [key]: x } : a))
                      .sort((a, b) => a.frame - b.frame)
                  })
                }
              />
            ))}
            <button onClick={() => set({ focus: c.focus.filter((a) => a !== p) })}>
              {l(...ui55.camera.uiDeletePoint)}
            </button>
          </Group>
        ))}
      </Group>
    </>
  )
}
export function Advanced({ c }: { c: Camera }) {
  const l = useLabel(),
    hidden = useCamera((a) => a.hidden),
    b = c.blur,
    h = c.shake
  const set = (change: Partial<Camera>) => propose({ ...c, ...change }),
    blur = (props: Partial<typeof b>) => set({ blur: { ...b, ...props } }),
    shake = (props: Partial<typeof h>) => set({ shake: { ...h, ...props } })
  return (
    <>
      <Group title={l(...ui55.camera.uiSafeFrame)}>
        <Pick
          label={l(...ui55.camera.uiEdges)}
          options={['increase', 'reduce', 'keep', 'allow']}
          value={c.safe}
          labels={l(
            'Increase zoom|Reduce motion|Keep framing|Allow empty',
            '확대 보정|움직임 축소|원본 유지|여백 허용'
          ).split('|')}
          on={(safe) => set({ safe })}
        />
        <Value
          label={l(...ui55.camera.uiOverscan)}
          n={c.overscan}
          max={0.5}
          step={0.001}
          change={(overscan) => set({ overscan })}
        />
        <Check
          label={l(...ui55.camera.uiPreserveImageQuality)}
          value={c.quality}
          on={(quality) => set({ quality })}
        />
      </Group>
      <Group title={l(...ui55.camera.uiMotionBlur)}>
        <Check label={l(...ui55.camera.uiEnableBlur)} value={b.enabled} on={(enabled) => blur({ enabled })} />
        <Value
          label={l(...ui55.camera.uiShutter)}
          n={b.shutter}
          max={720}
          step={1}
          change={(shutter) => blur({ shutter })}
        />
        <Value
          label={l(...ui55.camera.uiSamples)}
          n={b.samples}
          min={2}
          max={24}
          step={1}
          change={(samples) => blur({ samples })}
        />
        <Value
          label={l(...ui55.common.uiStrength)}
          n={b.strength}
          change={(strength) => blur({ strength })}
        />
        <Pick
          label={l(...ui55.common.uiPreview)}
          options={['draft', 'full', 'off']}
          labels={l('Draft|Full|Off', '저비용|전체|끄기').split('|')}
          value={b.preview}
          on={(preview) => blur({ preview })}
        />
      </Group>
      <Group title={l(...ui55.camera.uiCameraShake)}>
        <Check
          label={l(...ui55.camera.uiEnableShake)}
          value={h.enabled}
          on={(enabled) => shake({ enabled })}
        />
        <Value
          label={l(...ui55.camera.uiAmplitude)}
          n={h.amplitude}
          max={2000}
          change={(amplitude) => shake({ amplitude })}
        />
        <Value
          label={l(...ui55.camera.uiFrequency)}
          n={h.frequency}
          min={0.1}
          max={100}
          change={(frequency) => shake({ frequency })}
        />
        <Value
          label={l(...ui55.camera.uiRotation)}
          n={h.rotation}
          max={90}
          change={(rotation) => shake({ rotation })}
        />
        <Value label={l(...ui55.camera.uiSmoothness)} n={h.smooth} change={(smooth) => shake({ smooth })} />
        <Value
          label={l(...ui55.common.uiSeed)}
          range={false}
          n={h.seed}
          max={4294967295}
          step={1}
          change={(seed) => shake({ seed })}
        />
        <Value
          label={l(...ui55.common.uiFadeIn)}
          n={h.fadeIn}
          max={c.duration}
          step={1}
          change={(fadeIn) => shake({ fadeIn })}
        />
        <Value
          label={l(...ui55.common.uiFadeOut)}
          n={h.fadeOut}
          max={c.duration}
          step={1}
          change={(fadeOut) => shake({ fadeOut })}
        />
      </Group>
      <Group title={l(...ui55.camera.uiAdvancedSettings)} icon={<Settings2 size={14} />}>
        <Value
          label={l(...ui55.camera.uiMinZoom)}
          n={c.minZoom}
          min={0.05}
          max={c.maxZoom}
          change={(minZoom) => set({ minZoom })}
        />
        <Value
          label={l(...ui55.camera.uiMaxZoom)}
          n={c.maxZoom}
          min={c.minZoom}
          max={20}
          change={(maxZoom) => set({ maxZoom })}
        />
        <Value
          label={l(...ui55.camera.uiPanPxS)}
          n={c.maxPan}
          max={10000}
          change={(maxPan) => set({ maxPan })}
        />
        <Value
          label={l(...ui55.camera.uiMaxRoll)}
          n={c.maxRotation}
          max={3600}
          change={(maxRotation) => set({ maxRotation })}
        />
        <Value label={l(...ui55.camera.uiSmoothness)} n={c.smooth} change={(smooth) => set({ smooth })} />
        <Value
          label={l(...ui55.camera.uiMotionSpeed)}
          n={c.speed}
          min={0.1}
          max={5}
          change={(speed) => set({ speed })}
        />
        <Group title={l(...ui55.camera.uiMonitorGuides)}>
          {guides.map((g, i) => (
            <Check
              key={g}
              label={
                l(
                  'Position|Target|Path|Start|End|Focus|Safe frame|Rotation|Zoom|Depth',
                  '위치|목표|경로|시작|종료|초점|안전 영역|회전|확대|깊이'
                ).split('|')[i]
              }
              value={!hidden.includes(g)}
              on={(v) => setCamera({ hidden: v ? hidden.filter((x) => x !== g) : [...hidden, g] })}
            />
          ))}
        </Group>
        <Metrics />
      </Group>
    </>
  )
}
