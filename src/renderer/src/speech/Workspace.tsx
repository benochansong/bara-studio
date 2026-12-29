import { ui55 } from '../i18n/labels'
import { useEffect, useState } from 'react'
import { active } from '../../../shared/project'
import { revision } from '../../../shared/speech/transcript'
import { useProjectStore } from '../stores/editor'
import { useLabel } from '../components/engine/state'
import { Monitor } from '../components/preview/Monitor'
import { Timeline } from '../subtitles/Timeline'
import { Editor } from './Editor'
import { Settings } from './Settings'
import { Generate, Export } from './Output'
import { useSpeech, set, inspect, attempt, cancelJob } from './jobs'
import './speech.css'
const messages: Record<string, [string, string]> = {
  python: [
    'Set up Python 3.12 in .tools/speech/runtime.',
    '프로젝트의 .tools/speech/runtime에 Python 3.12를 설치하세요.'
  ],
  dependency: [
    'Install python/speech/requirements.txt.',
    'python/speech/requirements.txt의 패키지를 설치하세요.'
  ],
  model: ['Register or verify the model files.', '모델을 등록하거나 파일을 검사하세요.'],
  engine: ['Check FFmpeg and FFprobe.', 'FFmpeg와 FFprobe를 확인하세요.'],
  device: ['Try CPU and int8, or a smaller model.', 'CPU와 int8 또는 작은 모델로 다시 시도하세요.'],
  memory: ['Close other tasks or use a smaller model.', '다른 작업을 닫거나 작은 모델을 선택하세요.'],
  storage: ['Make more disk space and resume.', '디스크 공간 확보 후 재개하세요.'],
  audio: [
    'No usable audio. Check the track, mute and linked clips.',
    '분석 가능한 오디오가 없습니다. 트랙, 음소거, 연결 클립을 확인하세요.'
  ],
  silence: [
    'No speech recognized. Check the range or VAD.',
    '발화를 인식하지 못했습니다. 범위나 발화 감지를 확인하세요.'
  ],
  stale: [
    'Source or settings changed. Recalculate or transcribe again.',
    '소스나 설정이 변경됐습니다. 재계산하거나 다시 인식하세요.'
  ],
  locked: ['Unlock the target first.', '대상 잠금을 먼저 해제하세요.'],
  range: ['Set in and out points or choose a shorter range.', '시작·종료 지점을 설정하거나 범위를 줄이세요.'],
  cancel: ['Cancelled. Finished chunks are retained.', '취소했습니다. 완료된 구간은 유지됩니다.'],
  timing: ['Check the duration and overlapping times.', '길이와 겹치는 시간을 확인하세요.'],
  words: [
    'Restore recognized words to split here.',
    '분할할 단어가 부족하거나 편집되었습니다. 원문을 확인하세요.'
  ],
  completed: ['Transcript ready', '인식 완료'],
  verified: ['Model verified', '모델 검사 완료'],
  applied: ['Subtitles applied', '자막 적용 완료'],
  saved: ['Saved', '저장 완료'],
  worker: [
    'Worker stopped. Check the model and retry.',
    '인식 작업이 중단됐습니다. 모델 확인 후 재시도하세요.'
  ],
  preparing: ['Preparing', '준비'],
  queued: ['Queued', '대기'],
  download: ['Downloading', '다운로드'],
  extracting: ['Extracting audio', '오디오 추출'],
  loading: ['Loading model', '모델 로드'],
  detecting: ['Detecting language', '언어 감지'],
  transcribing: ['Transcribing', '인식 중'],
  wordsStage: ['Word processing', '단어 처리']
}
import { AIWorkspace } from '../ai/Workspace'
import { SyncWorkspace } from '../sync/Workspace'
export function SpeechWorkspace() {
  const tab = useSpeech((s) => s.tab)
  if (tab === 'ai') return <AIWorkspace />
  const show = tab === 'sync'
  return show ? <SyncWorkspace /> : <RecognitionWorkspace />
}
function RecognitionWorkspace() {
  const l = useLabel(),
    p = useProjectStore((s) => s.project),
    seq = active(p),
    t = seq.transcript,
    { info, tab, token, progress: a, notice, error, kind } = useSpeech()
  const [ids, pick] = useState<string[]>([]),
    [width, resize] = useState(34)
  useEffect(() => {
    if (!info.models) void attempt(inspect)
  }, [])
  const message = (id: string) =>
    messages[id] ? l(...messages[id]) : l(...ui55.speech.uiCheckTheInputAndRetry) + ' · ' + id.slice(0, 42)
  const issue = error || info.error || (t && revision(p, t.source) !== t.sourceRevision ? 'stale' : '')
  const metrics = t?.metrics
  return (
    <div
      className="asr"
      data-testid="asr"
      style={{ gridTemplateColumns: 'minmax(208px,19%) minmax(275px,1fr) minmax(322px,' + width + '%)' }}
    >
      <Settings part={ids.at(-1) ?? t?.segments[0]?.id} key={seq.id + kind + (t?.id ?? '')} />
      <section className="asr-view">
        <Monitor />
      </section>
      <section className="asr-side asr-right">
        <div className="asr-tabs">
          <button data-testid="open-ai" onClick={() => set({ tab: 'ai' })}>
            {l(...ui55.common.uiAiWorkspace)}
          </button>
          {(['transcript', 'captions', 'verify', 'export', 'sync'] as const).map((k, i) => (
            <button
              key={k}
              data-testid={'speech-' + k}
              aria-pressed={k === tab}
              onClick={() => set({ tab: k, error: '', notice: '' })}
            >
              {
                l(
                  'Transcript|Subtitles|Verify|Export|Auto Sync',
                  '인식문|자동 자막|대본 검토|내보내기|자동 동기화'
                ).split('|')[i]
              }
            </button>
          ))}
        </div>
        {!t ? (
          <div className="asr-empty">
            <b>Whisper</b>
            <p>{l(...ui55.speech.uiChooseAnAudioSourceAndStart)}</p>
            <small>{l(...ui55.speech.uiAudioStaysOnThisComputer)}</small>
          </div>
        ) : (
          <>
            <small>
              {t.options.model} · {t.language}{' '}
              {t.probability == null ? '' : (t.probability * 100).toFixed(1) + '%'} · {t.segments.length}{' '}
              {l(...ui55.speech.uiSegments)} · {metrics?.device} {metrics?.precision} ·{' '}
              {metrics?.wall?.toFixed(1) ?? metrics?.seconds.toFixed(1)} s · {l(...ui55.common.uiCache)}{' '}
              {metrics?.hits}/{metrics?.total}
            </small>
            {tab === 'captions' ? (
              <Generate key={t.id} t={t} p={p} />
            ) : tab === 'export' ? (
              <Export t={t} p={p} ids={ids} />
            ) : (
              <Editor key={t.id} t={t} p={p} selected={ids} pick={pick} />
            )}
          </>
        )}
      </section>
      <Timeline />
      <div className="asr-bar" role="status">
        {token && a ? (
          <>
            <span>
              {message(a.stage === 'words' ? 'wordsStage' : a.stage)} · {a.device}{' '}
              {a.total ? a.index + '/' + a.total : ''}
            </span>
            <progress value={a.done} max={a.duration || 1} />
            <span>
              {a.done.toFixed(1)} / {a.duration.toFixed(1)} {a.stage === 'download' ? 'B' : 's'} ·{' '}
              {Math.ceil(a.elapsed)} s · {l(...ui55.speech.uiRemaining)}{' '}
              {a.done > 0 ? Math.round(((a.duration - a.done) * a.elapsed) / a.done) + ' s' : '…'}
            </span>
            <button onClick={cancelJob}>{l(...ui55.common.uiCancel)}</button>
          </>
        ) : (
          <span className={issue ? 'warn' : ''}>
            {issue ? message(issue) : notice ? message(notice) : l(...ui55.speech.uiLocalRecognitionOffline)}
          </span>
        )}
        <label>
          {l(...ui55.speech.uiPanelWidth)}{' '}
          <input type="range" min="28" max="47" value={width} onChange={(e) => resize(+e.target.value)} />
        </label>
      </div>
    </div>
  )
}
