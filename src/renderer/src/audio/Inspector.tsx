import { ui55 } from '../i18n/labels'
import { useLabel } from '../components/engine/state'
import { useDesk, desk } from './state'
import { Analyze, issue } from './Analyze'
import { Master } from './Master'
import { Sync } from './Sync'
import { Envelope } from './Envelope'
import { ClipPanel, Tools } from './Clip'
export function AudioInspector() {
  const { message, tab } = useDesk(),
    l = useLabel()
  return (
    <section className="aud-panel aud-inspect">
      <div className="aud-tabs">
        {['clip', 'edit', 'points', 'batch', 'sync', 'master'].map((v, i) => (
          <button
            data-audio-tab={v}
            key={v}
            aria-pressed={tab === v}
            onClick={() => desk({ tab: v, message: '' })}
          >
            {l(...ui55.audio.uiClipEditVolumeAnalyzeSyncMaster).split(',')[i]}
          </button>
        ))}
      </div>
      {message && (
        <button role="alert" className="aud-alert" onClick={() => desk({ message: '' })}>
          {issue(message, l)}
        </button>
      )}
      <div key={tab} className="aud-fields">
        {tab === 'clip' ? (
          <ClipPanel />
        ) : tab === 'edit' ? (
          <Tools />
        ) : tab === 'points' ? (
          <Envelope />
        ) : tab === 'sync' ? (
          <Sync />
        ) : tab === 'master' ? (
          <Master />
        ) : (
          <Analyze />
        )}
      </div>
    </section>
  )
}
