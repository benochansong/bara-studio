import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { useLabel } from '../components/engine/state'
import type { Sequence } from '../../../shared/project'
import {
  kinds,
  source,
  voiceModes,
  curves,
  type DuckingConfig as Config,
  type Role
} from '../../../shared/duck/model'
import { relations } from '../../../shared/duck/presets'
import { send } from '../audio/playback'
import { commit } from './state'
import { useSelectionStore } from '../stores/editor'
export const roleNames = ['내레이션', '대화', '중요 효과', '배경음악', '환경음', '효과음', '제외']
export const curveNames = [
  '선형',
  '부드럽게',
  '가속',
  '감속',
  '가속·감속',
  '지수',
  '로그',
  'S 곡선',
  '베지어',
  '사용자'
]
export const presetNames = [
  '유튜브 표준',
  '유튜브 내레이션',
  '유튜브 다큐멘터리',
  '유튜브 교육',
  '유튜브 쇼츠',
  '경제 뉴스',
  '금융 보고서',
  '기술 리뷰',
  '산업 정보',
  '순위 콘텐츠',
  '인터뷰',
  '팟캐스트',
  '강의',
  '단일 화자',
  '다중 화자',
  '영화 대화',
  '영화 액션',
  '감성 장면',
  '긴장 장면',
  '예고편',
  '게임 해설',
  '애니메이션',
  '여행 영상',
  '자연 다큐멘터리',
  '제품 리뷰',
  '방송 음성',
  '기업 발표',
  '온라인 강의',
  '더빙',
  '프리미엄 다큐멘터리'
]
type Props = {
  c: Config
  change: (c: Partial<Config>) => void
  seq: Sequence
  advanced: boolean
  fail: (e: unknown) => void
}
export function Controls({ c, change, advanced, seq, fail }: Props) {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    profiles = seq.autoProfiles ?? [],
    [name, set] = useState(''),
    [chosen, pick] = useState('')
  const selection = useSelectionStore((s) => s.clipIds)
  const current = profiles.find((p) => p.name === chosen)
  function save(autoProfiles: typeof profiles) {
    try {
      if (new Set(autoProfiles.map((p) => p.name)).size !== autoProfiles.length) throw Error('duplicate')
      commit({ ...seq, autoProfiles })
    } catch (e) {
      fail(e)
    }
  }
  function load(v: Config) {
    change({ ...v, roles: c.roles.map((r) => v.roles.find((a) => a.id === r.id) ?? r), overrides: [] })
  }
  const num = (key: keyof Config, ko: string, min: number, max: number, unit = 'ms', step = 1) => (
    <label key={key}>
      {l(key.replace(/([A-Z])/g, ' $1').replace(/ Ms$| Db$/, ''), ko)} {unit}
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={Number(c[key])}
        onChange={(e) => change({ [key]: +e.target.value })}
      />
    </label>
  )
  const db = (key: keyof Config, ko: string, a = 0, b = 40) => num(key, ko, a, b, 'dB', 0.5)
  const flag = (key: keyof Config, en: string, ko: string) => (
    <label key={key}>
      {l(en, ko)}
      <input type="checkbox" checked={!!c[key]} onChange={(e) => change({ [key]: e.target.checked })} />
    </label>
  )
  const menu = (key: keyof Config, en: string, ko: string, v: readonly string[], kr: string[]) => (
    <label>
      {l(en, ko)}
      <select value={String(c[key])} onChange={(e) => change({ [key]: e.target.value })}>
        {v.map((x, i) => (
          <option value={x} key={x}>
            {l(x, kr[i])}
          </option>
        ))}
      </select>
    </label>
  )
  function role(r: Role, v: Partial<Role>) {
    change({ roles: c.roles.map((a) => (a.id === r.id ? { ...r, ...v } : a)) })
  }
  return (
    <>
      <details open>
        <summary>{l(...ui55.duck.uiSourcesTargets)}</summary>
        {c.roles
          .filter((r) => r.id !== '@estimate')
          .map((r) => (
            <div data-route="" key={r.id}>
              <label>
                <span title={r.id}>
                  {seq.tracks.find((t) => t.id === r.id)?.name ??
                    seq.mixer?.buses.find((b) => b.id === r.id)?.name ??
                    r.id}
                </span>
                <select
                  aria-label={r.id}
                  value={r.kind}
                  onChange={(e) => {
                    const kind = e.target.value as Role['kind']
                    role(r, {
                      kind,
                      priority:
                        kind === 'ambient'
                          ? 4
                          : kind === 'important'
                            ? 2
                            : source({ ...r, kind, protect: false })
                              ? 1
                              : 3
                    })
                  }}
                >
                  {kinds.map((x, i) => (
                    <option key={x} value={x}>
                      {l(x, roleNames[i])}
                    </option>
                  ))}
                </select>
              </label>
              {advanced && (
                <>
                  <label>
                    {l(...ui55.common.uiPriority)}
                    <select value={r.priority} onChange={(e) => role(r, { priority: +e.target.value })}>
                      {[1, 2, 3, 4].map((i) => (
                        <option key={i}>{i}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {l(...ui55.duck.uiTrim)} dB
                    <input
                      type="number"
                      min={-40}
                      max={24}
                      value={r.trim}
                      onChange={(e) => role(r, { trim: +e.target.value })}
                    />
                  </label>
                  <label>
                    {l(...ui55.duck.uiProtect)}
                    <input
                      type="checkbox"
                      checked={r.protect}
                      onChange={() => role(r, { protect: !r.protect })}
                    />
                  </label>
                  {source(r) && (
                    <label>
                      {l(...ui55.duck.uiLevel)}
                      <input
                        type="checkbox"
                        checked={r.level}
                        onChange={() => role(r, { level: !r.level })}
                      />
                    </label>
                  )}
                </>
              )}
            </div>
          ))}
        {advanced && (
          <select
            disabled={!selection.length}
            value=""
            onChange={(e) => {
              const n = +e.target.value
              change({
                overrides: [
                  ...c.overrides.filter((a) => !selection.includes(a.id)),
                  ...selection.flatMap((id) =>
                    n === -1
                      ? []
                      : [
                          {
                            id,
                            kind: 'off' as const,
                            priority: n || 1,
                            level: false,
                            trim: 0,
                            protect: n === 0
                          }
                        ]
                  )
                ]
              })
            }}
          >
            <option value="" disabled>
              {l(...ui55.duck.uiSelectedClips)} · {selection.length}
            </option>
            {[-1, 0, 1, 2, 3, 4].map((i) => (
              <option key={i} value={i}>
                {i < 0
                  ? l(...ui55.common.uiReset)
                  : i
                    ? l(...ui55.duck.uiPriority) + i
                    : l(...ui55.duck.uiProtect)}
              </option>
            ))}
          </select>
        )}
      </details>
      <details open>
        <summary>{l(...ui55.duck.uiDucking)}</summary>
        {menu(
          'mode',
          'Mode',
          '방식',
          c.mode === 'converted'
            ? ['offline', 'external', 'internal', 'converted']
            : ['offline', 'external', 'internal'],
          ['사전 분석', '외부 사이드체인', '내부 사이드체인', '변환됨']
        )}
        {db('music', '음악')}
        {db('ambient', '환경음')}
        {db('effects', '효과음')}
        {db('maximumReductionDb', '최대 감소')}
        {num('attackMs', '어택', 1, 3000)}
        {num('holdMs', '유지', 0, 5000)}
        {num('releaseMs', '복원', 10, 10000)}
        {advanced && (
          <>
            {num('preRollMs', '선행', 0, 2000)}
            {num('postRollMs', '후행', 0, 3000)}
            {menu('curveType', 'Attack curve', '어택 곡선', curves, curveNames)}
            {menu('recoveryCurve', 'Release curve', '복원 곡선', curves, curveNames)}
            {num('delayMs', '복원 지연', 0, 5000)}
            {num('recovery', '부분 복원', 0, 100, '%')}
            {num('shortPauseMs', '짧은 휴지', 0, 5000)}
            {num('longPauseMs', '긴 휴지', 0, 20000)}
            {flag('sceneEnd', 'Fit release to end', '끝에서 복원')}
            {db('ambientFloor', '환경음 하한', -120, 0)}
            {num('ambientRelease', '환경음 복원', 0, 10000)}
            {c.mode === 'offline' && flag('wholeEffect', 'Reduce entire effect', '효과 전체 감소')}
          </>
        )}
      </details>
      <details open={advanced}>
        <summary>{l(...ui55.duck.uiSpeechDetection)}</summary>
        {menu(
          'detectionMode',
          'Detector',
          '검출기',
          ['adaptive', 'rms', 'energy', 'weighted', 'subtitle', 'combined', 'manual', 'timestamps'],
          ['자동 임계값', '실효값', '에너지', '주파수 가중', '자막 추정', '결합', '수동', '외부 타임스탬프']
        )}
        {db('thresholdDb', '임계값', -100, 0)}
        {num('sensitivity', '민감도', 0, 100, '%')}
        {advanced && (
          <>
            {flag('noiseFloor', 'Estimate noise', '잡음 추정')}
            {num('minimumSpeechMs', '최소 발화', 0, 5000)}
            {num('minimumSilenceMs', '최소 무음', 0, 10000)}
            {num('windowMs', '분석 창', 5, 200)}
            {num('hopMs', '분석 간격', 1, 100)}
            {num('smoothingMs', '평활화', 0, 500)}
            {db('hysteresisDb', '히스테리시스', 0, 30)}
            {flag('merge', 'Merge short pauses', '짧은 휴지 병합')}
            {flag('ignoreClicks', 'Ignore clicks', '짧은 잡음 제외')}
          </>
        )}
      </details>
      {advanced && (
        <>
          <details>
            <summary>{l(...ui55.duck.uiRoutingPriority)}</summary>
            {menu(
              'combine',
              'Combine',
              '합산',
              ['maximum', 'priority', 'weighted', 'custom'],
              ['최대값', '우선순위', '가중 합산', '가중 최대']
            )}
            {relations(c).map((a) => {
              const edit = (v: Partial<typeof a>) =>
                change({
                  links: [
                    ...c.links.filter((b) => b.source !== a.source || b.target !== a.target),
                    { ...a, ...v }
                  ]
                })
              return (
                <div key={a.source + '/' + a.target}>
                  <label>
                    {a.source} → {a.target} · dB
                    <input
                      type="number"
                      min={0}
                      max={40}
                      value={a.depth}
                      onChange={(e) => edit({ depth: +e.target.value })}
                    />
                  </label>
                  <label>
                    {l(...ui55.common.uiWeight)}
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={a.weight}
                      onChange={(e) => edit({ weight: +e.target.value })}
                    />
                    {a.weight}
                  </label>
                </div>
              )
            })}
            <button onClick={() => change({ links: [] })}>{l(...ui55.duck.uiResetLinks)}</button>
          </details>
          <details>
            <summary>{l(...ui55.duck.uiSidechainFilter)}</summary>
            {db('sideThreshold', '검출 임계값', -100, 0)}
            {num('ratio', '비율', 1, 100, ':1', 0.1)}
            {db('knee', '니')}
            {num('lookaheadMs', '미리 읽기', 0, 200)}
            {menu('detector', 'Level', '검출', ['rms', 'peak'], ['실효값', '피크'])}
            {menu(
              'detectionFilter',
              'Filter',
              '필터',
              ['off', 'voice', 'highPass', 'lowPass', 'bandPass', 'bell'],
              ['끄기', '음성', '고역 통과', '저역 통과', '대역 통과', '벨 EQ']
            )}
            {num('frequency', '주파수', 20, 20000, 'Hz')}
            {num('q', 'Q', 0.1, 20, '', 0.1)}
            {db('filterGain', '필터 이득', -24, 24)}
            <label>
              {l(...ui55.duck.uiSlope)}
              <select value={c.slope} onChange={(e) => change({ slope: +e.target.value as Config['slope'] })}>
                {[6, 12, 24, 48].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <button
              onClick={() =>
                change({ detectionFilter: 'off', q: 0.707, frequency: 1000, filterGain: 0, slope: 12 })
              }
            >
              {l(...ui55.duck.uiResetFilter)}
            </button>
          </details>
          <details>
            <summary>{l(...ui55.duck.uiSelectiveDucking)}</summary>
            {menu(
              'selective',
              'Band',
              '대역',
              ['full', 'voiceBand', 'dynamicEQ', 'multiBand', 'range'],
              ['전체', '음성', '다이내믹 EQ', '다중 대역', '사용자 범위']
            )}
            {num('low', '하한', 20, 18000, 'Hz')}
            {num('high', '상한', 30, 20000, 'Hz')}
            {num('center', '중심', 20, 20000, 'Hz')}
            {num('bandQ', '대역 Q', 0.1, 20, '', 0.1)}
          </details>
        </>
      )}
      <details>
        <summary>{l(...ui55.duck.uiVoiceLevelingFX)}</summary>
        {num('strength', '강도', 0, 100, '%')}
        {db('targetVoice', '목표 음성', -60, 0)}
        {db('boost', '최대 증폭', 0, 30)}
        {db('cut', '최대 감쇠')}
        {num('levelSmooth', '평활화', 1, 3000)}
        {num('segmentMs', '분석 구간', 100, 30000)}
        {num('preserve', '강약 유지', 0, 100, '%')}
        {flag('protectNoise', 'Noise protection', '잡음 보호')}
        {menu('enhancement', 'Voice FX', '음성 효과', voiceModes, [
          '끄기',
          '자연스럽게',
          '명료하게',
          '따뜻하게',
          '다큐멘터리',
          '교육',
          '팟캐스트',
          '방송',
          '부드럽게',
          '강하게',
          '사용자'
        ])}
        {c.enhancement !== 'Off' && (
          <>
            {['HPF', 'EQ', 'Compressor', 'Gate', 'De-esser', 'Denoise', 'Limiter'].map((x, i) => (
              <label key={x}>
                {l(x, ['고역 통과', '이퀄라이저', '압축', '게이트', '치찰음 감소', '잡음 감소', '리미터'][i])}
                <input
                  type="range"
                  value={c.wet[i]}
                  onChange={(e) => change({ wet: c.wet.map((v, j) => (i === j ? +e.target.value : v)) })}
                />
                {c.wet[i]}%
              </label>
            ))}
            {db('output', '출력', -24, 24)}
          </>
        )}
      </details>
      <details>
        <summary>{l(...ui55.duck.uiLoudness)}</summary>
        {flag('match', 'Match master', '마스터 정합')}
        {num('target', '목표', -60, 0, 'LUFS', 0.5)}
        {[-14, -16, -18, -20, -23].map((t) => (
          <button key={t} onClick={() => change({ target: t })}>
            {t}
          </button>
        ))}
        {flag('protectPeak', 'Protect true peak', '트루 피크 보호')}
        {db('ceiling', '상한', -20, 0)}
        {flag('limit', 'Master limiter', '마스터 리미터')}
      </details>
      <details>
        <summary>{l(...ui55.duck.uiProfiles)}</summary>
        <select
          value={chosen}
          onChange={(e) => {
            const id = e.target.value
            pick(id)
            set(id)
            const x = profiles.find((p) => p.name === id)
            if (x) load(x.config)
          }}
        >
          <option value="">{l(...ui55.duck.uiNewProfile)}</option>
          {profiles.map((p) => (
            <option key={p.name} value={p.name}>
              {p.primary ? '✓ ' : ''}
              {p.favorite ? '★ ' : ''}
              {p.name}
            </option>
          ))}
        </select>
        <input
          placeholder={l(...ui55.duck.uiProfileName)}
          maxLength={100}
          value={name}
          onChange={(e) => set(e.target.value)}
        />
        <button
          disabled={!name.trim()}
          onClick={() => {
            save([
              ...profiles.filter((p) => p.name !== name),
              {
                name,
                config: c,
                favorite: current?.favorite ?? false,
                primary: name === chosen && !!current?.primary
              }
            ])
            pick(name)
          }}
        >
          {l(...ui55.duck.uiSaveCopyUpdate)}
        </button>
        {current && (
          <>
            <button
              disabled={!name.trim()}
              onClick={() => {
                save(profiles.map((p) => (p === current ? { ...p, name } : p)))
                pick(name)
              }}
            >
              {l(...ui55.common.uiRename)}
            </button>
            <button
              aria-label={uiText55('aStar')}
              onClick={() => save(profiles.map((p) => (p === current ? { ...p, favorite: !p.favorite } : p)))}
            >
              ★
            </button>
            <button onClick={() => save(profiles.map((p) => ({ ...p, primary: p === current })))}>
              {l(...ui55.duck.uiDefault)}
            </button>
            <button
              onClick={() => {
                save(profiles.filter((p) => p !== current))
                pick('')
              }}
            >
              {l(...ui55.common.uiDelete)}
            </button>
          </>
        )}
        <button
          onClick={async () => {
            const r = await send({ op: 'autoProfile' })
            if (r.autoProfile) {
              load(r.autoProfile.config)
              set(r.autoProfile.name)
            }
            if (r.error) fail(r.error)
          }}
        >
          {l(...ui55.common.uiImport)}
        </button>
        <button
          onClick={async () => {
            const r = await send({
              op: 'autoProfile',
              value: { name: name || c.id, config: c, primary: false, favorite: false }
            })
            if (r.error) fail(r.error)
          }}
        >
          {l(...ui55.common.uiExport)}
        </button>
      </details>
    </>
  )
}
