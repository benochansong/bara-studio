import { sequenceSettings } from '../../../shared/project'
import { useWorkspaceStore } from '../stores/editor'
import { useSub, useBook } from './state'
function SafeRect({ scale, x, y }: { scale: number; x: number; y: number }) {
  const { t, p } = useBook(),
    s = sequenceSettings(p),
    m = t?.safe
  return !m ? null : (
    <aside
      data-cue-safe=""
      style={{
        position: 'absolute',
        width: scale * s.width,
        height: scale * s.height,
        transform: 'translate(' + x + 'px,' + y + 'px)',
        pointerEvents: 'none',
        zIndex: 4
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: m.left * 100 + '%',
          top: m.top * 100 + '%',
          right: m.right * 100 + '%',
          bottom: m.bottom * 100 + '%',
          border: '1px dashed #5ee1ff99'
        }}
      />
      <div style={{ position: 'absolute', inset: '0 50% 0 auto', borderRight: '1px dashed #ffffff38' }} />
    </aside>
  )
}
export function Safe(props: { scale: number; x: number; y: number }) {
  const enabled = useWorkspaceStore((s) => s.space === 'captions' && !s.fullscreenPreview),
    show = useSub((s) => s.guides)
  return enabled && show ? <SafeRect {...props} /> : null
}
