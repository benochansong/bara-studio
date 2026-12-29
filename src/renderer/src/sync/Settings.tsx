import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { MusicAnalysis } from './MusicAnalysis'
import { useState } from 'react'
import { active, type Project } from '../../../shared/project'
import { names as cameras } from '../../../shared/camera/presets'
import { labels } from '../../../shared/transitions/registry'
import { names as titles, korean as kr } from '../../../shared/titles/templates'
import {
  masters,
  groups,
  preset,
  names,
  korean,
  anchors,
  events,
  type Config,
  type State
} from '../../../shared/sync/model'
import { useLabel } from '../components/engine/state'
import { openSpeech } from '../speech/jobs'
import type { Action } from './state'
type Props = {
  p: Project
  c: Config
  patch: (a: Partial<Config>) => void
  saved: State['saved']
  save: (v: State['saved']) => void
  section?: Action
}
type Field<T> = { [K in keyof Config]: Config[K] extends T ? K : never }[keyof Config] & string
export function Settings({ p, c, patch, save, saved, section }: Props) {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    s = active(p),
    [title, name] = useState(''),
    song = p.mediaAssets.find((x) => x.id === c.song)
  const bool = (id: Field<boolean>, en: string, ko: string) => (
    <label>
      {l(en, ko)}
      <input type="checkbox" checked={c[id]} onChange={(e) => patch({ [id]: e.target.checked })} />
    </label>
  )
  const num = (id: Field<number>, en: string, ko: string, step = 1) => (
    <label>
      {l(en, ko)}
      <input
        type="number"
        step={step}
        value={c[id]}
        onChange={(e) => patch({ [id]: Number(e.target.value) })}
      />
    </label>
  )
  const pick = (id: keyof Config, items: readonly string[], en: string, ko: string) => (
    <select aria-label={String(id)} value={String(c[id])} onChange={(e) => patch({ [id]: e.target.value })}>
      {items.map((v, i) => (
        <option value={v} key={v}>
          {l(en, ko).split('|')[i]}
        </option>
      ))}
    </select>
  )
  const audio = (id: 'narrative' | 'song' | 'otherSong' | 'sound', en: string, ko: string) => (
    <label>
      {l(en, ko)}
      <select value={c[id] ?? ''} onChange={(e) => patch({ [id]: e.target.value || undefined })}>
        <option value="">—</option>
        {p.mediaAssets
          .filter((m) => m.type === 'audio')
          .map((m) => (
            <option value={m.id} key={m.id}>
              {m.name}
            </option>
          ))}
      </select>
    </label>
  )
  const nums = (key: 'pins' | 'values') => (
    <input
      key={key + c.preset}
      className="sy-fill"
      defaultValue={c[key].join(', ')}
      onBlur={(e) =>
        patch({
          [key]: e.target.value
            .split(/[,\s]+/)
            .filter(Boolean)
            .map(Number)
        })
      }
    />
  )
  return (
    <aside className="asr-side sy-settings">
      <div className="sy-head">
        <b>{l(...ui55.common.uiAutoSync)}</b>
        <button onClick={() => openSpeech()}>Whisper</button>
      </div>
      <small>{l(...ui55.sync.uiEditingPreset)}</small>
      <select
        aria-label={uiText55('locPreset')}
        value={c.preset}
        onChange={(e) =>
          patch({
            ...preset(+e.target.value),
            links: c.links,
            song: c.song,
            pins: c.pins,
            sound: c.sound,
            narrationTrack: c.narrationTrack,
            narrative: c.narrative
          })
        }
      >
        {names.map((v, i) => (
          <option key={i} value={i}>
            {l(v, korean[i])}
          </option>
        ))}
      </select>
      <small>{l(...ui55.sync.uiMasterTiming)}</small>
      {pick(
        'master',
        masters,
        'Narration|Video|Music|Fixed duration|Custom markers',
        '나레이션|영상|음악|고정 길이|사용자 마커'
      )}
      <label>
        {l(...ui55.sync.uiTargetS)}
        <input
          list="targets"
          type="number"
          value={c.target}
          onChange={(e) => patch({ target: +e.target.value })}
        />
      </label>
      <datalist id="targets">
        {[15, 30, 60, 180, 300, 600, 900, 1200, 1800].map((v) => (
          <option key={v}>{v}</option>
        ))}
      </datalist>
      <small>{l(...ui55.sync.uiSplitScenesBy)}</small>
      {pick(
        'group',
        groups,
        'Paragraph|Sentence|Topic|Keyword|Pause|Marker|Interval',
        '문단|문장|주제|키워드|무음|마커|시간 간격'
      )}
      {c.group === 'duration' && num('interval', 'Interval · s', '간격 · 초', 0.1)}
      {c.group === 'pause' && num('pause', 'Silence · s', '무음 · 초', 0.1)}
      <details open={section === 'narration'}>
        <summary>{l(...ui55.sync.uiNarrationMarkers)}</summary>
        <select value={c.narrationTrack} onChange={(e) => patch({ narrationTrack: e.target.value })}>
          {s.tracks
            .filter((t) => t.kind === 'audio')
            .map((t) => (
              <option key={t.id} value={t.id}>
                {t.id} · {t.name}
              </option>
            ))}
        </select>
        {audio('narrative', 'If empty', '빈 트랙에 삽입')}
        {bool('markers', 'Scene markers', '장면 마커')}
        <small>{l(...ui55.sync.uiFixedFramesCommaSeparated)}</small>
        {nums('pins')}
      </details>
      <details>
        <summary>{l(...ui55.sync.uiVideoImageDuration)}</summary>
        {bool('visual', 'Fill visual gaps', '화면 빈 구간 채우기')}
        {bool('useVideo', 'Resize linked V1 clips', '직접 연결한 V1 길이 조절')}
        <select
          value={c.speed}
          onChange={(e) => {
            const speed = e.target.value as Config['speed']
            patch({ speed, min: speed === 'flexible' ? 0.75 : 0.9, max: speed === 'flexible' ? 1.25 : 1.1 })
          }}
        >
          {['original', 'natural', 'flexible', 'custom'].map((k, i) => (
            <option key={k} value={k}>
              {
                l(
                  'Original|Natural · 0.9–1.1×|Flexible · 0.75–1.25×|Custom',
                  '원본|자연스럽게 · 0.9–1.1×|유연하게 · 0.75–1.25×|직접 지정'
                ).split('|')[i]
              }
            </option>
          ))}
        </select>
        {c.speed === 'custom' && (
          <>
            {num('min', 'Min ×', '최소 배속', 0.05)}
            {num('max', 'Max ×', '최대 배속', 0.05)}
          </>
        )}
        {num('hold', 'Hold up to · s', '정지 허용 · 초', 0.1)}
        {bool('loop', 'Allow repeats', '영상 반복 허용')}
        <select
          value={c.imageMin + '-' + c.imageMax}
          onChange={(e) => {
            const [imageMin, imageMax] = e.target.value.split('-').map(Number)
            if (imageMin) patch({ imageMin, imageMax })
          }}
        >
          <option value="">{l(...ui55.common.uiCustom)}</option>
          {['1.5-3', '3-5', '4-7', '6-10', '8-15'].map((x, i) => (
            <option value={x} key={x}>
              {
                l('Rapid|Dynamic|Standard|Documentary|Detailed', '빠르게|역동적|표준|다큐|상세 설명').split(
                  '|'
                )[i]
              }{' '}
              · {x}s
            </option>
          ))}
        </select>
        {num('imageMin', 'Motion after · s', '모션 시작 기준 · 초', 0.1)}
        {num('imageMax', 'Still limit · s', '정지 한도 · 초', 0.1)}
        <select value={c.camera} onChange={(e) => patch({ camera: +e.target.value })}>
          <option value={-1}>{l(...ui55.sync.uiNoCamera)}</option>
          {cameras.slice(0, 40).map(([a, b], i) => (
            <option value={i} key={i}>
              {l(a, b)}
            </option>
          ))}
        </select>
        <select value={c.transition} onChange={(e) => patch({ transition: +e.target.value })}>
          <option value={0}>{l(...ui55.sync.uiCut)}</option>
          {labels.map(([a, b], i) => (
            <option value={i + 1} key={i}>
              {l(a, b)}
            </option>
          ))}
        </select>
        {num('transitionTime', 'Transition · s', '전환 · 초', 0.05)}
      </details>
      <details open={section === 'subtitle'}>
        <summary>{l(...ui55.sync.uiSubtitleTiming)}</summary>
        {pick(
          'subtitle',
          ['new', 'timing', 'regenerate', 'off'],
          'Create or refresh|Timing only|Regenerate automatic text|Off',
          '생성 또는 갱신|시간만 조절|자동 문장 재생성|끄기'
        )}
        {c.subtitle === 'new' ? (
          <label>
            {l(...ui55.common.uiLanguage)}
            <input value={c.lang} maxLength={12} onChange={(e) => patch({ lang: e.target.value })} />
          </label>
        ) : (
          <select value={c.track ?? ''} onChange={(e) => patch({ track: e.target.value || undefined })}>
            <option value="">S1</option>
            {s.captions?.tracks.map((t) => (
              <option value={t.id} key={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        )}
        <div className="asr-tools">
          {[
            [0, 0],
            [80, 120],
            [180, 120],
            [-80, 120]
          ].map(([lead, tail], i) => (
            <button key={i} onClick={() => patch({ lead, tail })}>
              {l('Exact|Natural|Early|Late', '정확|자연|일찍|늦게').split('|')[i]}
            </button>
          ))}
        </div>
        {num('lead', 'Lead · ms', '시작 여유 · ms')}
        {num('tail', 'Tail · ms', '종료 여유 · ms')}
        {bool('highlight', 'Highlight words', '단어 강조')}
      </details>
      <details open={section === 'motion'}>
        <summary>{l(...ui55.sync.uiKeywordsMotion)}</summary>
        {bool('motion', 'Graphic events', '그래픽 이벤트')}
        <textarea
          value={c.terms}
          maxLength={8000}
          placeholder={l(...ui55.sync.uiOneKeywordPerLine)}
          onChange={(e) => patch({ terms: e.target.value })}
        />
        {pick(
          'anchor',
          anchors,
          'Keyword start|Keyword end|Scene start|Scene end|Sentence start|Sentence end|Word start|Word end|Marker',
          '키워드 시작|키워드 끝|장면 시작|장면 끝|문장 시작|문장 끝|단어 시작|단어 끝|마커'
        )}
        {num('offset', 'Offset · ms', '시간차 · ms')}
        <select value={c.template} onChange={(e) => patch({ template: +e.target.value })}>
          {titles.map((a, i) => (
            <option value={i + 1} key={i}>
              {l(a, kr[i])}
            </option>
          ))}
        </select>
        {bool('counter', 'Number counter', '숫자 카운터')}
        {pick('chart', ['none', 'bar', 'line', 'pie'], 'No chart|Bar|Line|Pie', '그래프 끄기|막대|선|원')}
        {c.chart !== 'none' && (
          <>
            <small>{l(...ui55.sync.uiVerifiedValuesCommaSeparated)}</small>
            {nums('values')}
          </>
        )}
      </details>
      <details open={section === 'music'}>
        <summary>{l(...ui55.sync.uiMusicBeatsEffects)}</summary>
        {bool('music', 'Music · A2', '음악 · A2')}
        {audio('song', 'Music', '음악')}
        {audio('otherSong', 'Next song', '다음 곡')}
        {num('musicFrom', 'From · s', '시작 · 초', 0.1)}
        {num('musicTo', 'End · 0 = full', '끝 · 0은 전체', 0.1)}
        {num('volume', 'Gain · dB', '게인 · dB')}
        {num('fade', 'Fade · s', '페이드 · 초', 0.1)}
        {num('cross', 'Crossfade · s', '교차 페이드 · 초', 0.1)}
        {bool('repeat', 'Allow music loops', '음악 반복 허용')}
        {bool('duck', 'Duck under voice', '나레이션 덕킹')}
        {song && <MusicAnalysis asset={song} key={song.id} c={c} patch={patch} />}
        {num('bpm', 'BPM · 0 = library', 'BPM · 0은 등록값')}
        <div className="asr-tools">
          {[0, 0.25, 0.5, 1].map((beat, i) => (
            <button key={i} aria-pressed={c.beat === beat} onClick={() => patch({ beat })}>
              {l('Off|Light|Balanced|Strong', '끔|약하게|보통|강하게').split('|')[i]}
            </button>
          ))}
        </div>
        {num('beat', 'Beat strength · 0–1', '박자 강도 · 0–1', 0.1)}
        {bool('beatMarkers', 'Strong beat markers', '강박 마커')}
        {bool('effects', 'Effects · A3', '효과음 · A3')}
        {pick(
          'event',
          events,
          'Scene|Title|Number|Keyword|Transition|Rank|Chart|Card|Success|Warning|Outro',
          '장면|제목|숫자|키워드|전환|순위|그래프|카드|성공|경고|엔딩'
        )}
        {audio('sound', 'Effect', '효과음')}
        <button
          disabled={!c.sound}
          onClick={() =>
            patch({
              sounds: [...c.sounds.filter((x) => x.event !== c.event), { event: c.event, id: c.sound! }],
              sound: undefined
            })
          }
        >
          {l(...ui55.sync.uiAssignEvent)}
        </button>
        {c.sounds.map((a) => (
          <button key={a.event} onClick={() => patch({ sounds: c.sounds.filter((x) => x !== a) })}>
            {events.indexOf(a.event) + 1} · {p.mediaAssets.find((m) => m.id === a.id)?.name} ×
          </button>
        ))}
        {num('minGap', 'Min gap · s', '최소 간격 · 초', 0.1)}
        {num('maxSounds', 'Simultaneous', '동시 재생 수')}
      </details>
      <details>
        <summary>{l(...ui55.sync.uiProjectPresets)}</summary>
        <input
          maxLength={80}
          value={title}
          placeholder={l(...ui55.common.uiPresetName)}
          onChange={(e) => name(e.target.value)}
        />
        <button
          disabled={!title.trim() || saved.length >= 40}
          onClick={() => {
            save([
              ...saved.filter((x) => x.name !== title),
              { name: title, config: { ...c, links: [], pins: [] } }
            ])
            name('')
          }}
        >
          {l(...ui55.sync.uiSaveWithPlan)}
        </button>
        {saved.map((a) => (
          <div key={a.name}>
            <button onClick={() => patch({ ...a.config, links: c.links, pins: c.pins })}>{a.name}</button>
            <button aria-label={uiText55('aRemove')} onClick={() => save(saved.filter((x) => x !== a))}>
              ×
            </button>
          </div>
        ))}
      </details>
      <button
        onClick={() =>
          patch({
            ...preset(),
            song: undefined,
            sound: undefined,
            track: undefined,
            otherSong: undefined,
            narrative: undefined
          })
        }
      >
        {l(...ui55.common.uiResetSettings)}
      </button>
    </aside>
  )
}
