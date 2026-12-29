import { ui55 } from '../i18n/labels'
import { localReason, korean } from './labels'
import { useState, useMemo } from 'react'
import { active, contentLength, sequenceSettings } from '../../../shared/project'
import { roles } from '../../../shared/audio/model'
import { generatedNames, styles } from '../../../shared/library/labels'
import { settings } from '../../../shared/library/generator'
import { nameOf, waves, seconds, type Item, type Recipe } from '../../../shared/library/model'
import { Layers } from './Layers'
import { eventKey, events, sceneText, recommend } from '../../../shared/library/recommend'
import { strategies } from '../../../shared/library/loops'
import { operations, targets, type Options } from '../../../shared/library/plan'
import { useLabel } from '../components/engine/state'
import { useProjectStore } from '../stores/editor'
import { program } from '../preview/transport'
import { usePanel } from './panel'
import { apply, call, cancel, options, patch, stage, useSounds, select } from './state'
import { listen, stop } from './player'
import { Num, Check, Pick, duration } from './Fields'
export function Generator({ a }: { a?: Item }) {
  const l = useLabel(),
    [r, set] = useState<Recipe>(() => a?.recipe ?? settings(0))
  const bank = (from: number, to: number) =>
    void call({ op: 'generate', recipes: Array.from({ length: to - from }, (_, i) => settings(from + i)) })
  const put = (v: Partial<Recipe>) => set({ ...r, ...v })
  const music = r.index >= 80
  const fields: [keyof Recipe, string, number?, number?, number?][] = [
    ['duration', '길이 · 초', 0.03, 180],
    ['seed', '시드', 0, 2147483647, 1],
    ['volume', '음량'],
    ['width', '스테레오 폭'],
    ['start', '시작 Hz', 10, 20000],
    ['end', '종료 Hz', 10, 20000],
    ['attack', '어택', 0, 180],
    ['decay', '감쇠', 0, 180],
    ['sustain', '지속'],
    ['release', '릴리스', 0, 180],
    ['filter', '필터 Hz', 20, 22000],
    ['resonance', '공명']
  ]
  if (r.index >= 60) fields.push(['density', '밀도'], ['movement', '움직임'], ['intensity', '강도'])
  if (music)
    fields.push(
      ['tempo', 'BPM', 30, 240],
      ['drums', '드럼', 0, 4, 1],
      ['bass', '베이스', 0, 4, 1],
      ['chords', '코드', 0, 4, 1],
      ['pad', '패드'],
      ['melody', '멜로디'],
      ['intro', '도입부', 0, 180],
      ['outro', '마무리', 0, 180]
    )
  return (
    <>
      <h4>{l(...ui55.library.uiLocalSoundGenerator)}</h4>
      <p>{l(...ui55.library.ui48KHzStereoWAVChooseA)}</p>
      <div className="sl-buttons">
        {[
          [0, 60],
          [60, 80],
          [80, 90],
          [0, 90]
        ].map(([from, to], i) => (
          <button key={i} onClick={() => bank(from, to)}>
            {l(['FX', 'Ambient', 'Music', 'All'][i], ['효과음', '환경음', '음악', '전체'][i])} {to - from}
          </button>
        ))}
      </div>
      <Pick
        label={l(...ui55.common.uiPreset)}
        list={generatedNames}
        value={generatedNames[r.index]}
        change={(v) => set(settings(generatedNames.indexOf(v)))}
      />
      <Pick label={l(...ui55.library.uiWave)} list={waves} value={r.wave} change={(wave) => put({ wave })} />
      <div className="sl-fields">
        {fields.map(([key, ko, min = 0, max = 1, step = 0.01]) => (
          <Num
            key={key}
            label={l(key, ko)}
            value={Number((r[key] as number).toFixed(4))}
            min={min}
            max={max}
            step={step}
            change={(v) => put({ [key]: v })}
          />
        ))}
        {music && (
          <Check value={r.minor} label={l(...ui55.library.uiMinor)} change={(minor) => put({ minor })} />
        )}
        <Check label={l(...ui55.library.uiLoopRegion)} value={r.loop} change={(loop) => put({ loop })} />
      </div>
      <div className="sl-buttons">
        <button
          data-testid="sl-create"
          className="primary"
          onClick={() =>
            void call({ op: 'generate', recipes: [r] }).then((v) => {
              if (v.selected?.length) patch({ tab: 'Info', category: 'Generated' })
            })
          }
        >
          {l(...ui55.library.uiGenerateWAV)}
        </button>
        <button onClick={() => set(settings(r.index))}>{l(...ui55.common.uiReset)}</button>
      </div>
    </>
  )
}
export function Design({ a, rows }: { a?: Item; rows: Item[] }) {
  const l = useLabel(),
    o = useSounds((s) => s.cfg),
    prefs = useSounds((s) => s.db.prefs),
    selected = useSounds((s) => s.selected),
    p = useProjectStore((s) => s.project)
  const [scope, setScope] = useState(false)
  const seq = active(p),
    audio = seq.tracks.filter((t) => t.kind === 'audio'),
    k = sequenceSettings(p),
    d = (contentLength(seq) * k.frameRate.den) / k.frameRate.num
  const pool = useMemo(() => {
    const ids = new Set(selected)
    return scope ? rows.filter((v) => ids.has(v.id)) : rows
  }, [scope, rows, selected])
  const cues = useMemo(() => events(p, d), [p, d])
  const fx = useMemo(() => [...new Set(cues.map((e) => e.tag))], [cues])
  const [page, setPage] = useState(0)
  const toggle = (v: string) =>
    options({ exclude: o.exclude.includes(v) ? o.exclude.filter((x) => x !== v) : [...o.exclude, v] })
  const ranked = useMemo(
    () =>
      recommend(pool, 'Music', {
        ...o,
        duration: d,
        description: sceneText(p, 0, d) + ' ' + o.description
      }).slice(0, 5),
    [pool, o, p, d]
  )
  const plan = usePanel((s) => s.plan)
  const playing = program.use((s) => s.playing)
  const fields = (list: [keyof Options, string, number?, number?, number?][]) =>
    list.map(([key, ko, min = 0, max = 86400, step = 0.01]) => (
      <Num
        key={key}
        label={l(
          key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()),
          ko
        )}
        min={min}
        max={max}
        step={step}
        value={o[key] as number}
        change={(v) => options({ [key]: v })}
      />
    ))
  if (plan)
    return (
      <>
        <h4>
          {l(...ui55.library.uiReviewPlacement)} · {plan.clips.length}
        </h4>
        <p>{l(...ui55.library.uiTemporaryMixChangesAreNotSaved)}</p>
        <div className="sl-buttons">
          <button
            data-testid="sl-review"
            onClick={() => {
              stop()
              program.toggle()
            }}
          >
            {playing ? l(...ui55.common.uiPause2) : l(...ui55.library.uiPlayMix)}
          </button>
          <button data-testid="sl-apply" className="primary" onClick={apply}>
            {l(...ui55.common.uiApply)}
          </button>
          <button onClick={cancel}>{l(...ui55.common.uiCancel)}</button>
          {['All', 'Music', 'Ambient', 'Effects'].includes(plan.options.operation) && (
            <button
              onClick={() => {
                options({ seed: o.seed + 1 })
                void stage(pool, plan.options.operation)
              }}
            >
              {l(...ui55.library.uiRegenerate)}
            </button>
          )}
        </div>
        {[...plan.licenseWarnings, ...plan.conflicts].map((v, i) => (
          <p key={i} className="warn">
            {l(v, localReason(v))}
          </p>
        ))}
        <p>
          {plan.musicPlacements.length} {l(...ui55.common.uiMusic)} · {plan.soundEffectPlacements.length}{' '}
          {l(...ui55.library.uiFx)} · {plan.ambientPlacements.length} {l(...ui55.library.uiAmbient)}
        </p>
        {plan.clips.slice(0, 300).map((v) => (
          <button className="sl-entry" key={v.id} onClick={() => program.seek(v.startFrame)}>
            <time>{duration((v.startFrame * k.frameRate.den) / k.frameRate.num)}</time>
            <span>
              {v.name} · {v.audio.gainDb} dB{' '}
              <small>
                {l(v.metadata?.event ?? '', korean(v.metadata?.event ?? ''))} ·{' '}
                {duration((v.durationFrames * k.frameRate.den) / k.frameRate.num)} ·{' '}
                {active(plan.next).tracks.find((t) => t.id === v.trackId)?.name}
              </small>
            </span>
          </button>
        ))}
      </>
    )
  return (
    <>
      <h4>{l(...ui55.library.uiPlaceSelectedSound)}</h4>
      <div className="sl-fields">
        <Pick
          label={l(...ui55.common.uiRole)}
          list={['', ...roles]}
          value={o.role}
          change={(role) => options({ role, track: '' })}
        />
        <Pick
          label={l(...ui55.common.uiTrack)}
          list={['', ...audio.map((t) => t.id)]}
          names={[l(...ui55.common.uiAuto), ...audio.map((t) => t.name)]}
          value={o.track}
          change={(track) => options({ track })}
        />
      </div>
      <div className="sl-buttons">
        {operations.slice(0, 5).map((op, i) => (
          <button key={op} disabled={!a} data-testid={'sl-op-' + i} onClick={() => a && void stage([a], op)}>
            {l(op, ['삽입', '뒤에 추가', '새 트랙', '선택 교체', '길이 맞춤'][i])}
          </button>
        ))}
      </div>
      <h4>{l(...ui55.library.uiAutoSoundDesign)}</h4>
      <p>{l(...ui55.library.uiMatchesNamesCaptionsAndMarkersIn)}</p>
      <Check
        label={l(...ui55.library.uiUseSelectionOnly) + ' · ' + pool.length}
        value={scope}
        change={setScope}
      />
      <Pick
        label={l(...ui55.common.uiStyle)}
        value={o.style}
        list={styles}
        change={(style) => options({ style })}
      />
      <div className="sl-buttons">
        {operations.slice(5).map((op, i) => (
          <button
            key={op}
            className={i === 3 ? 'primary' : ''}
            data-testid={'sl-auto-' + op}
            onClick={() => void stage(pool, op)}
          >
            {l(op, ['음악', '효과음', '환경음', '전체 배치'][i])}
          </button>
        ))}
      </div>
      <details open>
        <summary>{l(...ui55.library.uiDurationLoops)}</summary>
        <Pick
          label={l(...ui55.library.uiRange)}
          list={targets}
          value={o.target}
          names={l(
            'Sequence|Selected video|Selected audio|Narration|Captions|Markers|Custom',
            '전체|선택 영상|선택 오디오|내레이션|자막|마커|직접 입력'
          ).split('|')}
          change={(target) => options({ target })}
        />
        <Pick
          label={l(...ui55.library.uiStrategy)}
          list={strategies}
          value={o.strategy}
          names={l(
            strategies.join('|'),
            '자르기|반복|크로스페이드|박자|직접 설정|추천 구간|도입과 끝 유지|속도 조절|여러 곡'
          ).split('|')}
          change={(strategy) => options({ strategy })}
        />
        <div className="sl-fields">
          {o.target === 'Custom' &&
            fields([
              ['start', '시작'],
              ['length', '길이', 0.01]
            ])}
          {fields([
            ['gain', '음량 dB', -100, 12],
            ['pan', '팬', -100, 100],
            ['width', '폭 %', 0, 200],
            ['cross', '겹침 · 초', 0, 10],
            ['fadeIn', '페이드 인'],
            ['fadeOut', '페이드 아웃'],
            ['repeat', '반복 수 · 0 자동', 0, 5000, 1],
            ['speedLimit', '속도 ±%', 0, 75],
            ['minMusic', '최소 유지', 1],
            ['maxChanges', '변경 횟수', 0, 500, 1]
          ])}
          <Check
            label={l(...ui55.library.uiKeepPitch)}
            value={o.pitch}
            change={(pitch) => options({ pitch })}
          />
          <Check
            label={l(...ui55.library.uiByScene)}
            value={o.scene}
            change={(scene) => options({ scene })}
          />
        </div>
      </details>
      <Check
        label={l(...ui55.library.uiCreateRoleBusesIfAbsent)}
        value={o.bus}
        change={(bus) => options({ bus })}
      />
      <details open>
        <summary>{l(...ui55.library.uiMusicRanking)}</summary>
        <label>
          {l(...ui55.library.uiSceneNotes)}
          <input value={o.description} onChange={(e) => options({ description: e.target.value })} />
        </label>
        <label>
          {l(...ui55.library.uiMood)}
          <input value={o.mood} onChange={(e) => options({ mood: e.target.value })} />
        </label>
        <div className="sl-fields">
          {fields([
            ['energy', '에너지', 0, 100],
            ['bpm', 'BPM', 0, 500]
          ])}
        </div>
        {ranked.map((v) => (
          <button
            key={v.item.id}
            className="sl-entry"
            onClick={() => {
              select(v.item, false, false)
              void listen(v.item, prefs.policy)
            }}
          >
            <span>
              ▶ {nameOf(v.item)} · {seconds(v.item).toFixed(1)}s
              <small>{v.reasons.map((x) => l(x, localReason(x))).join(' / ')}</small>
            </span>
          </button>
        ))}
      </details>
      <details>
        <summary>{l(...ui55.common.uiSoundEffects)}</summary>
        <div className="sl-buttons">
          {[0.1, 0.25, 0.4, 0.85].map((v, i) => (
            <button key={i} aria-pressed={o.density === v} onClick={() => options({ density: v })}>
              {l(['Minimal', 'Low', 'Normal', 'High'][i], ['최소', '낮음', '보통', '높음'][i])}
            </button>
          ))}
        </div>
        <div className="sl-fields">
          {fields([
            ['density', '밀도', 0, 1],
            ['effects', '효과음 dB', -100, 12],
            ['intensity', '강도 배율', 0.01, 2],
            ['perMinute', '분당 최대', 1, 200, 1],
            ['minimumGap', '최소 간격'],
            ['simultaneous', '동시 재생', 1, 12, 1],
            ['seed', '시드', 0, 2147483647, 1]
          ])}
        </div>
        <Check
          label={l(...ui55.library.uiAvoidRepeats)}
          value={o.avoid}
          change={(avoid) => options({ avoid })}
        />
        <p>{l(...ui55.library.uiExcludeEvents)}</p>
        <div className="sl-buttons">
          {fx.map((v) => (
            <button key={v} aria-pressed={o.exclude.includes(v)} onClick={() => toggle(v)}>
              {l(v, korean(v))}
            </button>
          ))}
        </div>
        <details>
          <summary>{l(...ui55.library.uiExcludeByTime)}</summary>
          {cues.slice(page * 25, page * 25 + 25).map((e, i) => {
            const key = eventKey(e)
            return (
              <Check
                key={key + i}
                label={duration(e.at) + ' · ' + l(e.tag, korean(e.tag))}
                value={o.exclude.includes(key)}
                change={() => toggle(key)}
              />
            )
          })}
          <div className="sl-buttons">
            <button disabled={page === 0} onClick={() => setPage(page - 1)}>
              {l(...ui55.library.uiPrevious)}
            </button>
            <button disabled={(page + 1) * 25 >= cues.length} onClick={() => setPage(page + 1)}>
              {l(...ui55.common.uiNext)}
            </button>
          </div>
        </details>
      </details>
      <details>
        <summary>{l(...ui55.library.uiAmbientLayers)}</summary>
        <div className="sl-fields">
          {fields([
            ['pre', 'J 컷', 0, 8],
            ['post', 'L 컷', 0, 8]
          ])}
        </div>
        <Layers p={p} o={o} pool={pool} duration={d} />
      </details>
    </>
  )
}
