import { sceneLink } from './scene3d/model'
import { link as canvasLink } from './exchange/model'
import { plan as shortsPlan } from './shorts/schema'
import { plan as autoPlan, profile as autoProfile } from './duck/model'
import { boardFor } from './mixer/board'
import { compile, tailSamples } from './mixer/routing'
import {
  settings as audioEdit,
  trackFields,
  markers as audioMarkers,
  stream,
  outputPrefs
} from './audio/model'
import { mapping, library as timeLibrary } from './time/model'
import { book, lastCue } from './subtitles/model'
import { documentSchema } from './graphics/model'
import { design, kits } from './titles/model'
import { transition, custom as transitionPresets, auto as autoTransition } from './transitions/model'
import { camera, presetStore, auto } from './camera/model'
import { grade, adjustment, library, info as colorInfo } from './color/model'
import { animation, validRange } from './animation/model'
import { z } from 'zod'

const id = z.string().min(1).max(255)
export const validName = (s: string) =>
  s.length > 0 &&
  s.length <= 120 &&
  s === s.trim() &&
  !/[<>:"/\\|?*]|[. ]$/.test(s) &&
  !Array.from(s).some((c) => c.charCodeAt(0) < 32) &&
  !/^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]) *(\.|$)/i.test(s)
const frame = z.int().min(0).max(1_000_000_000)
const count = z.int().positive().max(1_000_000_000)
export const rateSchema = z
  .object({ num: count, den: count })
  .refine((r) => r.num / r.den >= 1 && r.num / r.den <= 240)
