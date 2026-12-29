import { ui55 } from '../i18n/labels'
import { useLabel, useNative } from '../components/engine/state'
import { pickEncoder } from '../../../shared/performance/policy'
import type { Options } from '../../../shared/engine'
export function Selection({ o }: { o: Options }) {
  const { caps, prefs } = useNative(),
    l = useLabel()
  const codec =
    ({ libx264: 'h264', libx265: 'hevc', libsvtav1: 'av1', 'libaom-av1': 'av1' } as Record<string, string>)[
      o.video
    ] ?? o.video
  const choice = pickEncoder(o, caps, codec)
  const blocked = o.device !== 'cpu' && o.device !== 'auto' && !choice.hardware
  return (
    <small data-testid="backend-selection">
      {l(...ui55.performance.uiPlannedEncoder)} ·{' '}
      {blocked ? l(...ui55.performance.uiUnavailable3) : choice.selected}
      <br />
      {choice.hardware
        ? l(...ui55.performance.uiLocalTestPassedOutputIsChecked)
        : choice.reason === 'manual'
          ? l(...ui55.performance.uiCpuSelected)
          : l(...ui55.performance.uiNoMatchingVerifiedAccelerator)}
      {choice.hardware && (
        <>
          <br />
          {l(...ui55.performance.uiRetryOnFailure)} ·{' '}
          {prefs.cpuFallback ? choice.soft : l(...ui55.performance.uiOff)}
        </>
      )}
    </small>
  )
}
