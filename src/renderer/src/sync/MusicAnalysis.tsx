import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import type { MediaAsset } from '../../../shared/project'
import type { Config } from '../../../shared/sync/model'
import { useLabel } from '../components/engine/state'
export function MusicAnalysis({
  asset,
  c,
  patch
}: {
  asset: MediaAsset
  c: Config
  patch: (x: Partial<Config>) => void
}) {
  const l = useLabel(),
    [working, busy] = useState(false),
    [error, fail] = useState(false)
  const grid = c.grid?.id === asset.id && c.grid.modifiedAt === String(asset.modifiedAt) ? c.grid : undefined
  async function analyze() {
    busy(true)
    fail(false)
    try {
      if (!window.studio) throw Error('engine')
      const result = await window.studio.library({ op: 'analyze', ids: ['p/' + asset.id] })
      const a = result.analysis
      if (!a || result.error) throw Error('analysis')
      patch({
        bpm: 0,
        grid: {
          id: asset.id,
          modifiedAt: String(asset.modifiedAt),
          confidence: a.confidence,
          bpm: a.bpm,
          energy: a.energy,
          beats: a.beats.slice(0, 30000),
          sections: a.sections.slice(0, 500),
          onsets: a.onsets.length
        }
      })
    } catch {
      fail(true)
    } finally {
      busy(false)
    }
  }
  return (
    <>
      <button disabled={working} data-testid="sy-music" onClick={() => void analyze()}>
        {working ? l(...ui55.common.uiAnalyzing) : l(...ui55.sync.uiAnalyzeLocalMusic)}
      </button>
      {error && <small className="warn">{l(...ui55.sync.uiCheckTheAudioFileAndFFmpeg)}</small>}
      {grid && (
        <>
          <small>
            {grid.bpm?.toFixed(1) ?? '—'} BPM · {l(...ui55.sync.uiConfidence)}{' '}
            {Math.round(grid.confidence * 100)}% · {l(...ui55.common.uiBeats)} {grid.beats.length} ·{' '}
            {l(...ui55.sync.uiOnsets)} {grid.onsets} · {l(...ui55.common.uiEnergy)} {grid.energy.toFixed(1)} ·{' '}
            {l(...ui55.common.uiSections)} {grid.sections.length}
          </small>
          {grid.confidence < 0.6 && <small>{l(...ui55.sync.uiUncertainTempoEnterABPMTo)}</small>}
          <button onClick={() => patch({ grid: undefined })}>{l(...ui55.sync.uiUseLibraryTiming)}</button>
        </>
      )}
      <label>
        {l(...ui55.sync.uiSectionPacingIntervalMode)}
        <input
          type="checkbox"
          checked={!!c.sectionPace}
          onChange={(e) => patch({ sectionPace: e.target.checked })}
        />
      </label>
    </>
  )
}
