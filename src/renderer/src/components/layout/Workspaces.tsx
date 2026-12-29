import { SpeechWorkspace } from '../../speech/Workspace'
import { Workspace as VoiceWorkspace } from '../../tts/Workspace'
import { PanelBoundary } from '../common/PanelBoundary'
import { Grading } from '../../color/Workspace'
import { Captions } from '../../subtitles/Workspace'
import { useWorkspaceStore } from '../../stores/editor'
import { ExportSpace } from '../engine/Export'
import { Home } from './Home'
import { useLibrary } from '../../features/media'
import { Monitor } from '../preview/Monitor'
import { Library } from '../media/Library'
import { Editor } from './Editor'
function MediaSpace() {
  const source = useLibrary((s) => s.source)
  return (
    <div className="mediaSpace">
      <Library wide />
      {source && <Monitor />}
    </div>
  )
}
const components = {
  edit: Editor,
  home: Home,
  media: MediaSpace,
  script: VoiceWorkspace,
  audio: Editor,
  motion: Editor,
  captions: Captions,
  grading: Grading,
  director: SpeechWorkspace,
  export: ExportSpace
}
export function Workspaces() {
  const space = useWorkspaceStore((s) => s.space),
    Current = components[space]
  return (
    <main>
      <PanelBoundary key={space}>
        <Current />
      </PanelBoundary>
    </main>
  )
}
