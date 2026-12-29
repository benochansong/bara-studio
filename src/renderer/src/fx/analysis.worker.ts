import { integrated } from '../../../shared/fx/match'
import { audition } from '../../../shared/fx/engine'
import { analyze } from '../../../shared/fx/voice'
import { insert } from '../../../shared/mixer/engine'
import { envelope } from '../../../shared/audio/dsp'
import type { Effect, Lane } from '../../../shared/mixer/schema'
self.onmessage = ({
  data
}: {
  data: { pcm: Float32Array; effects: Effect[]; hz: number; at: number; lanes: Lane[] }
}) => {
  const { pcm, effects, hz, at, lanes } = data
  const result = audition(pcm, effects, hz, at, lanes, (x, f, start) => {
    const points = lanes.find((l) => l.path === 'fx/' + f.id && l.points.length)
    insert(
      x,
      f,
      points ? (n) => envelope(points.points, ((start + n) * points.hz) / hz) : undefined,
      false,
      () => ({ pos: 0, data: new Float32Array(hz * 4 + 2) }),
      hz
    )
  })
  const analysis = analyze(pcm, hz),
    after = analyze(result.data, hz)
  self.postMessage({
    ...result,
    analysis,
    after,
    inputLUFS: integrated(pcm, hz),
    outputLUFS: integrated(result.data, hz)
  })
}
