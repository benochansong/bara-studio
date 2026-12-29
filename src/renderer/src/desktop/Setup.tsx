import { useEffect, useState } from 'react'
import {
  Check,
  ArrowRight,
  FolderOpen,
  MonitorPlay,
  Film,
  SlidersHorizontal,
  Layers,
  CheckCircle2,
  FilePlus2
} from 'lucide-react'
import { Logo } from '../components/common/UI'
import { Applications } from '../exchange/Panel'
import { api, beginNew, openProject, useFiles, closeProject } from '../features/projects'
import { usePreferencesStore as prefs, resetLayout } from '../stores/preferences'
import { useWorkspaceStore, openDialog, showError } from '../stores/editor'
import { applyRegion } from '../i18n/runtime'
import { useNative, useLabel } from '../components/engine/state'
import { openAI } from '../ai/state'
import type { ShellInfo } from '../../../shared/desktop'
import './setup.css'
const first = () => {
  try {
    return !localStorage.getItem('bara.preferences') && !localStorage.getItem('bara.welcome')
  } catch {
    return false
  }
}
export function Setup() {
  const t = useLabel(),
    { frameRate, defaultWidth, lang } = prefs(),
    { caps } = useNative()
  const [data, set] = useState<ShellInfo>(),
    [step, go] = useState(0)
  const location = useFiles((s) => s.location)
  const update = (ko: boolean) =>
    applyRegion({
      ...prefs.getState().region,
      applicationLanguage: ko ? 'ko-KR' : 'en-US',
      regionalFormat: ko ? 'ko-KR' : 'en-US'
    })
  useEffect(() => {
    const host = window.studio
    if (!host?.desktop) return
    let alive = true
    const launch = () => {
      set(undefined)
      void openProject({ op: 'launch' })
    }
    const off = host.onLaunch(launch)
    void host
      .desktop('ready')
      .then((info) => {
        if (!alive || !info) return
        if (info.help && !info.pending) return openDialog('docs')
        if (info.pending) return launch()
        if (info.recovery) {
          openDialog('recovery54')
          return
        }
        if (info.diagnostics || info.safe) {
          set(info)
          go(2)
          return
        }
        if (first()) {
          if (info.ko) update(true)
          set(info)
        }
      })
      .catch(() => showError('ipcError'))
    return () => {
      alive = false
      off()
    }
  }, [])
  if (!data) return null
  const finish = (fn?: () => unknown) => {
    try {
      localStorage.setItem('bara.welcome', '1')
    } catch {
      showError('storageError')
    }
    set(undefined)
    fn?.()
  }
  const headings = [
    t('Welcome', '시작하기'),
    t('Workspace', '작업 폴더'),
    t('Hardware', '하드웨어'),
    t('Video defaults', '영상 기본값'),
    t('AI & applications', 'AI와 앱 연결'),
    t('Ready to edit', '편집 시작')
  ]
  const icons = [MonitorPlay, FolderOpen, SlidersHorizontal, Film, Layers, CheckCircle2]
  const done = step === 5
  return (
    <div
      id="studio-setup"
      role="dialog"
      aria-modal="true"
      aria-label={headings[step]}
      data-testid="welcome58"
    >
      <section>
        <aside>
          <Logo />
          <small>{data.version}</small>
          <nav>
            {headings.map((name, i) => {
              const Icon = step > i ? Check : icons[i]
              return (
                <button key={i} aria-current={step === i} onClick={() => go(i)}>
                  <Icon size={16} />
                  {name}
                </button>
              )
            })}
          </nav>
        </aside>
        <main>
          <header>
            {data.safe ? t('Safe mode', '안전 모드') : 'BARA STUDIO'}　/　0{step + 1}
          </header>
          <h1>{headings[step]}</h1>
          <article>
            {step === 0 ? (
              <>
                <p>
                  {t(
                    'Edit video, sound, captions and 3D scenes on this PC. You can start without an account or an AI model.',
                    '이 PC에서 영상, 사운드, 자막과 3D 장면을 편집하세요. 계정이나 AI 모델 없이 시작할 수 있습니다.'
                  )}
                </p>
                <div className="startChoices">
                  {['English', '한국어'].map((s, i) => (
                    <button key={s} aria-pressed={lang === (i ? 'ko' : 'en')} onClick={() => update(i === 1)}>
                      {s}
                    </button>
                  ))}
                </div>
              </>
            ) : step === 1 ? (
              <>
                <h3>{t('New projects', '새 프로젝트')}</h3>
                <p>{location}</p>
                <button
                  onClick={async () => {
                    const r = await api({ op: 'browse' })
                    if (r.location) useFiles.setState({ location: r.location })
                  }}
                >
                  {t('Choose folder', '폴더 선택')}
                </button>
                <h3>{t('Exports', '영상 출력')}</h3>
                <p>{t('Choose the destination when exporting.', '내보낼 때 저장 위치를 선택하세요.')}</p>
                <h3>{t('Cache and recovery', '캐시 및 복구')}</h3>
                <p>
                  {data.cache}
                  <br />
                  {data.recoveryPath}
                </p>
              </>
            ) : step === 2 ? (
              <>
                <p>
                  {data.cpu} · {data.memory} GiB RAM
                  <br />
                  {data.gpu}
                  <br />
                  {t('Available space', '남은 공간')} · {data.disk ?? '—'} GiB
                </p>
                <h3>FFmpeg · {caps.ffmpeg?.version ?? caps.status}</h3>
                <p>
                  {t(
                    'Available encoders. Hardware is tested separately before use.',
                    '인코더 목록입니다. 하드웨어 사용 가능 여부는 별도로 검사합니다.'
                  )}
                </p>
                <p>{caps.encoders.filter((v) => /libx264|_amf|_nvenc|_qsv/.test(v)).join(' · ') || '—'}</p>
                <div className="startChoices">
                  <button
                    onClick={() =>
                      void window.studio?.desktop('report').catch(() => showError('storageError'))
                    }
                  >
                    {t('Save report', '진단 저장')}
                  </button>
                  <button onClick={() => finish(() => openDialog('recovery54'))}>
                    {t('Recovery', '복구 센터')}
                  </button>
                  {data.safe && (
                    <button onClick={() => resetLayout()}>{t('Reset layout', '배치 초기화')}</button>
                  )}
                </div>
              </>
            ) : step === 3 ? (
              <>
                <p>
                  {t(
                    'Defaults for new projects. Existing timelines keep their own settings.',
                    '새 프로젝트에 적용합니다. 기존 타임라인 설정은 유지됩니다.'
                  )}
                </p>
                <div className="startChoices">
                  {([1920, 2560, 3840] as const).map((w) => (
                    <button
                      key={w}
                      aria-pressed={defaultWidth === w}
                      onClick={() => prefs.setState({ defaultWidth: w })}
                    >
                      {w} × {(w * 9) / 16}
                    </button>
                  ))}
                </div>
                <div className="startChoices">
                  {([24, 30, 60] as const).map((n) => (
                    <button
                      key={n}
                      aria-pressed={frameRate === n}
                      onClick={() => prefs.setState({ frameRate: n })}
                    >
                      {n} fps
                    </button>
                  ))}
                </div>
              </>
            ) : step === 4 ? (
              <>
                <p>
                  {t(
                    'Ollama, ComfyUI and external providers are optional. No models download during setup.',
                    'Ollama, ComfyUI와 외부 서비스 연결은 선택 사항입니다. 설치 중 모델을 받지 않습니다.'
                  )}
                </p>
                <button onClick={() => finish(() => openAI('settings'))}>
                  {t('Finish and configure AI', '설정 완료 후 AI 연결')}
                </button>
                <Applications />
              </>
            ) : (
              <>
                <button onClick={() => finish(beginNew)}>
                  <FilePlus2 size={18} />
                  {t('Create project', '새 프로젝트')}
                </button>
                <button onClick={() => finish(() => openProject())}>
                  <FolderOpen size={18} />
                  {t('Open project', '프로젝트 열기')}
                </button>
                <button onClick={() => finish(() => closeProject(true))}>
                  {t('Open sample title', '예제 타이틀 열기')}
                </button>
              </>
            )}
          </article>
          <footer>
            <button data-testid="setup-skip" onClick={() => finish()}>
              {t('Skip setup', '건너뛰기')}
            </button>
            <span />
            {step > 0 && <button onClick={() => go(step - 1)}>{t('Back', '이전')}</button>}
            <button
              className="startNext"
              data-testid="setup-next"
              onClick={() =>
                done ? finish(() => useWorkspaceStore.setState({ space: 'home' })) : go(step + 1)
              }
            >
              {done ? t('Home', '홈') : t('Next', '다음')}
              <ArrowRight size={16} />
            </button>
          </footer>
        </main>
      </section>
    </div>
  )
}
