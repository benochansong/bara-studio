import { format as format55 } from '../i18n/runtime'
import { useCallback, useEffect, useState } from 'react'
import type { Action, Snapshot, Check } from '../../../shared/qa/model'
import './dashboard.css'
export function Dashboard({ ko }: { ko: boolean }) {
  const [s, set] = useState<Snapshot>(),
    [pending, wait] = useState<Action>(),
    [msg, notify] = useState('')
  const t = (en: string, k: string) => (ko ? k : en)
  const states: Record<Check, string> = {
    ready: t('Ready', '사용 가능'),
    limited: t('Limited', '일부 제한'),
    setup: t('Setup required', '설정 필요'),
    unavailable: t('Unavailable', '사용 불가'),
    error: t('Error', '오류'),
    unknown: t('Not tested', '미검증')
  }
  const labels: Record<Action, string> = {
    environment: t('Check environment', '환경 확인'),
    detect: t('Check FFmpeg', 'FFmpeg 확인'),
    hardware: t('Test encoders', '인코더 검사'),
    models: t('Check local models', '로컬 모델 확인'),
    import: t('Test media import', '가져오기 검사'),
    render: t('Test rendering', '렌더링 검사'),
    save: t('Export report', '보고서 저장')
  }
  const check = useCallback(
    async (op: Action) => {
      wait(op)
      notify('')
      try {
        const result = await window.studio!.qa({ op, ko })
        if (result.snapshot) set(result.snapshot)
        if (result.error)
          notify(
            result.error === 'busy'
              ? ko
                ? '작업 완료 후 재시도하세요.'
                : 'Busy. Retry after the current job finishes.'
              : ko
                ? '진단 실패'
                : 'Check failed'
          )
        if (result.saved) notify(ko ? '진단 보고서를 저장했습니다.' : 'Report saved.')
      } catch {
        notify(ko ? '진단에 연결할 수 없습니다.' : 'Diagnostics unavailable.')
      } finally {
        wait(undefined)
      }
    },
    [ko]
  )
  useEffect(() => {
    void check('environment')
  }, [check])
  const testing = s?.hardware.test === 'running'
  useEffect(() => {
    if (testing && !pending) {
      const id = setTimeout(() => void check('environment'), 1500)
      return () => clearTimeout(id)
    }
    return
  }, [testing, pending, s, check])
  const status = (value: Check) => <strong data-state={value}>{states[value]}</strong>
  const time = (at: string) => format55().dateTime(at, 'time')
  const issue =
    s &&
    ([s.engine, s.media, s.audio, s.pipeline, s.render].some((x) =>
      ['error', 'setup', 'limited', 'unavailable'].includes(x)
    ) ||
      !s.fonts.length ||
      s.free === null ||
      s.free < 1024)
  return (
    <section className="qa-dash" data-testid="qa">
      <div className="qa-controls">
        {(Object.keys(labels) as Action[]).map((key) => (
          <button key={key} disabled={!!pending || testing} onClick={() => void check(key)}>
            {labels[key]}
            {pending === key ? ' …' : ''}
          </button>
        ))}
      </div>
      <div role="status">
        {msg ||
          (testing
            ? t('Testing encoders…', '인코더 검사 중…')
            : t(
                'Environment includes fonts and temporary storage. Tests use local samples.',
                '환경 확인에 글꼴과 임시 저장 공간이 포함됩니다. 검사는 로컬 샘플을 사용합니다.'
              ))}
      </div>
      {s && (
        <>
          <h4>
            BARA STUDIO · {s.version} · {time(s.at)}
          </h4>
          <dl>
            <dt>{t('Running build', '실행 빌드')}</dt>
            <dd>
              {s.mode === 'dev'
                ? t('Development', '개발')
                : s.mode === 'built'
                  ? t('Built app', '빌드 앱')
                  : t('Packaged', '패키지')}
            </dd>
            <dt>OS</dt>
            <dd>{s.platform}</dd>
            <dt>CPU</dt>
            <dd>{s.cpu}</dd>
            <dt>GPU</dt>
            <dd>{s.gpu || states.unknown}</dd>
            <dt>{t('Free RAM', '가용 메모리')}</dt>
            <dd>{s.ram} MiB</dd>
            <dt>{t('Temp storage', '임시 저장 공간')}</dt>
            <dd>{s.free === null ? states.unknown : s.free + ' MiB'}</dd>
            <dt>{t('Detected fonts', '확인된 글꼴')}</dt>
            <dd>{s.fonts.join(', ') || states.unavailable}</dd>
            <dt>FFmpeg</dt>
            <dd>{s.ff || states.setup}</dd>
            <dt>FFprobe</dt>
            <dd>{s.probe || states.setup}</dd>
            <dt>{t('Compiled codecs', '빌드 코덱')}</dt>
            <dd>{s.codecs.join(', ') || states.unknown}</dd>
            <dt>{t('Runtime tests', '실행 검사')}</dt>
            <dd>
              {Object.entries(s.hardware).map(([k, v]) => (
                <div key={k}>
                  {k} ·{' '}
                  {v === 'supported'
                    ? states.ready
                    : v === 'untested' || v === 'running'
                      ? states.unknown
                      : v === 'failed'
                        ? states.error
                        : states.unavailable}
                </div>
              ))}
              {!Object.keys(s.hardware).length && states.unknown}
            </dd>
            <dt>{t('Local AI', '로컬 AI')}</dt>
            <dd>
              {s.providers.map((p) => (
                <div key={p.name}>
                  {p.name} ·{' '}
                  {p.state === 'connected'
                    ? p.models.join(', ') || states.limited
                    : p.state === 'error'
                      ? states.error
                      : p.state === 'offline' || p.state === 'unimplemented'
                        ? states.unavailable
                        : states.setup}
                </div>
              ))}
              {!s.providers.length && states.unknown}
            </dd>
          </dl>
          <h4>{t('Session checks', '이번 실행의 검사 결과')}</h4>
          <dl>
            <dt>{t('Media engine', '미디어 엔진')}</dt>
            <dd>{status(s.engine)}</dd>
            <dt>{t('Media import', '미디어 가져오기')}</dt>
            <dd>{status(s.media)}</dd>
            <dt>{t('Audio decode', '오디오 디코딩')}</dt>
            <dd>{status(s.audio)}</dd>
            <dt>{t('AV encoding', '영상 인코딩')}</dt>
            <dd>{status(s.render)}</dd>
            <dt>{t('Production export', '제작 출력')}</dt>
            <dd>{status(s.pipeline)}</dd>
            <dt>{t('Last file test', '최근 파일 검사')}</dt>
            <dd data-testid="qa-test">
              {s.lastTest ? (
                <>
                  {time(s.lastTest.at)} {labels[s.lastTest.action]} · {status(s.lastTest.state)}
                </>
              ) : (
                states.unknown
              )}
            </dd>
            <dt>{t('Last export', '최근 출력')}</dt>
            <dd>
              {s.lastExport ? (
                <>
                  {time(s.lastExport.at)} · {status(s.lastExport.state)}
                </>
              ) : (
                states.unknown
              )}
            </dd>
            <dt>{t('Known issues', '알려진 문제')}</dt>
            <dd>
              {issue
                ? t('Review check results and free space.', '검사 결과와 여유 공간을 확인하세요.')
                : t('Only tested items are assessed.', '검사한 항목만 판정합니다.')}
            </dd>
          </dl>
        </>
      )}
    </section>
  )
}
