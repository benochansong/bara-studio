import { format as format55 } from '../i18n/runtime'
import { ui55 } from '../i18n/labels'
import { RhythmLink } from '../rhythm/Workspace'
import { GraphicLink } from '../graphics/Workspace'
import { CameraLink } from '../cinematic/Workspace'
import { audio, retime } from './audio'
import { useMemo, useState } from 'react'
import { Check, ChevronRight, PanelLeft, PanelRight, Play, ShieldCheck } from 'lucide-react'
import { useLabel, ko, useNative } from '../components/engine/state'
import { useProjectStore, useWorkspaceStore } from '../stores/editor'
import { openProject, beginNew, save, viewBackups } from '../features/projects'
import { openAI, useAI } from '../ai/state'
import { useWriter } from '../script/session'
import { useLayoutStore } from '../stores/preferences'
import { groups } from '../../../shared/production/ipc'
import { labels, type Stage } from '../../../shared/production/model'
import { seconds } from '../../../shared/subtitles/timing'
import { sequenceSettings } from '../../../shared/project'
import { approve, assess, rebuild, snapshot } from '../../../shared/production/pipeline'
import { budget } from '../../../shared/production/reports'
import { ui, set, write, setup, go, pause, execute, deliver, assemble, attempt, type Scope } from './run'
import { Wizard } from './Wizard'
import './production.css'
const statusKo: Record<Stage['status'], string> = {
  Draft: '초안',
  Ready: '실행 대기',
  'Waiting for Dependency': '선행 작업 대기',
  'Waiting for Approval': '승인 필요',
  Running: '진행 중',
  Paused: '일시정지',
  Completed: '완료',
  'Partially Completed': '일부 진행',
  Failed: '실패',
  Blocked: '차단',
  Cancelled: '취소',
  'Needs Rebuild': '재처리 필요'
}
const scopes = [
  'changed',
  'chapter',
  'scene',
  'missing',
  'failed',
  'timing',
  'timeline',
  'range',
  'all'
] as const
function label(n: number) {
  return labels[n - 1][Number(ko())]
}
const mb = (n?: number) => (n === undefined ? '—' : (n / 1073741824).toFixed(1) + ' GB')
export function Production() {
  const l = useLabel(),
    { project: p, offline } = useProjectStore(),
    v = ui(),
    info = useAI((s) => s.info),
    jobs = useNative().jobs.filter((j) => j.project === p.id)
  const { done, total } = useWriter(),
    ai = p.ai,
    b = ai?.storyboard,
    d = ai?.writer?.draft,
    plan = ai?.production
  const [wizard, show] = useState(false),
    [scope, select] = useState<Scope>('changed'),
    [id, choose] = useState('')
  const { left, right } = useLayoutStore()
  const flip = (k: 'left' | 'right') => useLayoutStore.setState((s) => ({ ...s, [k]: !s[k] }))
  const analysis = useMemo(() => (plan ? assess(p, offline) : undefined), [plan, p, offline])
  const cost = budget(info.cloud?.charges ?? [], p.id, plan?.config.budget ?? null)
  const [page, tab] = useState(0)
  const start = (
    <div className="pr-line">
      <button onClick={beginNew}>{l(...ui55.production.uiNewProject)}</button>
      <button onClick={() => openProject()}>{l(...ui55.common.uiOpen)}</button>
      <button onClick={() => viewBackups()}>{l(...ui55.production.uiBackups)}</button>
      <span className="spacer" />
      <button onClick={() => openAI('models')}>{l(...ui55.production.uiModels)}</button>
    </div>
  )
  const notice = (
    <div role="status" className="pr-note">
      {v.msg}
    </div>
  )
  if (!plan || !analysis || wizard)
    return (
      <div className="pr pr-start" data-testid="production">
        {start}
        <Wizard
          plan={plan}
          cancel={() => show(false)}
          submit={(k, presets) =>
            attempt(async () => {
              await setup(k, presets)
              show(false)
            })
          }
        />
        {notice}
      </div>
    )
  const { stages, q, pending, skipped } = analysis,
    n = v.step,
    s = stages[n - 1],
    k = plan.config,
    rate = sequenceSettings(p).frameRate
  const preview = () => useWorkspaceStore.setState({ space: 'edit' })
  const run = (fn: () => unknown) => () => void attempt(fn)
  const check = () => write(snapshot(p, offline))
  const from = scope === 'chapter' ? b?.chapters : b?.scenes
  const selected = id || from?.[0]?.id || ''
  const opened = v.delivery
  const exp = () => {
    if (
      !q.blocked &&
      (!pending.some((x) => x !== 20) ||
        window.confirm(l(...ui55.production.uiOutstandingReviewsOpenExportForAn)))
    )
      go(20)
  }
  return (
    <div className="pr" data-testid="production">
      <div className="pr-bar">
        {start}
        <button title={l(...ui55.production.uiToggleStages)} onClick={() => flip('left')}>
          <PanelLeft size={15} />
        </button>
        <button onClick={() => show(true)}>{l(...ui55.common.uiWizard)}</button>
        <button
          data-testid="prod-run"
          className="pr-primary"
          disabled={v.busy}
          onClick={run(() => execute())}
        >
          <Play size={13} />
          {plan.state === 'Paused' ? l(...ui55.common.uiResume) : l(...ui55.production.uiRunPipeline)}
        </button>
        <button disabled={!v.busy && !v.writing} onClick={pause}>
          {l(...ui55.common.uiPause2)}
        </button>
        <button data-testid="prod-check" disabled={v.busy} onClick={run(check)}>
          {l(...ui55.production.uiValidate)}
        </button>
        <RhythmLink />
        <button onClick={preview}>{l(...ui55.common.uiPreview)}</button>
        <button disabled={v.busy} onClick={() => save()}>
          {l(...ui55.common.uiSave)}
        </button>
        <label>
          <input
            type="checkbox"
            data-testid="prod-auto-save"
            checked={v.autoSave}
            disabled={v.busy}
            onChange={(e) => set({ autoSave: e.target.checked })}
          />
          {l(...ui55.production.uiSaveAfterRun)}
        </label>
        <button disabled={q.blocked} onClick={exp}>
          {l(...ui55.common.uiExport)}
        </button>
        <button title={l(...ui55.production.uiToggleInspector)} onClick={() => flip('right')}>
          <PanelRight size={15} />
        </button>
      </div>
      <div className="pr-panels">
        {left && (
          <aside className="pr-list">
            <small>{l(...ui55.production.uiProductionPLAN)}</small>
            {stages.map((x) => (
              <button
                key={x.id}
                data-testid={'prod-stage-' + x.id}
                aria-pressed={n === x.id}
                title={
                  skipped.has(x.id) ? l(...ui55.production.uiNotRequired) : l(x.status, statusKo[x.status])
                }
                onClick={() => {
                  set({ step: x.id })
                  tab(x.id === 19 ? 1 : x.id === 20 ? 3 : 0)
                }}
              >
                <span>{String(x.id).padStart(2, '0')}</span>
                {label(x.id)}
                {x.status === 'Completed' ? (
                  <Check color="#42b883" size={15} />
                ) : (
                  <i data-status={x.status}>{skipped.has(x.id) ? '—' : '●'}</i>
                )}
              </button>
            ))}
          </aside>
        )}
        <div className="pr-main">
          <small>
            {p.name} · {k.language.toUpperCase()} ·{' '}
            {k.local ? l(...ui55.common.uiLocalOnly) : l(...ui55.production.uiAppPrivacySettings)}
          </small>
          <h2>{k.topic}</h2>
          <div className="pr-metrics">
            {[
              [
                l(...ui55.production.uiTimelineTarget),
                seconds(q.actual, rate).toFixed(1) + ' / ' + k.target + ' s'
              ],
              [l(...ui55.common.uiChapters), d?.chapters.length ?? 0],
              [l(...ui55.common.uiScenes), b?.scenes.length ?? 0],
              [l(...ui55.production.uiShots), b?.scenes.reduce((a, b) => a + b.shots.length, 0) ?? 0],
              [
                l(...ui55.production.uiStages),
                analysis.done.length + ' / ' + (analysis.done.length + pending.length)
              ]
            ].map(([x, y]) => (
              <div key={x}>
                <small>{x}</small>
                <strong>{y}</strong>
              </div>
            ))}
          </div>
          <progress value={analysis.progress} max={1} />
          <nav>
            {[
              l(...ui55.common.uiPlan),
              l(...ui55.common.uiQuality) + ' · ' + q.findings.length,
              l(...ui55.production.uiRebuild),
              l(...ui55.production.uiPackage),
              l(...ui55.production.uiActivity)
            ].map((x, i) => (
              <button
                key={i}
                data-testid={'prod-panel-' + i}
                aria-pressed={page === i}
                onClick={() => tab(i)}
              >
                {x}
              </button>
            ))}
          </nav>
          {page === 0 && (
            <>
              <div className="pr-line">
                <h3>
                  {n} · {label(n)}
                </h3>
                <span className="spacer" />
                <b>
                  {skipped.has(n) ? l(...ui55.production.uiNotRequired) : l(s.status, statusKo[s.status])}
                </b>
              </div>
              <p>
                {l(...ui55.production.uiInputs)} {s.inputs.length} · {l(...ui55.production.uiOutputs)}{' '}
                {s.outputs.length} · {s.elapsed} ms
              </p>
              <div className="pr-line">
                <button
                  data-testid="prod-open"
                  disabled={v.busy || (n === 20 && q.blocked)}
                  onClick={() => (n === 19 ? tab(1) : n === 20 ? exp() : go(n))}
                >
                  {l(...ui55.production.uiOpenEditor)}
                  <ChevronRight size={15} />
                </button>
                {n === 17 && !v.busy && (
                  <>
                    <CameraLink />
                    <GraphicLink />
                  </>
                )}
                {(n === 7 || n === 8) && (
                  <button
                    data-testid="prod-speech"
                    disabled={v.busy || d?.status !== 'approved'}
                    onClick={run(() => audio(n, n === 7 && k.mode === 'Automatic'))}
                  >
                    {n === 8
                      ? l(...ui55.production.uiRecognizeWithWhisperSmall)
                      : k.mode === 'Automatic'
                        ? l(...ui55.production.uiGenerateAndRecognizeLocally)
                        : l(...ui55.production.uiGenerateNarration)}
                  </button>
                )}
                {n === 5 && !d?.chapters.length && (
                  <button
                    data-testid="prod-script"
                    disabled={v.busy}
                    onClick={run(() => execute(undefined, '', true))}
                  >
                    {l(...ui55.production.uiGenerateLocalDraft)}
                  </button>
                )}
                {s.status === 'Waiting for Approval' && (
                  <button disabled={v.busy} onClick={run(() => write(approve(p, n, offline)))}>
                    {l(...ui55.production.uiApproveReviewedOutput)}
                  </button>
                )}
                <button disabled={n === 20} onClick={() => set({ step: n + 1 })}>
                  {l(...ui55.common.uiNext)}
                </button>
              </div>
              {n >= 2 && n <= 4 && <pre>{ai.research?.studies[0]?.queries}</pre>}
              {n >= 5 && n <= 8 && (
                <pre>
                  {q.lines
                    .slice(0, 8)
                    .map((x) => x.text)
                    .join('\n')}
                </pre>
              )}
              <div className="pr-block">
                <b>
                  {l(...ui55.production.uiApprovedVisualDuration)} · {q.approved} / {q.total} f
                </b>
                <progress value={q.approved} max={q.total || 1} />
                {q.breakdown.map((x, i) => (
                  <div className="pr-line" key={x.type}>
                    {l(x.type, ['영상', 'AI 이미지', '사진', '인포그래픽', '기술 도해', '제목'][i])}
                    <span className="spacer" />
                    {x.count} · {seconds(x.frames, rate).toFixed(1)} s
                  </div>
                ))}
              </div>
              {b && (
                <div className="pr-line">
                  <button disabled={v.busy} onClick={run(() => assemble('New Sequence'))}>
                    {l(...ui55.common.uiNewSequence)}
                  </button>
                  <button disabled={v.busy} onClick={run(() => assemble('Add Selection', '', true))}>
                    {l(...ui55.production.uiFillMissingShots)}
                  </button>
                  <button disabled={v.busy} onClick={run(() => assemble('Update Linked'))}>
                    {l(...ui55.production.uiUpdateLinked)}
                  </button>
                </div>
              )}
            </>
          )}
          {page === 1 && (
            <div className="pr-issues">
              <h3>
                {q.blocked
                  ? l(...ui55.production.uiExportBlocked)
                  : q.findings.length
                    ? l(...ui55.production.uiReviewBeforeDelivery)
                    : l(...ui55.production.uiContentChecksClear)}
              </h3>
              {q.findings.map((x) => (
                <button key={x.id} data-level={x.level} onClick={() => go(x.step, x.at)}>
                  <b>{label(x.step)}</b>
                  {x.message[Number(ko())]} · {x.count}
                  <ChevronRight size={14} />
                </button>
              ))}
              <p>{l(...ui55.production.uiCheckFontsDiskOutputNameAnd)}</p>
            </div>
          )}
          {page === 2 && (
            <>
              <label>
                {l(...ui55.production.uiRebuildScope)}
                <select
                  value={scope}
                  onChange={(e) => {
                    select(e.target.value as Scope)
                    choose('')
                  }}
                >
                  {scopes.map((x, i) => (
                    <option key={x} value={x}>
                      {l(
                        [
                          'Changed',
                          'Chapter',
                          'Scene',
                          'Missing',
                          'Failed',
                          'Timing',
                          'Timeline',
                          'Render range',
                          'Full review'
                        ][i],
                        [
                          '변경',
                          '챕터',
                          '장면',
                          '누락',
                          '실패',
                          '시간 재계산',
                          '타임라인',
                          '구간 출력',
                          '전체 검토'
                        ][i]
                      )}
                    </option>
                  ))}
                </select>
              </label>
              {['scene', 'chapter'].includes(scope) && (
                <select value={selected} onChange={(e) => choose(e.target.value)}>
                  {from?.map((x, i) => (
                    <option key={x.id} value={x.id}>
                      {i + 1} · {x.title}
                    </option>
                  ))}
                </select>
              )}
              <Rebuild key={scope + selected} scope={scope} selected={selected} />
              {scope === 'chapter' && (
                <button
                  disabled={!selected || v.busy}
                  onClick={run(() => assemble('Add Selection', selected, true))}
                >
                  {l(...ui55.production.uiPlaceMissingShotsInChapter)}
                </button>
              )}
            </>
          )}
          {page === 3 && (
            <>
              <h3>{l(...ui55.production.uiPackageAvailableFiles)}</h3>
              <div className="pr-grid">
                {groups.map((x, i) => (
                  <label key={x}>
                    {l(
                      x.replaceAll('_', ' '),
                      [
                        '프로젝트',
                        '대본',
                        '자막',
                        '스토리보드',
                        '문안',
                        '출처',
                        '보고서',
                        '로컬 원본',
                        '완성 영상'
                      ][i]
                    )}
                    <input
                      type="checkbox"
                      checked={v.include.includes(x)}
                      onChange={(e) =>
                        set({
                          include: e.target.checked ? [...v.include, x] : v.include.filter((y) => y !== x)
                        })
                      }
                    />
                  </label>
                ))}
              </div>
              <p>{l(...ui55.production.uiCopiesAreLocalMediaRequiresPermission)}</p>
              <button
                data-testid="prod-package"
                disabled={v.busy || !v.include.length}
                onClick={run(() => deliver('package'))}
              >
                {l(...ui55.production.uiChooseDestination)}
              </button>
              {opened?.folder && (
                <p data-testid="prod-delivered">
                  {opened.folder} · {opened.files} {l(...ui55.production.uiFiles)} · {opened.skipped}{' '}
                  {l(...ui55.production.uiExcluded)}
                </p>
              )}
            </>
          )}
          {page === 4 && (
            <>
              {plan.checkpoints.toReversed().map((c) => (
                <p key={c.id}>
                  {format55().dateTime(c.at)} · {label(c.step)} · {c.refs.length} · {c.output}
                </p>
              ))}
              {jobs.map((j) => (
                <p key={j.id}>
                  {j.name} · {j.percent ?? 0}% · {j.error}
                </p>
              ))}
            </>
          )}
          {notice}
        </div>
        {right && (
          <aside className="pr-inspector">
            <b>
              <ShieldCheck size={15} /> {l(...ui55.production.uiInspector)}
            </b>
            <h3>
              {l(...ui55.common.uiChecks)} · {q.findings.length}
            </h3>
            <p>
              {l(...ui55.production.uiMissingOrUnreviewed)} ·{' '}
              {q.findings.find((x) => x.code === 'shots')?.count ?? 0}
            </p>
            <button onClick={() => tab(1)}>{l(...ui55.production.uiReviewQuality)}</button>
            <h3>{l(...ui55.production.uiResources2)}</h3>
            <p>
              {l(...ui55.common.uiFreeRAM)} · {mb(opened?.ram ?? info.free)}
              <br />
              {l(...ui55.production.uiDisk)} · {mb(opened?.free)}
              <br />
              CPU · {info.cpu}
            </p>
            <button disabled={v.busy} onClick={run(() => deliver())}>
              {l(...ui55.production.uiRefresh)}
            </button>
            <h3>{l(...ui55.production.uiProjectCostsUSD)}</h3>
            <p>
              {l(...ui55.common.uiEstimated)} · {cost.items.length ? cost.estimate.toFixed(4) : '—'}
              <br />
              {l(...ui55.production.uiReserved)} · {cost.held.toFixed(4)}
              <br />
              {l(...ui55.production.uiUnsettled)} · {cost.unknown}
              <br />
              {l(...ui55.production.uiRemaining)} · {cost.available?.toFixed(4) ?? '—'}
            </p>
            <button onClick={() => openAI('budget')}>{l(...ui55.production.uiUsageLimits)}</button>
            <h3>{l(...ui55.production.uiPreferredModel)}</h3>
            {k.model || l(...ui55.production.uiTaskDefaults)}
            <p>
              {l(...ui55.production.uiTimeRemaining)} ·{' '}
              {jobs.find((j) => j.status === 'running' && j.eta)?.eta ?? '—'}
            </p>
          </aside>
        )}
      </div>
      <div className="pr-bottom">
        {v.busy ? l(...ui55.production.uiWorking) : l(...ui55.production.uiCheckpoints)} ·{' '}
        {v.writing ? done + ' / ' + total : plan.checkpoints.length}
        <span className="spacer" />
        {jobs
          .filter((j) => j.status === 'running')
          .map((j) => j.name + ' ' + j.percent + '%')
          .join(' · ')}
        <button onClick={() => openAI('history')}>{l(...ui55.production.uiJobHistory)}</button>
      </div>
    </div>
  )
}
function Rebuild({ scope, selected }: { scope: Scope; selected: string }) {
  const l = useLabel(),
    { project, offline } = useProjectStore(),
    busy = ui((s) => s.busy)
  const r = useMemo(() => rebuild(project, scope, selected, offline), [project, scope, selected, offline])
  return (
    <div className="pr-block">
      <p>
        {l(...ui55.production.uiAffectedScenes)} {r.scenes.length} · {l(...ui55.production.uiPreserved)}{' '}
        {r.preserve.length} · {l(...ui55.production.uiLocks)} {r.locks.length}
      </p>
      <p>{r.steps.map(label).join(' · ')}</p>
      <p>{l(...ui55.production.uiRefreshUnprotectedSceneTextInChanged)}</p>
      <button
        disabled={busy}
        onClick={() =>
          scope === 'timing'
            ? attempt(retime)
            : scope === 'timeline'
              ? go(15)
              : scope === 'range'
                ? go(20)
                : attempt(() => execute(scope, selected))
        }
      >
        {l(...ui55.production.uiContinue)}
      </button>
    </div>
  )
}
