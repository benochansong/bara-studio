import { boardFor } from '../src/shared/mixer/board'
import { BufferPool, type Channel } from '../src/main/audio/mix'
import { isSound } from '../src/shared/audio/model'
import { propose } from '../src/shared/mixer/mastering'
import { analyzeMix } from '../src/main/mixer/loudness'
import { MixerEngine } from '../src/shared/mixer/engine'
import { resolve } from 'node:path'
import { active, type Project } from '../src/shared/project'
export async function master(p: Project, end: number) {
  const seq = active(p)
  const channels: Channel[] = seq.tracks.flatMap((track) =>
    track.clips.filter(isSound).map((clip) => {
      const a = p.mediaAssets.find((f) => f.id === clip.assetId)!
      return {
        clip,
        track,
        source: {
          path: a.absolutePath,
          stream: 0,
          mono: a.metadata.channels === 1,
          duration: a.metadata.duration ?? undefined
        }
      }
    })
  )
  const ff = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe')
  const reading = await analyzeMix(
    {
      ff,
      pool: new BufferPool(),
      clock: p.settings,
      hz: 48000,
      signal: new AbortController().signal,
      mixer: new MixerEngine(boardFor(seq), 48000)
    },
    channels,
    0,
    end * 1600
  )
  seq.mastering = propose(reading, 2)
  return reading
}