export type FrameRate = z.infer<typeof rateSchema>
export const settingsSchema = z.object({
  colorSpace: z.enum(['auto', 'rec709']).optional(),
  width: count.max(16384),
  height: count.max(16384),
  frameRate: rateSchema,
  sampleRate: z.union([z.literal(44100), z.literal(48000), z.literal(96000)]).default(48000),
  channels: z.enum(['mono', 'stereo', 'surround']).default('stereo'),
  background: z.string().regex(/^#[0-9a-f]{6}$/i)
})
export type ProjectSettings = z.infer<typeof settingsSchema>
export const transform = z.object({
  x: z.number(),
  y: z.number(),
  scaleX: z.number(),
  scaleY: z.number(),
  linked: z.boolean(),
  rotation: z.number(),
  anchorX: z.number(),
  anchorY: z.number(),
  opacity: z.number().min(0).max(100),
  left: z.number(),
  right: z.number(),
  top: z.number(),
  bottom: z.number(),
  blend: z.enum(['normal', 'multiply', 'screen', 'overlay', 'matteAlpha', 'matteLuma']),
  animate: z.boolean()
})
export type Transform = z.infer<typeof transform>
export const initialTransform: Transform = {
  x: 0,
  y: 0,
  scaleX: 100,
  scaleY: 100,
  linked: true,
  rotation: 0,
  anchorX: 0,
  anchorY: 0,
  opacity: 100,
  left: 0,
  right: 0,
  top: 0,
  bottom: 0,
  blend: 'normal',
  animate: false
}
const fade = z.number().min(0).max(86400).optional()
import { rack, fxPreset, mixer, strip } from './mixer/schema'
const audio = z.object({
  rack: rack.optional(),
  edit: audioEdit.optional(),
  fadeIn: fade,
  fadeOut: fade,
  gainDb: z.number(),
  pan: z.number(),
  muted: z.boolean()
})
const text = z.object({
  motionGraphic: documentSchema.optional(),
  value: z.string(),
  font: id,
  size: count,
  color: id,
  design: design.optional(),
  rejectedDesign: z.unknown().optional()
})
const effect = z.object({
  id,
  type: id,
  enabled: z.boolean(),
  params: z.record(z.string(), z.union([z.number(), z.string(), z.boolean()]))
})
const keyframe = z.object({ frame, property: id, value: z.number() })
const color = z.string().regex(/^#[a-f0-9]{6}$/i)
const marker = z.object({
  id: id.default(() => crypto.randomUUID()),
  frame,
  name: id,
  comment: z.string().max(4000).optional(),
  color: color.optional(),
  durationFrames: frame.optional(),
  createdAt: z.iso.datetime().optional()
})
const workArea = z
  .object({ startFrame: frame, endFrameExclusive: count, enabled: z.boolean() })
  .refine((a) => a.startFrame < a.endFrameExclusive)
export type WorkArea = z.infer<typeof workArea>
export type AudioProperties = z.infer<typeof audio>
export type TextProperties = z.infer<typeof text>
export type Effect = z.infer<typeof effect>
export type Keyframe = z.infer<typeof keyframe>
export type Marker = z.infer<typeof marker>
const base = z.object({
  id,
  trackId: id,
  name: id,
  startFrame: frame,
  durationFrames: count,
  sourceInFrame: frame,
  remap: mapping.optional(),
  playbackRate: z.number().min(0.25).max(4).optional(),
  sourceOutFrame: count, // Exclusive. Source range is [sourceInFrame, sourceOutFrame).
  linkedGroupId: id.optional(),
  preservePitch: z.boolean().optional(),
  holdTrackIds: z.array(id).max(1000).optional(),
  holdSeconds: z.number().nonnegative().optional(),
  holdMode: z.enum(['insert', 'replace']).optional(),
  syncOffset: z.int().optional(),
  sourceRate: rateSchema.optional(),
  sourceSeconds: z
    .object({ start: z.number().nonnegative(), end: z.number().positive() })
    .refine((r) => r.start < r.end)
    .optional(),
  labelColor: color.optional(),
  streams: z.object({ v: z.int().min(-1).max(4096), a: z.int().min(-1).max(4096) }).optional(),
  metadata: z.record(z.string(), z.string()).optional(),
  transform,
  enabled: z.boolean(),
  effects: z.array(effect),
  keyframes: z.array(keyframe),
  animation: animation.optional(),
  grades: z.array(grade).max(32).optional(),
  camera: camera.optional()
})
export const clipSchema = z
  .discriminatedUnion('type', [
    base.extend({ type: z.literal('video'), assetId: id, audio: audio.optional() }),
    base.extend({ type: z.literal('audio'), assetId: id, audio }),
    base.extend({ type: z.literal('image'), assetId: id }),
    base.extend({ type: z.literal('text'), assetId: z.null(), text })
  ])
  .refine(
    (c) =>
      (!c.remap ||
        ((c.type === 'video' || c.type === 'audio') &&
          c.playbackRate === undefined &&
          c.holdSeconds === undefined)) &&
      c.sourceOutFrame > c.sourceInFrame &&
      (!c.camera || c.type === 'image' || (c.type === 'video' && !c.camera.layers.length)) &&
      (!c.animation ||
        ((c.type === 'video' || c.type === 'image' || c.type === 'text') &&
          validRange(c.animation, c.durationFrames)))
  )
export type TimelineClip = z.infer<typeof clipSchema>

const trackSchema = z.object({
  strip: strip.optional(),
  ...trackFields,
  id,
  name: id,
  kind: z.enum(['video', 'audio']),
  color: color.optional(),
  enabled: z.boolean().optional(),
  volume: z.number().min(-120).max(24).optional(),
  pan: z.number().min(-100).max(100).optional(),
  syncLock: z.boolean().optional(),
  locked: z.boolean(),
  visible: z.boolean(),
  muted: z.boolean(),
  solo: z.boolean(),
  clips: z.array(clipSchema)
})
export const labels = [
  'none',
  'blue',
  'cyan',
  'green',
  'yellow',
  'orange',
  'red',
  'purple',
  'pink',
  'gray'
] as const
export const mediaTypes = ['video', 'image', 'audio', 'subtitle'] as const
export type MediaType = (typeof mediaTypes)[number]
const info = z.number().nonnegative().nullable().default(null)
const option = z.string().max(1024).nullable().default(null)
const metadataSchema = z.object({
  audioStreams: z.array(stream).max(256).optional(),
  bitDepth: z.number().nonnegative().optional(),
  colorInfo: colorInfo.optional(),
  width: info,
  height: info,
  duration: info,
  frameRate: info,
  variableFrameRate: z.boolean().nullable().optional(),
  codec: option,
  bitrate: info,
  channels: info,
  sampleRate: info,
  rotation: z.number().nullable().default(null),
  hasAudio: z.boolean().nullable().default(null),
  aspectRatio: info,
  format: option,
  hasAlpha: z.boolean().nullable().default(null),
  isAnimated: z.boolean().nullable().default(null),
  encoding: option,
  cueCount: info,
  language: option,
  start: info,
  end: info
})
export type Metadata = z.infer<typeof metadataSchema>
export const binSchema = z.object({ id, name: id, parentId: id.nullable().default(null) })
export type Bin = z.infer<typeof binSchema>
export function validBins(bins: Bin[]) {
  const parents = new Map(bins.map((b) => [b.id, b.parentId]))
  return (
    parents.size === bins.length &&
    bins.every((b) => {
      let ptr = b.parentId
      for (let n = 0; ptr !== null; n++) {
        if (n > 64 || !parents.has(ptr)) return false
        ptr = parents.get(ptr)!
      }
      return true
    })
  )
}
import { libraryStamp } from './library/model'
export const mediaSchema = z.object({
  audioLibrary: libraryStamp.optional(),
  id,
  name: id,
  type: z.enum(mediaTypes),
  bytes: z.int().nonnegative(),
  folderId: id.nullable(),
  originalName: id,
  copiedFrom: z.string().max(4096).nullable().default(null),
  absolutePath: z.string().min(1).max(4096),
  relativePath: z.string().max(4096),
  modifiedAt: z.iso.datetime(),
  extension: z.string().max(12).default(''),
  mimeType: z.string().max(120).default(''),
  createdAt: z.iso.datetime().nullable().default(null),
  importedAt: z.iso.datetime().nullable().default(null),
  tags: z.array(z.string().max(128)).max(128).default([]),
  labelColor: z.enum(labels).default('none'),
  favorite: z.boolean().default(false),
  notes: z.string().max(4000).default(''),
  streams: z.object({ v: z.int().min(-1).max(4096), a: z.int().min(-1).max(4096) }).optional(),
  metadata: metadataSchema.prefault({}),
  thumbnailKey: z.string().max(128).nullable().default(null),
  source: z
    .object({
      type: z.enum(['local', 'aiGenerated', 'stock']).default('local'),
      role: z.enum(['Motion Graphic', '3D Simulation', 'Document Reference']).optional(),
      url: z.string().max(2048).default(''),
      creator: z.string().max(512).default(''),
      usage: z.string().max(4000).default('')
    })
    .prefault({}),
  license: z.string().max(512).default(''),
  attribution: z.string().max(2048).default(''),
  preview: z.enum(['supported', 'unsupported', 'unknown']).default('unknown')
})
import { state as syncState } from './sync/model'
import { aiProject } from './ai/project'
import { transcript } from './speech/model'
import { narration } from './tts/model'
import { mastering } from './mixer/mastering'
import { rankingSchema } from './ranking/model'
import { rhythmSchema } from './rhythm/model'
const instance = z.strictObject({
  id,
  source: id,
  at: frame,
  compound: z.boolean(),
  tracks: z.array(id).max(1000),
  captions: z.array(id).max(64),
  transitions: z.array(id).max(50000)
})
const sequenceSchema = z.object({
  angles: z.strictObject({ program: id, sources: z.array(id).min(2).max(4), master: id }).optional(),
  instances: z.array(instance).max(512).optional(),
  chapters: z.array(marker).max(10000).optional(),
  groups: z
    .array(z.strictObject({ id, name: id, tracks: z.array(id).max(1000) }))
    .max(1000)
    .optional(),
  shorts: shortsPlan.optional(),
  rhythm: rhythmSchema.optional(),
  ranking: rankingSchema.optional(),
  mastering: mastering.optional(),
  sync: syncState.optional(),
  transcript: transcript.optional(),
  narration: narration.optional(),
  autoMix: autoPlan.optional(),
  autoProfiles: z.array(autoProfile).max(100).optional(),
  mixer: mixer.optional(),
  fxPresets: z.array(fxPreset).max(256).optional(),
  audioMarkers: audioMarkers.optional(),
  audioExport: outputPrefs.optional(),
  adjustments: z.array(adjustment).max(1000).optional(),
  captions: book.optional(),
  rejectedCaptions: z.unknown().optional(),
  transitions: z.array(transition).max(50000).optional(),
  excludedCuts: z.array(z.string().max(1024)).max(50000).optional(),
  rejectedTransitions: z.array(z.unknown()).optional(),
  id,
  name: id,
  description: z.string().max(4000).optional(),
  createdAt: z.iso.datetime().optional(),
  updatedAt: z.iso.datetime().optional(),
  settings: settingsSchema.optional(),
  workArea: workArea.optional(),
  tracks: z.array(trackSchema),
  markers: z.array(marker)
})
export type MediaAsset = z.infer<typeof mediaSchema>
export type TimelineTrack = z.infer<typeof trackSchema>
export type Sequence = z.infer<typeof sequenceSchema>
import { contentSchema } from './i18n/model'
export const projectSchema = z
  .object({
    id,
    name: id.refine(validName),
    schemaVersion: z.literal(1),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
    settings: settingsSchema,
    sequences: z.array(sequenceSchema).min(1),
    contentLanguages: contentSchema.optional(),
    sceneLibrary: z.array(sceneLink).max(1000).optional(),
    canvasLinks: z.array(canvasLink).max(10000).optional(),
    mediaAssets: z.array(mediaSchema),
    folders: z.array(binSchema),
    activeSequenceId: id,
    bins: z
      .array(
        z.strictObject({
          id,
          name: id,
          query: z.string().max(512),
          filter: z.enum(['all', 'unused', 'missing', 'proxy', 'high', 'image', 'video', 'audio', 'long'])
        })
      )
      .max(128)
      .optional(),
    metadata: z.object({
      demo: z.boolean(),
      description: z.string().max(4000).default(''),
      mediaFolder: z.string().max(4096).default('Media'),
      exportFolder: z.string().max(4096).default('Exports'),
      backupFolder: z.string().max(4096).default('Backups')
    }),
    autoTransition: autoTransition.optional(),
    transitionPresets: transitionPresets.optional(),
    colors: library.optional(),
    timing: timeLibrary.optional(),
    kits: kits.optional(),
    cameraPresets: presetStore.optional(),
    autoMotion: auto.optional(),
    ai: aiProject.optional(),
    scriptScenes: z
      .array(z.object({ id, script: z.string().max(100000), durationFrames: frame }))
      .default([]),
    renderSettings: z
      .object({ codec: id, container: id, bitrate: count })
      .default({ codec: 'h264', container: 'mp4', bitrate: 12000000 })
  })
  .refine((p) => {
    const unique = (list: { id: string }[]) => new Set(list.map((i) => i.id)).size === list.length
    if (
      !unique(p.sequences) ||
      !unique(p.mediaAssets) ||
      !validBins(p.folders) ||
      !unique(p.scriptScenes) ||
      !p.sequences.some((s) => s.id === p.activeSequenceId)
    )
      return false
    const assets = new Map(p.mediaAssets.map((a) => [a.id, a.type]))
    const folders = new Set(p.folders.map((f) => f.id))
    const remaining = new Map(p.sequences.map((s) => [s.id, s]))
    const visiting = new Set<string>()
    function valid(s: Sequence): boolean {
      if (visiting.has(s.id)) return false
      if (!remaining.has(s.id)) return true
      visiting.add(s.id)
      const owned = new Set<string>()
      if (!unique(s.instances ?? []) || !unique(s.chapters ?? [])) return false
      for (const i of s.instances ?? []) {
        const sub = p.sequences.find((x) => x.id === i.source)
        if (!sub || !valid(sub)) return false
        for (const t of i.tracks) {
          if (owned.has(t) || !s.tracks.some((x) => x.id === t && x.locked)) return false
          owned.add(t)
        }
        if (i.captions.some((id) => !s.captions?.tracks.some((t) => t.id === id && t.locked))) return false
        if (i.transitions.some((id) => !s.transitions?.some((t) => t.id === id))) return false
      }
      visiting.delete(s.id)
      remaining.delete(s.id)
      return true
    }
    if (!p.sequences.every(valid)) return false
    const clips = new Set<string>()
    return (
      p.mediaAssets.length <= 50000 &&
      p.sequences.length <= 128 &&
      p.mediaAssets.every((a) => a.folderId === null || folders.has(a.folderId)) &&
      p.sequences.every(
        (s) =>
          s.tracks.length <= 1000 &&
          unique(s.tracks) &&
          unique(s.markers) &&
          validMixer(s) &&
          s.tracks.every((t) =>
            t.clips.every((c) => {
              if (clips.has(c.id)) return false
              clips.add(c.id)
              return (
                c.trackId === t.id &&
                (!c.camera || c.camera.layers.every((l) => assets.get(l.assetId) === 'image')) &&
                (c.type === 'audio') === (t.kind === 'audio') &&
                (c.assetId === null ||
                  assets.get(c.assetId) === c.type ||
                  (c.type === 'audio' && assets.get(c.assetId) === 'video'))
              )
            })
          )
      )
    )
  })
export type Project = z.infer<typeof projectSchema>
export interface RenderSettings extends ProjectSettings {
  codec: string
  container: string
  bitrate: number
}
export interface ScriptScene {
  id: string
  script: string
  durationFrames: number
}
export interface AIProviderSettings {
  provider: string
  model: string
  local: boolean
}
export const rates = [24, 25, 30, 50, 60]
export const defaults: ProjectSettings = {
  width: 1920,
  height: 1080,
  sampleRate: 48000,
  channels: 'stereo',
  frameRate: { num: 30, den: 1 },
  background: '#000000'
}
export const trackNames = [
  'titles',
  'graphics',
  'overlay',
  'video',
  'narration',
  'music',
  'soundEffects',
  'ambience'
] as const
export function newProject(name = 'Untitled Project', settings = defaults, demo = false): Project {
  const now = new Date().toISOString()
  const tracks: TimelineTrack[] = trackNames.map((name, i) => ({
    id: i < 4 ? 'V' + (4 - i) : 'A' + (i - 3),
    name,
    ...(i >= 4 ? { role: (['narration', 'music', 'soundEffects', 'ambience'] as const)[i - 4] } : {}),
    kind: i < 4 ? 'video' : 'audio',
    locked: false,
    visible: true,
    muted: false,
    solo: false,
    clips: []
  }))
  if (demo)
    tracks[0].clips.push({
      id: 'demo-title',
      trackId: 'V4',
      assetId: null,
      type: 'text',
      name: 'BARA STUDIO',
      startFrame: 0,
      durationFrames: 150,
      sourceInFrame: 0,
      sourceOutFrame: 150,
      transform: { ...initialTransform },
      enabled: true,
      effects: [],
      keyframes: [],
      text: { value: 'BARA STUDIO', font: 'Segoe UI', size: 90, color: '#ffffff' }
    })
  const seq = crypto.randomUUID()
  return projectSchema.parse({
    id: crypto.randomUUID(),
    name: name.trim(),
    settings,
    schemaVersion: 1,
    createdAt: now,
    updatedAt: now,
    sequences: [{ id: seq, name: 'Sequence 01', createdAt: now, updatedAt: now, tracks, markers: [] }],
    activeSequenceId: seq,
    mediaAssets: [],
    folders: [],
    metadata: { demo }
  })
}
export function active(project: Project) {
  return project.sequences.find((s) => s.id === project.activeSequenceId)!
}
export const sequenceSettings = (project: Project) => active(project).settings ?? project.settings
export function contentLength(sequence: Sequence) {
  return (
    sequence.tracks.reduce(
      (end, t) => t.clips.reduce((n, c) => Math.max(n, c.startFrame + c.durationFrames), end),
      0
    ) || lastCue(sequence.captions)
  )
}

function validMixer(s: Sequence) {
  if (!s.autoMix && !s.mixer && !s.tracks.some((t) => t.strip)) return true
  try {
    if (
      s.mixer &&
      (s.mixer.master.type !== 'master' ||
        s.mixer.buses.some((x) => x.type === 'track' || x.type === 'master') ||
        new Set(s.mixer.snapshots.map((v) => v.id)).size !== s.mixer.snapshots.length)
    )
      return false
    tailSamples(compile(boardFor(s)), 48000)
    for (const v of s.mixer?.snapshots ?? []) tailSamples(compile(v.data), 48000)
    return true
  } catch {
    return false
  }
}
