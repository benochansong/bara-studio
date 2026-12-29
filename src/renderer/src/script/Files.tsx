import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { useLabel } from '../components/engine/state'
import { useBook, useWriter, ui, exportFile, importFile, safe, current } from './session'
import { scope } from './produce'
import { formats as extensions, exportSettings, kinds } from '../../../shared/script/files'
import { appendScenes, selection, sendScript } from '../../../shared/script/bridge'
import { modify, useWorkspaceStore } from '../stores/editor'
import { active } from '../../../shared/project'
import { write, send, useJob } from '../tts/jobs'
import { openSpeech } from '../speech/jobs'
export function Files() {
  const l = useLabel(),
    b = useBook(),
    [index, pick] = useState(-1),
    d = b.versions[index]?.snapshot ?? b.draft,
    [o, set] = useState(() => exportSettings.parse({ title: d.settings.headings }))
  return (
    <>
      <button onClick={() => safe(() => importFile(false))}>{l(...ui55.script.uiImportForReview)}</button>
      <h3>{l(...ui55.script.uiExportScript)}</h3>
      <select value={index} onChange={(e) => pick(+e.target.value)}>
        <option value={-1}>{l(...ui55.script.uiCurrentDraft)}</option>
        {b.versions.map((v, i) => (
          <option value={i} key={v.id}>
            {v.name}
          </option>
        ))}
      </select>
      <select
        data-testid="writer-format"
        value={o.format}
        onChange={(e) => set({ ...o, format: extensions.parse(e.target.value) })}
      >
        {extensions.options.map((x) => (
          <option key={x} value={x}>
            {x.toUpperCase()}
          </option>
        ))}
      </select>
      <select value={o.kind} onChange={(e) => set({ ...o, kind: kinds.parse(e.target.value) })}>
        {kinds.options.map((x, i) => (
          <option key={x} value={x}>
            {l(x, '전체 대본|나레이션|챕터|발음|자막|연출|이미지|검색어|사실 검토|출처'.split('|')[i])}
          </option>
        ))}
      </select>
      {o.kind === 'chapter' && (
        <select value={o.chapter ?? ''} onChange={(e) => set({ ...o, chapter: e.target.value })}>
          <option disabled value="">
            —
          </option>
          {d.chapters.map((x) => (
            <option key={x.id} value={x.id}>
              {x.title}
            </option>
          ))}
        </select>
      )}
      {o.kind === 'full' && o.format === 'json' ? (
        <p>{l(...ui55.script.uiIncludesFullSettingsReferencesNotesAnd)}</p>
      ) : (
        ['chapter', 'full'].includes(o.kind) &&
        (['number', 'title', 'time', 'art', 'sources', 'notes'] as const).map((k, i) => (
          <label key={k}>
            {l(k, '번호|제목|예상 시간|연출 지시|출처|검토 메모'.split('|')[i])}
            <input type="checkbox" checked={o[k]} onChange={(e) => set({ ...o, [k]: e.target.checked })} />
          </label>
        ))
      )}
      <button data-testid="writer-export" className="primary" onClick={() => safe(() => exportFile(d, o))}>
        {l(...ui55.common.uiExport3)}
      </button>
    </>
  )
}
export function Transfer() {
  const l = useLabel(),
    d = useBook().draft,
    ready = d.status === 'approved',
    w = useWriter(),
    busy = useJob((x) => x.busy)
  async function sendTo(all: boolean) {
    const before = current(),
      p = before.project,
      prior = active(p).narration
    if (prior?.original.trim() && !window.confirm(l(...ui55.script.uiStageANewScriptPriorTakes))) return
    const text = selection(d, all ? undefined : scope(d))
    const voice = prior
      ? undefined
      : (await send({ op: 'voices' })).voices?.find(
          (v) => v.locale.startsWith(d.settings.language) && v.provider !== 'azure'
        )
    if (
      before.revision !== current().revision ||
      before.history.sessionId !== current().history.sessionId ||
      useJob.getState().busy
    )
      throw Error('stale')
    write(p, sendScript(text, prior, voice))
    useWorkspaceStore.setState({ space: 'script' })
  }
  return (
    <>
      <h3>{l(...ui55.script.uiNarrationTimeline)}</h3>
      <p>{l(...ui55.script.uiApproveTheScriptThenReviewPronunciation)}</p>
      <button
        disabled={!ready || busy}
        className="primary"
        data-testid="writer-send"
        onClick={() => safe(() => sendTo(true))}
      >
        {l(...ui55.script.uiSendToNarration)}
      </button>
      <button
        disabled={!ready || busy || (!w.chapter && !w.checked.length)}
        onClick={() => safe(() => sendTo(false))}
      >
        {l(...ui55.script.uiSendSelection)}
      </button>
      <button
        disabled={!ready}
        onClick={() =>
          safe(() => {
            const scriptScenes = appendScenes(current().project, d)
            if (modify(() => ({ scriptScenes }), { type: 'ai', label: 'aiScript' })) ui({ status: 'scenes' })
          })
        }
      >
        {l(...ui55.script.uiAppendScenePlan)}
      </button>
      <button onClick={() => useWorkspaceStore.setState({ space: 'script' })}>
        {l(...ui55.script.uiPronunciationVoiceCaptionsTimeline)}
      </button>
      <button onClick={() => openSpeech()}>Whisper</button>
      <button onClick={() => openSpeech('sync')}>{l(...ui55.common.uiAutoSync)}</button>
    </>
  )
}
