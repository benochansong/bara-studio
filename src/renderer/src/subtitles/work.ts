import { type Context, type Config, type SubtitlePlan } from '../../../shared/subtitles/plan'
import type { Track, Cue, Source, Book } from '../../../shared/subtitles/model'
import type { ProjectSettings, TimelineClip } from '../../../shared/project'
import type { Format } from '../../../shared/subtitles/formats'
import type { Query, search } from '../../../shared/subtitles/search'
import type { Issue, Speed } from '../../../shared/subtitles/quality'
import type { Settings } from '../../../shared/subtitles/segment'
export type Job =
  | {
      kind: 'plan'
      ctx: Context
      settings: ProjectSettings
      t: Track
      source: string | Cue[]
      format: 'script' | Format
      timing: Source
      cfg: Config
    }
  | { kind: 'search'; cues: Pick<Cue, 'id' | 'text'>[]; query: Query }
  | {
      kind: 'inspect'
      b: Book
      size: ProjectSettings
      length: number
      limits: Settings
      speed: Speed
      fonts: string[]
      titles: TimelineClip[]
    }
export type Result = {
  plan?: SubtitlePlan
  invalid?: number[]
  rows?: ReturnType<typeof search>
  issues?: Issue[]
  progress?: number
  error?: string
}
