import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { active, type Project } from '../../../shared/project'
import { modes, type Transcript } from '../../../shared/speech/model'
import { accept, planCaptions, exportText } from '../../../shared/speech/captions'
import { policies } from '../../../shared/subtitles/plan'
import { koNames, names } from '../../../shared/subtitles/styles'
import { useLabel } from '../components/engine/state'
import { useProjectStore, useWorkspaceStore } from '../stores/editor'
import { attempt, commit, set } from './jobs'
export function Generate({ t, p }: { t: Transcript; p: Project }) {
  const l = useLabel(),
    version = useProjectStore((s) => s.revision),
    [c, change] = useState(t.caption),
    [preview, previewPlan] = useState<ReturnType<typeof planCaptions>>()
  const update = (patch: Partial<typeof c>) => {
    change({ ...c, ...patch })
    previewPlan(undefined)
  }
  const cfg = c.config,
    h = c.highlight,
    tracks = active(p).captions?.tracks,
    plan = preview?.plan
  const patch = (value: Partial<typeof cfg>) => update({ config: { ...cfg, ...value } })
  const value = { ...t, caption: c }
  return (
    <>
      <h3>{l(...ui55.speech.uiSubtitleGeneration)}</h3>
      <label>
        {l(...ui55.speech.uiTrackPolicy)}
        <select value={cfg.policy} onChange={(e) => patch({ policy: e.target.value as typeof cfg.policy })}>
          {policies.map((k, i) => (
            <option key={k} value={k}>
              {
                l(
                  'Append|Replace range|Replace generated|Create new track|Fill gaps',
                  '추가|범위 교체|생성 자막 교체|새 트랙|빈 구간 채우기'
                ).split('|')[i]
              }
            </option>
          ))}
        </select>
      </label>
      {cfg.policy !== 'new' && tracks && (
        <select value={c.target ?? tracks[0]?.id} onChange={(e) => update({ target: e.target.value })}>
          {tracks.map((t) => (
            <option key={t.id} value={t.id} disabled={t.locked}>
              {t.name}
            </option>
          ))}
        </select>
      )}
      {cfg.policy === 'range' && (
        <div className="asr-tools">
          {(['start', 'end'] as const).map((k, i) => (
            <label key={k}>
              {i ? l(...ui55.speech.uiEndFrame) : l(...ui55.common.uiStartFrame)}
              <input type="number" value={cfg[k]} onChange={(e) => patch({ [k]: +e.target.value })} />
            </label>
          ))}
        </div>
      )}
      <label>
        {l(...ui55.speech.uiSplitBy)}
        <select value={c.mode} onChange={(e) => update({ mode: e.target.value as typeof c.mode })}>
          {modes.map((k, i) => (
            <option key={k} value={k}>
              {
                l(
                  'Sentence|Meaning|Word|Fixed|Silence|Custom',
                  '문장|의미|단어|고정 길이|무음|사용자 지정'
                ).split('|')[i]
              }
            </option>
          ))}
        </select>
      </label>
      {c.mode === 'fixed' && (
        <input type="number" value={cfg.fixed} onChange={(e) => patch({ fixed: +e.target.value })} />
      )}
      <div className="asr-tools">
        {(['chars', 'lines', 'min', 'max', 'pause', 'cps'] as const).map((k, i) => (
          <label key={k}>
            {
              l('Chars|Lines|Min s|Max s|Gap s|CPS', '글자|줄|최소 초|최대 초|무음 초|초당 글자').split('|')[
                i
              ]
            }
            <input
              type="number"
              step={i < 2 ? 1 : 0.1}
              value={cfg.options[k]}
              onChange={(e) => patch({ options: { ...cfg.options, [k]: +e.target.value } })}
            />
          </label>
        ))}
      </div>
      <label>
        {l(...ui55.common.uiStyle)}
        <select value={c.style} onChange={(e) => update({ style: +e.target.value })}>
          {names.map((n, i) => (
            <option key={n} value={i + 1}>
              {l(n, koNames[i])}
            </option>
          ))}
        </select>
      </label>
      <label>
        {l(...ui55.speech.uiWordEffect)}
        <select
          value={h.mode + '-' + h.effect}
          onChange={(e) => {
            const [mode, effect] = e.target.value.split('-')
            update({
              highlight: { ...h, mode: mode as typeof h.mode, effect: effect as typeof h.effect },
              config: { ...cfg, keywords: mode === 'keyword' }
            })
          }}
        >
          {[
            'off-color',
            'current-box',
            'karaoke-sweep',
            'progressive-color',
            'current-color',
            'keyword-bold',
            'word-pop',
            'current-scale'
          ].map((k, i) => (
            <option key={k} value={k}>
              {
                l(
                  'Standard|Highlight|Karaoke|Progressive|Active word|Keywords|Shorts|Dynamic',
                  '일반|배경 강조|노래방|점진 표시|현재 단어|키워드|쇼츠|다이내믹'
                ).split('|')[i]
              }
            </option>
          ))}
        </select>
      </label>
      <div className="asr-tools">
        {(['active', 'upcoming', 'completed', 'scale', 'duration'] as const).map((k, i) => (
          <label key={k}>
            {l('Active|Next|Previous|Scale|Duration', '현재|다음|이전|크기|지속 초').split('|')[i]}
            <input
              type={i < 3 ? 'color' : 'number'}
              step=".05"
              value={h[k]}
              onChange={(e) => update({ highlight: { ...h, [k]: i < 3 ? e.target.value : +e.target.value } })}
            />
          </label>
        ))}
      </div>
      <label>
        {l(...ui55.common.uiSpeakerLabels)}
        <input type="checkbox" checked={c.labels} onChange={(e) => update({ labels: e.target.checked })} />
      </label>
      <button
        className="asr-action"
        data-testid="asr-preview"
        onClick={() => attempt(() => previewPlan(planCaptions(p, value, version)))}
      >
        {l(...ui55.speech.uiPreviewAndCheckConflicts)}
      </button>
      {plan && preview && (
        <section className="asr-box">
          <strong>
            {plan.target.name} · {plan.generatedCues.length} {l(...ui55.speech.uiCues)} · {plan.wordTimings}{' '}
            {l(...ui55.common.uiWords)}
          </strong>
          <p>
            {l(...ui55.speech.uiRemoved)} {plan.removedIds.length} · {l(...ui55.common.uiConflicts)}{' '}
            {plan.conflicts.length}
          </p>
          <small>
            {plan.warnings
              .map(
                (x) =>
                  ({
                    speed: l(...ui55.speech.uiFastReading),
                    short: l(...ui55.speech.uiShortDuration),
                    words: l(...ui55.speech.uiSentenceFallback)
                  })[x] ?? x
              )
              .join(' · ')}
          </small>
          <button
            data-testid="asr-apply"
            disabled={!plan.validationResult || version !== plan.sourceRevision}
            className="asr-action"
            onClick={() =>
              attempt(() => {
                commit(accept(p, value, preview, version))
                previewPlan(undefined)
                set({ notice: 'applied' })
              })
            }
          >
            {l(...ui55.speech.uiApproveAndApply)}
          </button>
          <button onClick={() => useWorkspaceStore.setState({ space: 'captions' })}>
            {l(...ui55.speech.uiEditCaptionDesign)}
          </button>
          <div className="asr-preview">
            {plan.generatedCues.map((c) => (
              <p key={c.id}>
                <small>
                  {c.startFrame}–{c.endFrame}
                </small>
                {c.text}
              </p>
            ))}
          </div>
        </section>
      )}
    </>
  )
}
export function Export({ p, t, ids }: { p: Project; t: Transcript; ids: string[] }) {
  const l = useLabel(),
    [o, update] = useState({
      speaker: true,
      words: true,
      times: true,
      status: true,
      original: false,
      selected: false
    })
  return (
    <>
      <h3>{l(...ui55.speech.uiExportTranscript)}</h3>
      {(['speaker', 'words', 'times', 'status', 'original', 'selected'] as const).map((k, i) => (
        <label key={k}>
          {
            l(
              'Speaker|Word times (JSON, CSV)|Times|Review state|Original text|Selection only',
              '화자|단어 시간 (JSON, CSV)|시간|검토 상태|인식 원문|선택 문장만'
            ).split('|')[i]
          }
          <input type="checkbox" checked={o[k]} onChange={(e) => update({ ...o, [k]: e.target.checked })} />
        </label>
      ))}
      <div className="asr-tools">
        {(['srt', 'vtt', 'txt', 'json', 'csv', 'ass'] as const).map((format) => (
          <button
            key={format}
            disabled={o.selected && !ids.length}
            onClick={() =>
              attempt(async () => {
                const text = exportText(p, t, format, o.selected ? ids : [], o)
                const r = await window.studio!.asr({ op: 'export', text, format })
                if (r.error) throw Error(r.error)
                if (r.saved) set({ notice: 'saved' })
              })
            }
          >
            {format.toUpperCase()}
          </button>
        ))}
      </div>
      <button onClick={() => useWorkspaceStore.setState({ space: 'captions' })}>
        {l(...ui55.speech.uiExportStyledCuesInCaptionsFiles)}
      </button>
    </>
  )
}
