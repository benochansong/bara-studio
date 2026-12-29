import { active, type Project, type MediaAsset } from '../project'
import { seconds, frame } from '../subtitles/timing'
import { indexLines, distinct, narration, type Board, type Scene, type Shot, type Line } from './model'
import { entities } from './director'
import { type states } from './catalog'
export function spans(s: Scene) {
  let start = s.start
  return s.shots.map((h, i) => {
    const base = start
    start += h.frames
    return { h, i, start: base, end: start }
  })
}
export function catalog(p: Project, offline: string[] = []) {
  const bins = new Map(p.folders.map((b) => [b.id, b.name])),
    files = new Map(p.mediaAssets.map((m) => [m.id, m])),
    down = new Set(offline),
    used = new Map<string, number>(),
    index = new Map<string, Set<MediaAsset>>()
  const generated = new Map<string, MediaAsset[]>()
  const jobs = new Map(p.ai?.images?.jobs.map((j) => [j.id, j]))
  for (const r of p.ai?.images?.results ?? []) {
    const j = jobs.get(r.job),
      a = files.get(r.media)
    if (!a || !j?.shot || r.status === 'Rejected' || down.has(r.media)) continue
    const list = generated.get(j.shot) ?? []
    list.push(a)
    generated.set(j.shot, list)
  }
  const norm = (s: string) =>
    s
      .normalize('NFKC')
      .toLowerCase()
      .match(/[\p{L}\d]{2,}/gu) ?? []
  for (const c of active(p).tracks.flatMap((t) => t.clips))
    if (c.assetId) used.set(c.assetId, (used.get(c.assetId) ?? 0) + 1)
  for (const a of files.values()) {
    if (a.type === 'audio' || a.type === 'subtitle' || a.preview === 'unsupported' || down.has(a.id)) continue
    for (const term of norm(
      [a.name, a.originalName, a.notes, ...a.tags, bins.get(a.folderId ?? ''), a.createdAt].join(' ')
    )) {
      const g = index.get(term) ?? new Set<MediaAsset>()
      g.add(a)
      index.set(term, g)
    }
  }
  function candidates(b: Board, s: Scene, h: Shot) {
    const terms = distinct(norm([...s.keywords, s.english, h.description].join(' '))),
      found = new Map<MediaAsset, string[]>()
    for (const term of terms)
      for (const a of index.get(term) ?? []) found.set(a, [...(found.get(a) ?? []), term])
    for (const asset of generated.get(h.id) ?? []) found.set(asset, [...(found.get(asset) ?? []), 'BARA AI'])
    return [...found]
      .map(([a, matches]) => {
        const m = a.metadata,
          fit = a.type === 'image' || frame(m.duration ?? 0, b.rate) >= h.frames,
          aspect = Math.abs((m.width ?? 0) / (m.height || 1) - b.width / b.height) < 0.1,
          hd = (m.width ?? 0) >= b.width,
          uses = used.get(a.id) ?? 0
        return {
          id: a.id,
          name: a.name,
          matches,
          fit,
          aspect,
          hd,
          uses,
          score:
            matches.length * 5 +
            Number(fit) * 3 +
            Number(aspect) +
            Number(hd) +
            Number(!!a.license) -
            Math.min(uses, 4)
        }
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
  }
  return { files, down, candidates }
}
export function production(b: Board, s: Scene, h: Shot, start: number, map: Map<string, Line>) {
  const ls = s.parts.map(([v]) => map.get(v)!),
    text = narration(map, s),
    profile = b.profile,
    duration = seconds(h.frames, b.rate),
    ratio =
      b.settings.style === 'Shorts'
        ? '9:16'
        : b.width / b.height === 16 / 9
          ? '16:9'
          : b.width + ':' + b.height,
    subject = s.keywords[0] || s.title,
    ko = b.settings.lang === 'ko',
    simulation = h.visual === '3D Simulation',
    chart = ['Chart', 'Number Counter', 'Comparison Table'].includes(h.visual),
    geo = h.visual === 'Map',
    generated = h.visual.startsWith('AI '),
    data = distinct(ls.flatMap((l) => l.data)),
    references = distinct([...ls.flatMap((l) => l.sources), ...h.sources]),
    intensity = h.intensity,
    staticShot = h.motion === 'Static',
    environment =
      profile.environment ||
      profile.locations ||
      (/공장|설비/.test(text)
        ? 'Factory'
        : /거리|도시/.test(text)
          ? 'Street'
          : /사무|직장/.test(text)
            ? 'Office'
            : /연구/.test(text)
              ? 'Laboratory'
              : /자연|숲/.test(text)
                ? 'Nature'
                : /서버|데이터센터/.test(text)
                  ? 'Data center'
                  : 'Room tone'),
    common = { sceneId: s.id, shotId: h.id },
    englishKeywords = s.english
      .split(/[,;]/)
      .map((v) => v.trim())
      .filter(Boolean),
    excluded = ['watermark', 'logo', 'misleading reenactment', 'false statistics'],
    keyword = ls.flatMap((l) => l.words).find(([w]) => s.keywords.some((t) => w.includes(t))),
    anchor = keyword ? frame(keyword[1], b.rate) : start
  const graphic = {
    ...common,
    eventType: h.graphic,
    templateId: h.graphic,
    sentenceId: ls[0]?.id,
    keywordId: s.keywords.indexOf(subject),
    anchorTime: anchor >= start && anchor < start + h.frames ? anchor : start,
    duration: Math.min(duration, 3),
    text: subject,
    dataReference: data,
    sourceReference: references,
    placement: 'Upper third',
    intensity: s.priority
  }
  return {
    reason: [...s.roles, s.footage, b.settings.style],
    alternatives:
      s.footage === 'Required'
        ? ['Document Highlight', 'Reconstruction']
        : simulation
          ? ['Technical Diagram', 'Motion Graphics']
          : chart
            ? ['Infographic', 'Document Highlight']
            : ['Stock Video', 'AI Image', 'Still Image'],
    requiresGeneration: generated || simulation,
    requiresOriginal: s.footage === 'Required',
    requiresSource: ls.some((l) => l.claims.length && !l.verified) || s.footage === 'Required',
    sourceIds: references,
    evidence: distinct(ls.flatMap((l) => l.evidence)),
    datasets: data,
    stock: {
      ...common,
      mediaType: h.visual,
      primaryKeywords: s.keywords.slice(0, 3),
      secondaryKeywords: s.keywords.slice(3),
      englishKeywords,
      action: s.keywords[1],
      environment,
      equipment: profile.objects || s.keywords[2],
      shot: h.camera,
      mood: b.settings.style,
      excludedKeywords: excluded,
      orientation: ratio,
      minimumDuration: duration,
      preferredResolution: [b.width, b.height],
      preferredFrameRate: b.rate,
      licenseRequirements: 'Check usage, attribution and modification rights',
      visualStyle: profile.style
    },
    image: {
      ...common,
      title: s.title,
      narration: text,
      description: h.description,
      mainSubject: subject,
      secondarySubject: s.keywords[1],
      environment,
      timeOfDay: /밤|퇴근/.test(text) ? 'Evening' : 'Day',
      weather: /비가/.test(text) ? 'Rain' : 'Unspecified',
      lighting: profile.lighting,
      cameraAngle: h.angle,
      distance: h.camera,
      motion: h.motion,
      composition: 'Reserve lower 20% for subtitles',
      palette: profile.palette,
      mood: b.settings.style,
      period: profile.period,
      style: s.exception || profile.style,
      aspectRatio: ratio,
      character: profile.characters,
      details: s.keywords,
      excluded,
      profile,
      sourceIds: references
    },
    chart: chart
      ? {
          kind: /연봉|임금/.test(text)
            ? 'Horizontal Bar'
            : /추세|성장/.test(text)
              ? 'Line'
              : /비율|점유/.test(text)
                ? 'Donut'
                : /비교/.test(text)
                  ? 'Comparison Table'
                  : /연도/.test(text)
                    ? 'Timeline'
                    : 'Counter',
          status: data.length ? 'Linked' : 'Missing Data',
          data
        }
      : undefined,
    map: geo
      ? {
          kind: /산업단지/.test(text) ? 'Industrial Complex' : /경로|이동/.test(text) ? 'Route' : 'Marker',
          steps: ['Country', 'Regional', 'City', 'Marker', 'Infographic'],
          places: entities(text),
          license: 'Review',
          sources: references
        }
      : undefined,
    simulation: simulation
      ? {
          type: 'Visual reconstruction',
          object: subject,
          environment,
          count: 1,
          models: s.keywords,
          material: profile.objects || 'Confirm with reference',
          path: h.motion,
          action: h.description,
          physics: 'Not calculated',
          duration,
          accuracy: 'Technical review required',
          sources: references
        }
      : undefined,
    motion: {
      kind: h.motion,
      intensity,
      from: [0.5, 0.5],
      to: h.focus,
      startScale: h.motion === 'Slow Zoom Out' ? 1 + intensity : 1,
      endScale: h.motion === 'Slow Zoom In' ? 1 + intensity : 1,
      duration,
      easing: 'Ease In Out',
      lock: !staticShot,
      requires3D: ['Dolly', 'Orbit', 'Tracking'].includes(h.motion)
    },
    transition: { kind: h.transition, seconds: h.transition === 'Cut' ? 0 : h.fade, fallback: 'Cut' },
    graphic,
    audio: {
      narration: s.priority,
      mood: b.settings.style === 'Growth' ? (ko ? '따뜻하고 차분한' : 'Warm and calm') : b.settings.style,
      ambient: environment,
      effect: h.sound,
      intensity: s.priority === 'Critical' ? 0.5 : 0.25,
      silence: s.parts.length === 0,
      transition: 'Fade',
      duck: !!s.parts.length,
      asset: h.audio
    }
  }
}
export type Status = (typeof states)[number]
export function review(p: Project, b: Board, offline: string[] = []) {
  const idx = catalog(p, offline),
    map = indexLines(b),
    links = new Set(
      active(p).tracks.flatMap((t) =>
        t.clips.map((c) => (c.metadata?.shot ? c.metadata.shot + ':' + c.assetId : c.id))
      )
    ),
    known = new Set(p.ai?.research?.studies.flatMap((s) => s.sources.map((v) => v.id)))
  const pending = new Set(p.ai?.images?.results.filter((r) => r.status !== 'Approved').map((r) => r.media))
  const items = b.scenes.flatMap((s, number) =>
    spans(s).map(({ h, i, start, end }) => {
      const selected = idx.files.get(h.asset),
        candidates = idx.candidates(b, s, h),
        plan = production(b, s, h, start, map)
      const unsuitable =
        selected &&
        (pending.has(selected.id) ||
          p.ai?.stock?.records.some(
            (x) =>
              x.media === selected.id &&
              (!x.license.checked || x.license.state !== 'Confirmed for Intended Use')
          ) ||
          selected.preview === 'unsupported' ||
          !['image', 'video'].includes(selected.type) ||
          (selected.type === 'video' && frame(selected.metadata.duration ?? 0, b.rate) < h.frames) ||
          (s.footage === 'Required' &&
            (selected.source.type !== 'local' || selected.type !== 'video' || h.disclosure !== 'Original')))
      const status: Status = h.asset
        ? !selected || idx.down.has(h.asset)
          ? 'Offline'
          : unsuitable
            ? 'Needs Replacement'
            : links.has(h.id + ':' + h.asset) || links.has('sb-' + h.id)
              ? 'Linked'
              : h.review === 'Approved'
                ? 'Approved'
                : 'Selected'
        : candidates.length
          ? 'Candidate Available'
          : plan.requiresGeneration
            ? 'Generation Required'
            : h.visual === 'Stock Video'
              ? 'Search Required'
              : s.footage === 'Required'
                ? 'Missing'
                : 'Planned'
      const ready = ['Approved', 'Linked', 'Selected'].includes(status)
      return {
        s,
        h,
        number,
        i,
        start,
        end,
        plan,
        candidates,
        selected,
        ready,
        status,
        license: selected?.license || selected?.source.usage || '',
        sources: plan.sourceIds.filter((v) => known.has(v))
      }
    })
  )
  const byScene = new Map<string, typeof items>(),
    types = new Map<string, number>(),
    readyFiles = new Set<string>()
  let frames = 0,
    placements = 0
  for (const v of items) {
    const list = byScene.get(v.s.id) ?? []
    list.push(v)
    byScene.set(v.s.id, list)
    if (v.ready) {
      placements++
      frames += v.h.frames
      readyFiles.add(v.h.asset)
    }
    if (!v.i) types.set(v.h.visual, 1 + (types.get(v.h.visual) ?? 0))
  }
  const complete = [...byScene.values()].filter((list) => list.every((v) => v.ready)).length
  return {
    items,
    byScene,
    map,
    types,
    statistics: {
      scenes: b.scenes.length,
      shots: items.length,
      complete,
      placements,
      unique: readyFiles.size,
      missing: items.length - placements,
      uncovered: b.total - frames,
      timePercent: (100 * frames) / b.total,
      scenePercent: (100 * complete) / b.scenes.length,
      check: items.filter((v) => v.plan.requiresSource).length
    }
  }
}
export type Report = ReturnType<typeof review>
