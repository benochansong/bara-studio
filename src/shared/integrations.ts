import type { Project, RenderSettings, MediaAsset, ScriptScene, AIProviderSettings } from './project'

// Capability contracts. Implementations and credential handling belong outside the renderer.
export interface MediaBackend {
  probe(fileId: string): Promise<MediaAsset> // FFprobe
  render(project: Project, output: RenderSettings, signal: AbortSignal): Promise<void> // FFmpeg
}
export interface ProjectRepository {
  // SQLite or .barastudio
  load(id: string): Promise<unknown>
  save(project: Project): Promise<void>
}
export interface ModelProvider {
  // Ollama, local Python models or remote APIs
  generate(prompt: string, settings: AIProviderSettings, signal: AbortSignal): Promise<ScriptScene[]>
}
export interface Transcriber {
  // Whisper
  transcribe(assetId: string, signal: AbortSignal): Promise<ScriptScene[]>
}
export interface MotionRenderer {
  // Three.js
  draw(project: Project, frame: number): void
  dispose(): void
}

// Phase 4 boundary. Results reference existing IDs only, with no credentials, file paths or executable actions.
export type CreativeCapability =
  'script' | 'research' | 'sources' | 'scenes' | 'image' | 'mediaSearch' | 'storyboard' | 'director'
export type ResearchSource = {
  id: string
  title: string
  url?: string
  assetId?: string
  retrievedAt: string
}
export type ScriptSegment = { id: string; text: string; sourceIds: string[]; speakerId?: string }
export type ScriptDocument = {
  id: string
  revision: string
  language: string
  segments: ScriptSegment[]
  sources: ResearchSource[]
}
export type SceneSuggestion = {
  segmentIds: string[]
  assetIds: string[]
  label: string
  durationFrames?: number
}
export type EditContext = {
  projectId: string
  sequenceId: string
  revision: number
  document: ScriptDocument
  assets: Pick<MediaAsset, 'id' | 'name' | 'type'>[]
  links: {
    segmentId: string
    sceneId?: string
    narrationId?: string
    transcriptPartIds: string[]
    cueIds: string[]
    clipIds: string[]
  }[]
  range: import('./render').RenderInput['range']
}
export type ProviderResult = {
  script: ScriptDocument
  research: ResearchSource[]
  sources: ResearchSource[]
  scenes: SceneSuggestion[]
  storyboard: SceneSuggestion[]
  director: SceneSuggestion[]
  image: { assetId: string; sourceIds: string[] }
  mediaSearch: { assetId: string; sourceId: string }[]
}
export interface CreativeProvider {
  kind: 'local-llm' | 'ollama' | 'external'
  capabilities: readonly CreativeCapability[]
  suggest<K extends CreativeCapability>(
    skill: K,
    context: Readonly<EditContext>,
    signal: AbortSignal
  ): Promise<{ revision: number; result: ProviderResult[K] }>
}
