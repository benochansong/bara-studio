import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { baseCounter, decimal, counter, graphic, type Counter } from '../../../shared/titles/model'
import { rankingStyles, lowerStyles, cards } from '../../../shared/titles/templates'
import { count } from '../../../shared/titles/numbers'
import { active } from '../../../shared/project'
import { useLabel } from '../components/engine/state'
import { Fields, Field, Group, Pick, Toggle, Font, Media, Ink } from './Fields'
import { project, set } from './state'
import type { Props } from './Style'
function Decimal({ label, value, on }: { label: string; value: string; on: (v: string) => void }) {
  const [v, change] = useState(value)
  return (
    <Field
      label={label + (decimal.safeParse(v).success ? '' : ' ⚠')}
      value={v}
      on={(s) => {
        change(s)
        if (decimal.safeParse(s).success) on(s)
      }}
    />
  )
}
export const easingLabels = (l: (a: string, b: string) => string) =>
  l('Linear|Ease in|Ease out|Ease in out|Smooth', '선형|가속|감속|가감속|부드럽게').split('|')
export function Graphics({ f, write }: Props) {
  const l = useLabel(),
    d = f.design,
    g = d.graphic,
    a = d.counter
  const patch = (v: Partial<typeof g>, key?: string) => write({ graphic: { ...g, ...v } }, key)
  const counterPatch = (v: Partial<Counter>, key?: string) => write({ counter: { ...a!, ...v } }, key)
  const links = active(project()).tracks.flatMap((t) =>
    t.clips.filter((c) => c.type === 'image' || c.type === 'video')
  )
  const style = g.kind === 'ranking' ? rankingStyles : g.kind === 'lower' ? lowerStyles : cards
  const ko =
    g.kind === 'ranking'
      ? '간결|모던|다큐|경제|프리미엄|금속|금색|어두움|밝음|역동'
      : g.kind === 'lower'
        ? '뉴스|다큐|기업|인터뷰|경제 보고|간결|모던|방송|스포츠|사용자'
        : '사실|급여|통계|비교|핵심|경고|시간순|인용|출처|요약'
  return (
    <>
      <Pick
        label={l(...ui55.common.uiGraphic)}
        value={g.kind}
        options={graphic.shape.kind.options}
        labels={l(
          'Title|Ranking|Lower third|Callout|Info card|Number',
          '타이틀|순위|하단 자막|설명선|정보 카드|숫자'
        ).split('|')}
        on={(kind) =>
          write({
            graphic: { ...g, kind },
            back: { ...d.back, auto: kind === 'title', kind: kind === 'title' ? 'none' : 'round' },
            counter: kind === 'number' ? (a ?? baseCounter) : a
          })
        }
      />
      {['ranking', 'lower', 'card'].includes(g.kind) && (
        <Pick
          label={l(...ui55.titles.uiDesign)}
          value={String(g.style)}
          options={style.map((_, i) => String(i))}
          labels={l(style.join('|'), ko).split('|')}
          on={(v) => {
            const i = +v,
              colors = [
                '#101927',
                '#193967',
                '#263341',
                '#102f54',
                '#3d2428',
                '#354753',
                '#31251a',
                '#151820',
                '#eef3fa',
                '#be344f'
              ]
            write({
              graphic: {
                ...g,
                style: i,
                secondary: i === 8 ? '#12214c' : '#ffffff',
                bar: i !== 5,
                divider: i !== 0
              },
              back: {
                ...d.back,
                color: colors[i],
                kind: (
                  [
                    'panel',
                    'round',
                    'accent',
                    'gradient',
                    'badge',
                    'solid',
                    'capsule',
                    'round',
                    'solid',
                    'gradient'
                  ] as const
                )[i]
              },
              align: i === 6 ? 'center' : i === 7 ? 'right' : 'left',
              box: { ...d.box, w: 0.65 + i * 0.018, y: g.kind === 'lower' ? 0.72 + i * 0.008 : d.box.y }
            })
          }}
        />
      )}
      <Group label={l(...ui55.titles.uiGraphicFields)} open>
        {g.kind === 'ranking' && <Fields obj={g} fields="rank:0:10000 previous medals" on={patch} />}
        <Fields
          obj={g}
          fields="subtitle:500 description:2000 company:300 location:300 date:100 value:120 unit:80 icon:60 bar divider"
          on={patch}
        />
        <Media label={l(...ui55.titles.uiImageLogo)} value={g.image} on={(image) => patch({ image })} />
        <Ink label={l(...ui55.common.uiAccent)} value={g.accent} on={(accent) => patch({ accent })} />
        <Ink
          label={l(...ui55.common.uiSecondary)}
          value={g.secondary}
          on={(secondary) => patch({ secondary })}
        />
        <Font
          label={l(...ui55.titles.uiSecondaryFont)}
          value={g.secondaryFont}
          on={(secondaryFont) => patch({ secondaryFont })}
        />
      </Group>
      <Toggle
        label={l(...ui55.titles.uiNumberCounter)}
        value={!!a}
        on={(v) => write({ counter: v ? baseCounter : undefined })}
      />
      {a && (
        <Group label={l(...ui55.titles.uiCounter) + ' · ' + count(a, a.duration).value} open>
          <Pick
            label={l(...ui55.titles.uiType)}
            value={a.mode}
            options={counter.shape.mode.options}
            labels={l(
              'Count up/down|Rolling|Odometer|Percent|Currency|Progress|Date (YYYYMMDD)',
              '증가·감소|롤링|거리계|백분율|통화|진행률|날짜 (YYYYMMDD)'
            ).split('|')}
            on={(mode) => counterPatch({ mode })}
          />
          <Decimal
            label={l(...ui55.titles.uiFrom)}
            value={a.from}
            on={(from) => counterPatch({ from }, 'from')}
          />
          <Decimal label={l(...ui55.titles.uiTo)} value={a.to} on={(to) => counterPatch({ to }, 'to')} />
          <Fields
            obj={a}
            fields="duration:1 places:0:12 prefix suffix symbol:10 group plus"
            on={counterPatch}
          />
          <Pick
            label={l(...ui55.common.uiUnits)}
            value={a.format}
            options={counter.shape.format.options}
            labels={l(
              'None|Won|Thousand KRW|10k KRW|100M KRW|Trillion KRW|Korean units|Year',
              '없음|원|천 원|만 원|억 원|조 원|한국어 혼합|년'
            ).split('|')}
            on={(format) => counterPatch({ format })}
          />
          <Pick
            label={l(...ui55.common.uiRounding)}
            value={a.rounding}
            options={counter.shape.rounding.options}
            labels={l('Round|Floor|Ceiling|Truncate', '반올림|내림|올림|버림').split('|')}
            on={(rounding) => counterPatch({ rounding })}
          />
          <Pick
            label={l(...ui55.titles.uiEasing)}
            value={a.easing}
            options={counter.shape.easing.options}
            labels={easingLabels(l)}
            on={(easing) => counterPatch({ easing })}
          />
          <Font
            label={l(...ui55.titles.uiNumberFont)}
            value={g.numberFont}
            on={(numberFont) => patch({ numberFont })}
          />
        </Group>
      )}
      <Group label={l(...ui55.titles.uiCalloutCamera)} open={g.kind === 'callout'}>
        {g.kind === 'callout' && (
          <>
            <Pick
              label={l(...ui55.common.uiMarker)}
              value={g.marker}
              options={graphic.shape.marker.options}
              labels={l(
                'Arrow|Pointer|Line|Circle|Rectangle|Badge|Highlight',
                '화살표|포인터|연결선|원형|사각형|배지|강조 상자'
              ).split('|')}
              on={(marker) => patch({ marker })}
            />
            {g.marker === 'badge' && <Fields obj={g} fields="rank:0:10000" on={patch} />}
            <button onClick={() => set({ point: true })}>{l(...ui55.titles.uiPickTargetInMonitor)}</button>
          </>
        )}
        <Fields obj={g} fields="tx:0:1:.01 ty:0:1:.01" on={patch} />
        <Pick
          label={l(...ui55.titles.uiAttach)}
          value={g.follow}
          options={graphic.shape.follow.options}
          labels={l(
            'Screen|Follow camera|Focus point|Image point',
            '화면 고정|카메라 따라가기|초점|이미지 좌표'
          ).split('|')}
          on={(follow) => patch({ follow })}
        />
        {g.follow !== 'screen' && (
          <Pick
            label={l(...ui55.common.uiSource)}
            value={g.linkId ?? ''}
            options={['', ...links.map((v) => v.id)]}
            labels={['—', ...links.map((v) => v.name)]}
            on={(linkId) => patch({ linkId: linkId || undefined })}
          />
        )}
      </Group>
    </>
  )
}
