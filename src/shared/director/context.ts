import { active, sequenceSettings, contentLength, type Project } from '../project'
import { digest } from '../duck/model'
import { directionBrief } from '../production/director'
import { outputKey } from '../production/pipeline'
import { locked, type Scene } from '../storyboard/model'
import { cuts } from '../transitions/timing'
import { evaluate, currentEvidence } from '../research/evidence'
import { current } from '../visualPrompt/model'

export function context(p: Project, offline: string[] = []) {
  const s = active(p),
    format = sequenceSettings(p),
    fps = format.frameRate.num / format.frameRate.den,
    ai = p.ai,
    prod = ai?.production?.sequence === s.id ? directionBrief(p) : undefined,
    b = !ai?.production || prod ? ai?.storyboard : undefined,
    w = ai?.writer?.draft,
    sentences = new Map(
      w?.chapters.flatMap((c) => c.paragraphs.flatMap((q) => q.sentences.map((l) => [l.id, l] as const)))
    ),
    lines = new Map(b?.lines.map((l) => [l.id, l])),
    assets = new Map(p.mediaAssets.map((m) => [m.id, m])),
    missing = new Set(offline),
    video = s.tracks.filter((t) => t.kind === 'video' && t.visible && t.enabled !== false),
    clips = video
      .slice()
      .reverse()
      .flatMap((t) => t.clips.filter((c) => c.enabled && c.type !== 'text').map((c) => ({ t, c })))
      .sort((a, b) => a.c.startFrame - b.c.startFrame),
    titles = video.flatMap((t) => t.clips.filter((c) => c.type === 'text' && c.enabled)),
    captions = (s.captions?.tracks ?? []).flatMap((t) =>
      t.cues.filter((c) => !c.disabled).map((c) => ({ c, t }))
    ),
    docs = new Map(ai?.visualPrompts?.docs.map((d) => [d.shot, current(d)])),
    stock = new Map(ai?.stock?.links.map((x) => [x.shot, x.media])),
    jobs = new Map(ai?.images?.jobs.map((j) => [j.id, j])),
    generated = new Map(
      ai?.images?.results.filter((q) => q.status === 'Approved').map((q) => [jobs.get(q.job)?.shot, q.media])
    ),
    timeline = prod?.outputRevision ?? outputKey(p),
    board = digest([b, w?.chapters, p.scriptScenes]),
    revision = digest([
      p.id,
      p.name,
      timeline,
      board,
      prod?.revision,
      w?.settings,
      ai?.stock?.links,
      ai?.visualPrompts?.docs,
      ai?.research,
      ai?.images,
      p.mediaAssets.map((m) => [
        m.id,
        m.absolutePath,
        m.license,
        m.metadata.width,
        m.metadata.height,
        m.metadata.rotation,
        m.tags,
        m.source,
        m.preview === 'unsupported'
      ]),
      offline.slice().sort()
    ]),
    frames = contentLength(s),
    topic = prod?.topic || w?.settings.topic || p.name
  type Span = { id: string; start: number; end: number; scene?: Scene; text?: string }
  let spans: Span[] = b?.scenes.map((scene) => ({ ...scene, scene })) ?? []
  if (!spans.length)
    spans = clips.map(({ c }) => ({ id: c.id, start: c.startFrame, end: c.startFrame + c.durationFrames }))
  if (!spans.length)
    spans = captions.map(({ c }) => ({ id: c.id, start: c.startFrame, end: c.endFrame, text: c.text }))
  if (!spans.length) {
    let f = 0
    spans = p.scriptScenes.map((l) => ({ id: l.id, start: f, end: (f += l.durationFrames), text: l.script }))
  }
  if (!spans.length && w) {
    let frame = 0
    spans = Array.from(sentences.values()).map((sentence) => ({
      id: sentence.id,
      text: sentence.text,
      start: frame,
      end: (frame += Math.max(1, Math.round((sentence.text.length / 5 + sentence.pause) * fps)))
    }))
  }
  const rows = spans
    .sort((a, b) => a.start - b.start)
    .map(({ id, start, end, scene, text }, index) => {
      const parts = scene?.parts ?? [],
        refs = parts.flatMap(([key, lo, hi]) => {
          const line = lines.get(key),
            sentence = sentences.get(key)
          const studies = ai?.research?.studies ?? []
          const verified = !!(
            line?.verified &&
            sentence &&
            w &&
            !sentence.stale &&
            studies.some(
              (st) =>
                evaluate(st, w, sentence) === 'supported' &&
                currentEvidence(st, w, sentence).some(
                  (e) => line.evidence.includes(e.id) && line.sources.includes(e.source)
                )
            ) &&
            !studies.some((st) => ['conflict', 'outdated'].includes(evaluate(st, w, sentence)))
          )
          return line
            ? [
                {
                  ...line,
                  verified,
                  text: (sentence?.text ?? line.text).slice(lo, hi),
                  changed: !!sentence && sentence.text !== line.text,
                  locked: sentence?.locked
                }
              ]
            : []
        }),
        media = clips.filter(({ c }) => c.startFrame < end && c.startFrame + c.durationFrames > start),
        cues = captions.filter(({ c }) => c.startFrame < end && c.endFrame > start),
        overlays = titles.filter((c) => c.startFrame < end && c.startFrame + c.durationFrames > start),
        shots = scene?.shots ?? [],
        visual = shots.map((h) => docs.get(h.id)),
        chapter = scene?.chapter ?? s.id,
        script =
          refs
            .map((r) => r.text)
            .join(' ')
            .trim() ||
          text ||
          cues.map(({ c }) => c.text).join(' ') ||
          scene?.title ||
          '',
        protect =
          !!sentences.get(id)?.locked ||
          !!(b && scene && (scene.manual || locked(b, scene))) ||
          refs.some((r) => r.locked || r.changed) ||
          shots.some((h) => h.manual || h.review === 'Approved') ||
          media.some(({ t }) => t.locked),
        hash = digest([
          start,
          end,
          script,
          scene,
          refs,
          visual,
          media.map(({ c, t }) => [
            c,
            t.locked,
            assets.get(c.assetId ?? '')?.modifiedAt,
            missing.has(c.assetId ?? ''),
            assets.get(c.assetId ?? '')?.absolutePath,
            assets.get(c.assetId ?? '')?.bytes,
            assets.get(c.assetId ?? '')?.license
          ]),
          cues.map(({ c, t }) => [c, t.locked]),
          overlays
        ])
      return {
        id,
        start,
        end,
        index,
        chapter,
        chapterName: b?.chapters.find((x) => x.id === chapter)?.title ?? s.name,
        script,
        scene,
        seconds: (end - start) / fps,
        refs,
        media,
        cues,
        overlays,
        shots,
        visual,
        protect,
        hash
      }
    })
  const transitions = new Map(s.transitions?.map((t) => [t.incomingClipId, t])),
    edges = new Map(cuts(s).map((c) => [c.into?.id, c])),
    music = s.tracks.find((t) => t.role === 'music' && !t.muted && t.enabled !== false),
    effects = s.tracks.filter((t) => t.role === 'soundEffects'),
    narration = s.tracks.filter((t) => t.role === 'narration').flatMap((t) => t.clips)
  return {
    p,
    s,
    format,
    fps,
    prod,
    b,
    w,
    topic,
    frames,
    assets,
    missing,
    stock,
    generated,
    revision,
    timeline,
    board,
    rows,
    clips,
    video,
    transitions,
    edges,
    music,
    effects,
    narration
  }
}
export type DirectorContext = ReturnType<typeof context>
export type Row = DirectorContext['rows'][number]
