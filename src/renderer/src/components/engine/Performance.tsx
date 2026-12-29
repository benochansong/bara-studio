import { ui55 } from '../../i18n/labels'
import { useNative, useLabel, request } from './state'
import { usePreferencesStore, type Preferences } from '../../stores/preferences'
import { Pick, Num } from './Common'
import { program } from '../../preview/transport'

export function Performance() {
  const { system, prefs } = useNative(),
    l = useLabel(),
    p = usePreferencesStore()
  const recommended =
    system && (system.memory < 12 * 1024 || system.cores <= 4)
      ? 'performance'
      : system && system.memory >= 32 * 1024 && system.cores >= 12
        ? 'quality'
        : 'balanced'
  const modes = ['auto', 'performance', 'balanced', 'quality', 'custom'] as const
  const name = (v: string) =>
    l(
      ['Auto', 'Performance', 'Balanced', 'Quality', 'Custom'][modes.findIndex((x) => x === v)],
      ['자동', '성능', '균형', '품질', '사용자 지정'][modes.findIndex((x) => x === v)]
    )
  const change = (data: Partial<Preferences>) => {
    program.pause()
    usePreferencesStore.setState({ performance: 'custom', ...data })
  }
  function apply(mode: Preferences['performance']) {
    const pick = mode === 'auto' ? recommended : mode
    if (pick === 'custom') {
      change({})
      return
    }
    const low = pick === 'performance',
      high = pick === 'quality'
    change({
      performance: mode,
      quality: mode === 'auto' ? 'auto' : low ? 'quarter' : high ? 'full' : 'half',
      frameMB: low ? 32 : high ? 256 : 96,
      audioMB: low ? 16 : high ? 96 : 48,
      waveDetail: low ? 4 : 1,
      skipEffects: false
    })
    void request({ op: 'config', value: { ...prefs, total: low ? 1 : high ? 4 : 2 } })
  }
  return (
    <>
      <h3>{l(...ui55.engine.uiPreviewPerformance)}</h3>
      {system && (
        <small>
          {system.cores} CPU · {Math.round(system.memory / 1024)} GiB · {l(...ui55.engine.uiSuggested)}{' '}
          {name(recommended)}
        </small>
      )}
      {system && system.free < Math.max(1024, system.memory * 0.06) && (
        <strong role="alert">{l(...ui55.engine.uiLowMemoryReduceCacheBudgetsAnd)}</strong>
      )}
      <Pick label={l(...ui55.common.uiMode)} value={p.performance} list={modes} show={name} on={apply} />
      <small>{l(...ui55.engine.uiChoosingAModeSetsPreviewResolution)}</small>
      <Num
        label={l(...ui55.engine.uiFrameCacheMiB)}
        min={8}
        max={512}
        value={p.frameMB}
        on={(frameMB) => change({ frameMB })}
      />
      <Num
        label={l(...ui55.engine.uiDecodedAudioMiB)}
        min={8}
        max={256}
        value={p.audioMB}
        on={(audioMB) => change({ audioMB })}
      />
      <Pick
        label={l(...ui55.engine.uiWaveformDetail)}
        value={String(p.waveDetail)}
        list={['1', '2', '4', '8']}
        show={(n) => '1 / ' + n}
        on={(n) => change({ waveDetail: Number(n) })}
      />
      <label>
        <input
          type="checkbox"
          checked={p.skipEffects}
          onChange={(e) => change({ skipEffects: e.target.checked })}
        />{' '}
        {l(...ui55.engine.uiBypassAudioInsertsDuringPlayback)}
      </label>
    </>
  )
}
