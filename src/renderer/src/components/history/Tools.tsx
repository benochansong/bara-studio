import { Undo2, Redo2, History, BookmarkPlus, Trash2, Settings2 } from 'lucide-react'
import { useProjectStore } from '../../stores/editor'
import { useLayoutStore } from '../../stores/preferences'
import { useHistoryUI, step, historyDialog, toggleHistory } from '../../history/actions'
import { undoable, redoable } from '../../history/model'
import { commandLabel } from '../../history/labels'
import { useT } from '../../i18n'
import { Button } from '../common/UI'
import s from './History.module.css'

export function useAvailability() {
  const history = useProjectStore((x) => x.history),
    busy = useProjectStore((x) => x.restoring || x.switching)
  return { history, busy, canUndo: !busy && undoable(history), canRedo: !busy && redoable(history) }
}
export function HistoryTools({ toolbar = false }: { toolbar?: boolean }) {
  const t = useT(),
    { history, canUndo, canRedo, busy } = useAvailability()
  const shown = useHistoryUI((x) => x.shown),
    right = useLayoutStore((x) => x.right)
  return (
    <div role="group" data-testid={toolbar ? 'history-toolbar' : 'history-buttons'} className={s.tools}>
      <Button
        label="undo"
        disabled={!canUndo}
        data-tip={canUndo ? commandLabel('undo', history, t) + ' · Ctrl+Z' : t('historyNothingUndo')}
        onClick={() => step(-1)}
      >
        <Undo2 />
      </Button>
      <Button
        label="redo"
        disabled={!canRedo}
        data-tip={
          canRedo ? commandLabel('redo', history, t) + ' · Ctrl+Shift+Z / Ctrl+Y' : t('historyNothingRedo')
        }
        onClick={() => step(1)}
      >
        <Redo2 />
      </Button>
      {toolbar ? (
        <Button label="history" active={shown && right} onClick={toggleHistory}>
          <History />
        </Button>
      ) : (
        <>
          <span className="spacer" />
          <Button label="historyCreate" disabled={busy} onClick={() => historyDialog('historyCreate')}>
            <BookmarkPlus />
          </Button>
          <Button
            label="historyClear"
            disabled={busy || (!history.entries.length && !history.snapshots.length)}
            onClick={() => historyDialog('historyClear')}
          >
            <Trash2 />
          </Button>
          <Button label="historySettings" onClick={() => historyDialog('historySettings')}>
            <Settings2 />
          </Button>
        </>
      )}
    </div>
  )
}
