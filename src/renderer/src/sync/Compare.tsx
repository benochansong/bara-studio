import { ui55 } from '../i18n/labels'
import { useLayoutEffect, useRef } from 'react'
import { sequenceSettings, type Project } from '../../../shared/project'
import { program, Transport } from '../preview/transport'
import { SequenceProvider } from '../preview/provider'
import { PreviewEngine } from '../preview/engine'
import { CanvasRenderer } from '../preview/render'
import { frameLimit } from '../stores/editor'
import { useLabel } from '../components/engine/state'
export function Compare({ p, offline }: { p: Project; offline: string[] }) {
  const canvas = useRef<HTMLCanvasElement>(null),
    host = useRef<HTMLDivElement>(null),
    l = useLabel()
  useLayoutEffect(() => {
    const t = new Transport('program'),
      clock = sequenceSettings(p)
    t.configure(null, frameLimit(p), clock.frameRate, clock.width, clock.height, true)
    t.set({ muted: true })
    const engine = new PreviewEngine(
      t,
      new SequenceProvider(p, false),
      new CanvasRenderer(canvas.current!, false),
      host.current!,
      new Set(offline),
      clock
    )
    t.seek(program.get().frame)
    const off = program.use.subscribe((s, old) => {
      if (s.frame !== old.frame) t.seek(s.frame)
    })
    return () => {
      off()
      engine.dispose()
    }
  }, [p, offline])
  return (
    <div className="sy-compare">
      <small>{l(...ui55.common.uiOriginal)}</small>
      <canvas ref={canvas} />
      <div ref={host} hidden />
    </div>
  )
}
