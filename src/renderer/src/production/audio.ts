import { digest } from '../../../shared/duck/model'
import { active } from '../../../shared/project'
import { narrate } from '../../../shared/script/files'
import { sendScript } from '../../../shared/script/bridge'
import { defaults } from '../../../shared/korean/model'
import { applyPronunciationPlan, createPronunciationPlan } from '../../../shared/korean/plan'
import { changed, request, timing } from '../../../shared/tts/script'
import { createNarrationPlan, applyNarrationPlan } from '../../../shared/tts/plan'
import { send, useJob, generateNarrationAssets, write as preserve } from '../tts/jobs'
import { run, inspect, payload } from '../speech/jobs'
import { balanced } from '../../../shared/speech/model'
import { snapshot } from '../../../shared/production/pipeline'
import { timingPlan } from '../../../shared/production/timing'
import { ko } from '../components/engine/state'
import { save } from '../features/projects'
import { set, store, t, ui, write } from './run'

export function retime() {
  const { project: p, offline } = store(),
    b = p.ai?.storyboard
  if (!b) throw Error('empty')
  const next = timingPlan(p, b)
  if (next.conflicts.length) throw Error('locked')
  if (next.estimated) throw Error('review')
  const offsets = next.changes.filter((c) => c.delta)
  if (
    !window.confirm(
      t(
        'Retiming the storyboard only. Review linked clips afterwards. Changed scenes',
        '스토리보드 시간만 수정합니다. 적용 후 연결 클립을 검토하세요. 변경 장면'
      ) +
        ' · ' +
        offsets.length +
        ' / ' +
        b.scenes.length +
        ' · ' +
        (next.board.total - b.total) +
        ' f'
    )
  )
    return
  write(snapshot({ ...p, ai: { ...p.ai!, storyboard: next.board } }, offline, 'timing'))
}
export async function audio(step: 7 | 8, both = false) {
  const { project: p, history } = store(),
    s = active(p),
    d = p.ai?.writer?.draft
  let key = digest([d])
  const current = () => {
    const x = store()
    if (
      x.history.sessionId !== history.sessionId ||
      x.project.activeSequenceId !== s.id ||
      digest([x.project.ai?.writer?.draft]) !== key
    )
      throw Error('stale')
    return x.project
  }
  if (!d || d.status !== 'approved' || p.ai?.production?.sequence !== s.id) throw Error('review')
  const start = Date.now()
  if (step === 7) {
    if (useJob.getState().busy) throw Error('busy')
    const source = narrate(d)
    if (s.narration && (s.narration.original !== source || s.narration.pendingSplit)) throw Error('review')
    let draft = s.narration
    if (!draft) {
      const voice = (await send({ op: 'localVoices' })).voices?.find(
        (v) => v.provider === 'windows' && v.locale.startsWith(d.settings.language)
      )
      if (!voice) throw Error('language')
      draft = sendScript(source, undefined, voice)
      if (d.settings.language === 'ko') {
        const plan = createPronunciationPlan(p.id, draft, defaults())
        if (plan.conflicts.length) throw Error('pronunciation')
        draft = applyPronunciationPlan(p.id, draft, plan)
      }
    }
    const rows = draft.segments.filter((x) => changed(draft!, x))
    if (
      rows.some(
        (x) => request(draft!, x).settings.provider === 'azure' || x.locked || x.takes.some((v) => v.locked)
      )
    )
      throw Error('locked')
    if (rows.length) {
      if (
        !window.confirm(
          t('Synthesize locally. Sentences', '로컬 음성을 생성합니다. 문장 수') + ' · ' + rows.length
        )
      )
        return
      set({ running: 7 })
      const latest = current()
      if (digest([active(latest).narration]) !== digest([s.narration])) throw Error('stale')
      if (!s.narration) preserve(latest, draft)
      const live = current()
      await generateNarrationAssets(live, active(live).narration!, rows, false, ko())
      if (ui.getState().paused || useJob.getState().failed || useJob.getState().cancel) {
        write(
          snapshot(
            current(),
            store().offline,
            'tts',
            null,
            { steps: [7], start, error: ui.getState().paused ? undefined : 'voice' },
            ui.getState().paused ? 'Paused' : 'Review'
          )
        )
        if (ui.getState().autoSave && store().path) await save()
        if (!ui.getState().paused) throw Error('voice')
        return
      }
    }
    const after = current(),
      seq = active(after),
      voice = seq.narration!
    if (!voice || voice.segments.some((x) => changed(voice, x))) throw Error('review')
    const track = seq.tracks.find((t) => t.id === 'A1')
    if (!track || track.locked || track.clips.length || seq.captions?.tracks.some((x) => x.cues.length))
      throw Error('locked')
    const length = timing(voice).at(-1)!.end / 48000
    if (
      !window.confirm(
        length.toFixed(2) +
          ' s · ' +
          t(
            'Insert narration and original captions on an empty timeline?',
            '비어 있는 A1과 자막 트랙에 음성과 원문 자막을 배치할까요?'
          )
      )
    )
      return
    const q = createNarrationPlan(after, voice, {
      origin: 0,
      strategy: 'A1',
      captions: 'original',
      duck: false
    })
    const placed = applyNarrationPlan(after, q)
    write(snapshot(placed, store().offline, 'tts', null, { steps: [7], start }))
    // Placement attaches clip and cue IDs to the approved sentences.
    key = digest([placed.ai?.writer?.draft])
    if (ui.getState().autoSave && store().path) await save()
    set({ step: 8 })
  }
  if ((step === 8 || both) && !ui.getState().paused) {
    const x = current()
    if (active(x).transcript) throw Error('locked')
    set({ running: 8 })
    await inspect()
    const live = current()
    if (
      digest([active(live).narration, active(live).transcript]) !==
      digest([active(x).narration, active(x).transcript])
    )
      throw Error('stale')
    await run(payload(live, 'narration', 'A1', { ...balanced, language: d.settings.language }, false))
    write(snapshot(current(), store().offline, 'whisper', null, { steps: [8], start }))
    if (ui.getState().autoSave && store().path) await save()
    set({ step: 8 })
  }
}
