import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { action as schema, animationFields, type Action } from '../../../shared/titles/model'
import { names, korean, action, phases, keysAt } from '../../../shared/titles/motion'
import { empty, fields } from '../../../shared/animation/model'
import { upsert } from '../../../shared/animation/commands'
import { useLabel } from '../components/engine/state'
import { program } from '../preview/transport'
import { Fields, Group, Pick, Num } from './Fields'
import { rate, update, useTitles } from './state'
import { easingLabels } from './Graphics'
import type { Props } from './Style'
import css from './titles.module.css'
export function Motion({ f, c, write }: Props) {
  const d = f.design,
    l = useLabel(),
    range = useTitles((s) => s.range)
  const [field, set] = useState<string>('red'),
    [v, value] = useState(255)
  const frame = Math.min(c.durationFrames - 1, Math.max(0, program.use((s) => s.frame) - c.startFrame))
  const channel = d.channels.find((ch) => ch.field === field),
    n = frame + (d.offset ?? 0)
  const fx = animationFields.find((v) => v === field),
    transform = fields.find((v) => v === field)
  function save(remove = false) {
    if (fx) {
      const keys = (channel?.keys ?? []).filter((k) => k.frame !== n)
      if (!remove) keys.push({ id: crypto.randomUUID(), mode: 'linear', frame: n, value: v })
      keys.sort((a, b) => a.frame - b.frame)
      write({
        channels: [
          ...d.channels.filter((ch) => ch.field !== fx),
          ...(keys.length ? [{ field: fx, keys }] : [])
        ]
      })
    } else if (transform) {
      const animation = structuredClone(c.animation ?? empty())
      if (remove) {
        for (const ch of animation.channels)
          if (ch.field === transform) ch.keys = ch.keys.filter((k) => k.frame !== frame)
      } else upsert(animation, transform, frame, v)
      update({ ...c, animation })
    }
  }
  const keys = fx ? channel?.keys : c.animation?.channels.find((ch) => ch.field === field)?.keys
  return (
    <>
      {phases.map((phase, i) => {
        const a = d[phase]
        const patch = (v: Partial<Action>, key?: string) => write({ [phase]: { ...a, ...v } }, phase + key)
        return (
          <Group
            label={l('Entrance|Emphasis|Exit', '등장|강조|퇴장').split('|')[i]}
            key={phase}
            open={i === 0}
          >
            <Pick
              label={l(...ui55.common.uiAnimation)}
              value={String(a?.id ?? 0)}
              options={['0', ...names.map((_, j) => String(j + 1))]}
              labels={['—', ...(l('en', 'ko') === 'ko' ? korean : names)]}
              on={(id) => write({ [phase]: +id ? action(+id, rate()) : undefined })}
            />
            {a && (
              <>
                <Pick
                  label={l(...ui55.common.uiUnit)}
                  value={a.unit}
                  options={schema.shape.unit.options}
                  labels={l(
                    'Whole|Paragraph|Line|Word|Character|Selection',
                    '전체|문단|줄|단어|글자|선택 범위'
                  ).split('|')}
                  on={(unit) => patch({ unit, start: range[0], end: range[1] })}
                />
                {a.unit === 'selection' && <Fields obj={a} fields="start end" on={patch} />}
                <Fields
                  obj={a}
                  fields="duration:1 delay stagger:0:10000:.1 direction:-360:360 intensity:0:3:.1 seed:0:100000000 loop reverse"
                  on={patch}
                />
                <Pick
                  label={l(...ui55.titles.uiEasing)}
                  value={a.easing}
                  options={schema.shape.easing.options}
                  labels={easingLabels(l)}
                  on={(easing) => patch({ easing })}
                />
                {a.id === 11 && (
                  <>
                    <Fields
                      obj={a}
                      fields="typingSpeed:0:300:.1 pause:0:600 punctuation:0:600 blink"
                      on={patch}
                    />
                    <Pick
                      label={l(...ui55.titles.uiCursor)}
                      value={a.cursor}
                      options={schema.shape.cursor.options}
                      labels={l('Off|Bar|Block|Line', '끄기|막대|블록|밑줄').split('|')}
                      on={(cursor) => patch({ cursor })}
                    />
                  </>
                )}
              </>
            )}
          </Group>
        )
      })}
      <Fields obj={d} fields="retime" on={write} />
      <Group label={l(...ui55.common.uiKeyframes)}>
        <Pick
          label={l(...ui55.common.uiChannel)}
          value={field}
          options={[...animationFields, 'x', 'y', 'scaleX', 'scaleY', 'rotation', 'opacity']}
          labels={l(
            'Red|Green|Blue|Angle|Center X|Center Y|Stop|Tracking|Blur|Reveal|Stroke|Shadow|Glow|Z|Number|X|Y|Scale X|Scale Y|Rotation|Opacity (0–1)',
            '빨강|초록|파랑|각도|중심 X|중심 Y|색상점|자간|흐림|공개|선|그림자|발광|깊이|수치|X|Y|가로 배율|세로 배율|회전|불투명도 (0–1)'
          ).split('|')}
          on={(s) => {
            set(s)
            value(0)
          }}
        />
        <small>
          {frame} f · {fx ? (keysAt(d, n)[fx] ?? '—') : '◆'}
        </small>
        <Num
          label={l(...ui55.common.uiValue)}
          value={v}
          min={-1000000}
          max={1000000}
          step={0.01}
          on={value}
        />
        <div className={css.row}>
          <button onClick={() => save()}>◆ {l(...ui55.titles.uiSet)}</button>
          <button onClick={() => save(true)}>{l(...ui55.common.uiRemove2)}</button>
        </div>
        <div className={css.wrap}>
          {keys?.map((k) => (
            <button
              key={k.id}
              onClick={() => {
                program.seek(c.startFrame + k.frame - (fx ? (d.offset ?? 0) : 0))
                value(k.value)
              }}
            >
              {k.frame}f
            </button>
          ))}
        </div>
      </Group>
    </>
  )
}
