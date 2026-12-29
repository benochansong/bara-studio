import { useState } from 'react'
import type { Tools } from './Desk'
import type { Shot } from '../../../shared/scene3d/model'
import { programs, programsKo, recommend } from './director'
import { project } from './controller'
export function Shots(p: Tools & { current?: Shot }) {
  const { frame, edit: e, camera, seek, stage, update, tr, current: c } = p,
    s = stage.b.scene
  const [n, set] = useState(0),
    [plan, show] = useState<typeof e>()
  const sorted = e.shots.slice().sort((a, b) => a.start - b.start)
  const put = (r: Shot) =>
    update({
      ...e,
      shots: [...sorted.filter((a) => a.id !== r.id && a.start !== r.start), r].sort(
        (a, b) => a.start - b.start
      )
    })
  const [mode, more] = useState(false)
  return (
    <>
      <div className="scStrip">
        {(plan ?? e).shots.map((v) => (
          <button
            title={v.notes}
            key={v.id}
            style={{ left: (100 * v.start) / s.endFrame + '%' }}
            aria-pressed={v.id === c?.id}
            onClick={() => seek(v.start)}
          >
            {v.name}
          </button>
        ))}
        <i style={{ left: (100 * frame) / s.endFrame + '%' }} />
      </div>
      <div className="scRow">
        <select value={n} onChange={(v) => set(+v.target.value)}>
          {programs.map((v, i) => (
            <option key={v} value={i}>
              {tr(v, programsKo[i])}
            </option>
          ))}
        </select>
        <button
          onClick={() => {
            try {
              show(recommend(project().project, stage, e, n, p.id))
            } catch {
              p.err('conflict')
            }
          }}
        >
          Director
        </button>
        {plan ? (
          <>
            <button
              onClick={() => {
                update(plan)
                show(undefined)
              }}
            >
              {tr('Apply shot list', '촬영 목록 적용')}
            </button>
            <button onClick={() => show(undefined)}>×</button>
          </>
        ) : (
          <>
            <button
              onClick={() =>
                put({
                  name: e.cameras.find((c) => c.id === camera)!.name,
                  subtitle: '',
                  notes: '',
                  narration: '',
                  transition: 0,
                  ...c,
                  id: crypto.randomUUID(),
                  cameraId: camera,
                  start: frame
                })
              }
            >
              {tr('Cut here', '여기서 컷')}
            </button>
            {c && (
              <>
                <select value={c.cameraId} onChange={(v) => put({ ...c, cameraId: v.target.value })}>
                  {e.cameras.map((a) => (
                    <option value={a.id} key={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
                <label>
                  {tr('Dissolve', '디졸브')}
                  <input
                    type="number"
                    value={c.transition}
                    min={0}
                    onChange={(v) => put({ ...c, transition: Math.max(0, Math.round(+v.target.value)) })}
                  />
                </label>
                <input
                  value={c.subtitle}
                  placeholder={tr('Shot subtitle', '샷 자막')}
                  onChange={(v) => put({ ...c, subtitle: v.target.value.slice(0, 600) })}
                />
                <button onClick={() => more(!mode)}>···</button>
                {mode && (
                  <>
                    <input
                      value={c.notes}
                      placeholder={tr('Notes', '메모')}
                      onChange={(v) => put({ ...c, notes: v.target.value.slice(0, 1000) })}
                    />
                    <input
                      value={c.narration}
                      placeholder={tr('Narration', '내레이션')}
                      onChange={(v) => put({ ...c, narration: v.target.value.slice(0, 1000) })}
                    />
                    <button
                      disabled={!c.start}
                      onClick={() => update({ ...e, shots: sorted.filter((v) => v !== c) })}
                    >
                      {tr('Merge', '병합')}
                    </button>
                  </>
                )}
              </>
            )}
          </>
        )}
      </div>
    </>
  )
}
