import { digest } from '../duck/model'
import { channelFor } from '../mixer/board'
import { measure } from '../transitions/timing'
import { standard } from '../transitions/registry'
import { analyze, purpose } from './analysis'
import type { DirectorContext, Row } from './context'
import { decision, settings, version, type Decision, type Settings, type Version } from './model'
import { strength, setStyle } from './presets'
export const uid = (value: unknown) => 'dir-' + digest(value).replaceAll('/', '-')
export function save(x: DirectorContext, c: Settings, name: string, created = Date.now()): Version {
  const config = settings.parse(c)
  return version.parse({
    v: 1,
    id: uid([x.revision, config]),
    name,
    created,
    project: x.p.id,
    sequence: x.s.id,
    revision: x.revision,
    config,
    approved: [],
    rejected: [],
    hashes: Object.fromEntries(x.rows.map((r) => [r.id, r.hash]))
  })
}
export function changed(x: DirectorContext, v: Version) {
  return x.rows.filter((r) => v.hashes[r.id] !== r.hash).map((r) => r.id)
}
export const protectedRow = (r: Row, c: Settings) => !!(r.protect || c.tune[r.id]?.lock)
export const validAsset = (x: DirectorContext, id: string) => {
  const m = x.assets.get(id)
  return !!m && !!m.absolutePath && !x.missing.has(id) && m.preview !== 'unsupported'
}
function scene(x: DirectorContext, r: Row, v: Version, yes: Set<string>, no: Set<string>) {
  const overrides = v.config.tune[r.id] ?? {},
    t = overrides.source && overrides.source !== r.hash ? { lock: overrides.lock } : overrides,
    c = t.style ? setStyle(v.config, t.style) : v.config,
    l = t.styleSettings ?? c.levels,
    level = t.level ?? l.overall,
    a = analyze(x, r, { ...c, levels: l }, t),
    { index: i, id, start, end, seconds, media, shots } = r,
    locked = protectedRow(r, c),
    invalid = start < 0 || seconds <= 0 || end > x.frames,
    prev = x.rows[i - 1],
    portrait = x.format.height > x.format.width,
    actions: Decision[] = [],
    warnings: string[] = [],
    warn = (s: string) => warnings.push(s),
    weight = (k: keyof typeof l) => strength(l[k], level)
  function add(
    kind: Decision['kind'],
    gate: Decision['gate'],
    reason: string,
    before: string,
    after: string,
    priority: Decision['priority'] = 'Normal',
    method: Decision['method'] = 'review',
    target = id,
    dependencies: string[] = [],
    shot = shots[0]?.id ?? id
  ) {
    if (!c.enabled[gate] || t.ignore?.includes(gate)) return
    const key = uid([id, shot, kind, target, after, r.hash, reason, dependencies])
    actions.push({
      id: key,
      scene: id,
      shot,
      kind,
      gate,
      before: before.slice(0, 500),
      after: after.slice(0, 500),
      reason,
      evidence: [a.role, a.importance, seconds.toFixed(2) + 's', ...a.sources, r.script]
        .join(' · ')
        .slice(0, 600),
      method: locked || invalid || level === 0 ? 'review' : method,
      target,
      dependencies,
      priority,
      status: no.has(key) ? 'Rejected' : yes.has(key) ? 'Approved' : 'Pending',
      revision: v.revision,
      cost: 0,
      created: v.created
    })
  }
  if (invalid) warn('range')
  if (locked) warn('locked')
  if (!r.script) warn('script')
  if (r.refs.some((l) => l.changed)) warn('changed')
  if (a.dense) warn('dense')
  if (!a.readable) warn('read')
  if (a.blocked) warn('verify')
  if (r.overlays.length > 1 || (r.overlays.length && r.cues.some(({ c }) => c.position))) warn('collision')
  if (
    r.refs.some(
      (l) =>
        l.real &&
        (l.start * x.fps < start - 2 || l.end * x.fps > end + 2) &&
        !r.scene?.parts.some(([key, lo]) => key === l.id && lo)
    )
  )
    warn('sync')
  if (!media.length || media.some(({ c }) => !validAsset(x, c.assetId ?? ''))) warn('missing')
  if (prev && prev.end !== start) warn('bridge')
  if (prev && prev.script && prev.script === r.script) warn('repeatText')
  if (seconds > a.target * 1.5 || seconds < a.target * 0.48 || (a.dense && seconds < a.target)) {
    warn('pace')
    add(
      seconds > a.target * 1.5 ? 'InsertBroll' : 'ChangeDuration',
      'duration',
      a.dense ? 'dense' : 'pace',
      seconds.toFixed(1) + 's',
      a.target + 's',
      a.dense ? 'High' : 'Normal'
    )
  }
  if (a.last && a.gap < (c.pause ?? 0.4) && c.pause !== 0)
    add('InsertPause', 'duration', 'pause', a.gap.toFixed(2) + 's', (c.pause ?? 0.4) + 's')
  const real = r.scene?.footage === 'Required',
    refs = r.visual.filter(Boolean)
  if (
    real &&
    !media.some(
      ({ c }) =>
        c.type === 'video' &&
        x.assets.get(c.assetId)?.source.type !== 'aiGenerated' &&
        !!x.assets.get(c.assetId)?.license
    )
  )
    warn('footage')
  if (!t.continuity && refs.some((d) => d?.style !== prev?.visual[0]?.style) && prev?.visual[0]) warn('look')
  if (
    !t.continuity &&
    refs.some(
      (d) =>
        d?.profiles.length &&
        prev?.visual[0]?.profiles.length &&
        !prev.visual[0].profiles.some((h) => d.profiles.includes(h))
    )
  )
    warn('character')
  if (/Emotional|Development/.test(c.style) && !refs.some((d) => d?.profiles.length)) warn('identity')
  if (warnings.includes('missing') || warnings.includes('footage'))
    add(
      'RequestNewAsset',
      'media',
      real ? 'footage' : 'missing',
      '—',
      r.scene?.title || r.script,
      media.length ? 'High' : 'Critical'
    )
  for (const h of shots.slice(media.length)) {
    const candidate = [h.asset, x.stock.get(h.id), x.generated.get(h.id)].find((m) => m && validAsset(x, m))
    add(
      candidate ? 'InsertBroll' : 'RequestNewAsset',
      'media',
      candidate ? 'match' : 'missing',
      '—',
      candidate ? x.assets.get(candidate)!.name : h.description,
      'High',
      'review',
      h.id,
      candidate ? [candidate] : [],
      h.id
    )
    if (!candidate)
      add('RequestUserReview', 'camera', 'crop', h.camera, h.motion, 'Creative', 'review', h.id, [], h.id)
  }
  const cameras = media.map(({ c: clip, t: track }, j) => {
    const m = x.assets.get(clip.assetId ?? ''),
      h = shots[j],
      at = clip.startFrame,
      duration = clip.durationFrames,
      owned = at >= start && at + duration <= end,
      manual = !!(
        clip.keyframes.length ||
        clip.animation ||
        clip.transform.animate ||
        clip.camera ||
        clip.transform.rotation ||
        clip.transform.left ||
        clip.transform.right ||
        clip.transform.top ||
        clip.transform.bottom ||
        clip.transform.x ||
        clip.transform.y ||
        clip.transform.scaleX !== 100 ||
        clip.transform.scaleY !== 100
      ),
      focus = h?.focus ?? [0.5, 0.5],
      risk =
        !!(
          m?.metadata.width &&
          m.metadata.height &&
          Math.abs(Math.log(m.metadata.width / m.metadata.height / (x.format.width / x.format.height))) > 0.24
        ) || focus.some((n) => n < 0.19 || n > 0.81),
      usable = !!m && validAsset(x, m.id) && owned && !track.locked && !manual,
      repeat = prev?.media.some(({ c }) => c.assetId === clip.assetId),
      cam = weight('camera'),
      routes = l.mood > 60 ? [10, 16, 11, 17] : [0, 3, 1, 4, 2, 5],
      route = routes[(i + j + Math.floor(l.creativity / 30)) % routes.length],
      speed =
        cam < 22 ? 'minimal' : cam < 44 ? 'subtle' : cam < 72 || duration < 4 * x.fps ? 'normal' : 'dynamic',
      key = h?.id ?? clip.id
    if (risk) warn('crop')
    if (repeat && !t.continuity && (!r.scene || r.scene.repeat === 'Auto'))
      warn(clip.type === 'video' ? 'repeatVideo' : 'repeatImage')
    if (
      clip.camera &&
      x.rows.slice(Math.max(0, i - 3), i).filter((o) => o.media[0]?.c.camera?.preset === clip.camera?.preset)
        .length === 3
    )
      warn('motion')
    if (
      cam &&
      duration >= x.fps * 1.5 &&
      clip.type === 'image' &&
      !manual &&
      (a.major || repeat || ((i % 100) * 37) % 100 < l.variation + 20)
    )
      add(
        'AdjustCamera',
        'camera',
        risk ? 'crop' : repeat ? 'repeatImage' : 'motionPlan',
        '—',
        route + ' ' + speed,
        'Normal',
        usable && !risk ? 'camera' : 'review',
        clip.id,
        [track.id, clip.assetId],
        key
      )
    const candidates = [...new Set([h?.asset, x.stock.get(key), x.generated.get(key), t.media])].filter(
      (id): id is string => !!id && id !== m?.id && validAsset(x, id)
    )
    for (const asset of candidates) {
      const item = x.assets.get(asset)!
      add(
        'ReplaceMedia',
        'replace',
        'match',
        m?.name || '—',
        item.name,
        'High',
        usable &&
          clip.type === 'image' &&
          item.type === 'image' &&
          t.media === asset &&
          !real &&
          item.source.type === 'local' &&
          !!item.license
          ? 'media'
          : 'review',
        clip.id,
        [track.id, asset, clip.assetId ?? 'none'],
        key
      )
    }
    const edge = x.edges.get(clip.id),
      tr = x.transitions.get(clip.id)
    if (
      tr &&
      x.rows
        .slice(Math.max(i - 3, 0), i)
        .filter((y) => x.transitions.get(y.media[0]?.c.id)?.presetId === tr.presetId).length === 3
    )
      warn('repeatedFx')
    if (
      !tr &&
      edge?.out &&
      !x.s.excludedCuts?.includes(edge.key) &&
      owned &&
      prev &&
      !protectedRow(prev, c) &&
      edge.frame === start &&
      prev.media.some((y) => y.c.id === edge.out?.id && y.c.startFrame >= prev.start) &&
      weight('transition') >= 12 &&
      (a.first || i % Math.max(2, 5 - Math.floor(weight('transition') / 27)) === 0)
    ) {
      const fx = l.drama >= 65 && l.speed > 65 ? (i % 4 ? 11 : 15) : i % 2 ? 1 : 8,
        n = Math.max(3, Math.round(x.fps * (0.17 + weight('transition') * 0.004))),
        recipe = { ...standard(fx, x.fps), durationFrames: n }
      if (measure(x.p, edge, recipe).duration !== n) warn('handles')
      else
        add(
          'ChangeTransition',
          'transition',
          a.first ? 'chapter' : 'flow',
          'Cut',
          fx + ' · ' + n + 'f',
          'Normal',
          'transition',
          clip.id,
          [track.id, edge.out.id],
          key
        )
    }
    return {
      shot: key,
      subject: h?.description || a.keyword,
      region: null,
      focus,
      angle: h?.angle,
      position: h?.camera ?? (a.first ? 'Wide' : 'Detail'),
      route,
      speed,
      duration,
      easing: route < 6 ? 'linear' : 'ease-in-out',
      strength: cam,
      safe: !risk,
      resolution: [m?.metadata.width, m?.metadata.height],
      source: [clip.sourceInFrame, clip.sourceOutFrame],
      transition: tr?.presetId,
      manual,
      locked: locked || track.locked,
      candidates
    }
  })
  const free = x.video.find(
      (track) =>
        !track.locked &&
        media.length &&
        x.video.indexOf(track) < x.video.indexOf(media[0].t) &&
        !track.clips.some((c) => c.startFrame < end && c.startFrame + c.durationFrames > start)
    ),
    density = weight('graphics')
  if (
    density > 0 &&
    a.keyword &&
    seconds > 1.6 &&
    !a.dense &&
    !r.overlays.length &&
    (a.major || i % Math.max(2, 7 - Math.ceil(density / 18)) === 1) &&
    !r.cues.some(({ c }) => c.position || c.styleOverrides)
  ) {
    const kind = a.first ? 'AddTitle' : a.numbers.length || i % 2 ? 'AddGraphic' : 'HighlightKeyword'
    add(
      kind,
      'graphics',
      a.verified && a.numbers.length ? 'evidence' : 'key',
      '—',
      a.keyword,
      a.major ? 'High' : 'Creative',
      free ? 'graphic' : 'review',
      free?.id ?? id
    )
  }
  if (weight('subtitle') > 12)
    for (const { c: q, t: track } of r.cues) {
      if (
        !track.locked &&
        track.enabled &&
        track.visible &&
        track.role !== 'accessibility' &&
        !track.custom &&
        !track.highlight &&
        !q.highlight &&
        !q.locked &&
        !q.disabled &&
        q.generated &&
        !q.reviewed &&
        !q.styleOverrides &&
        !q.animation &&
        !q.textRuns?.length &&
        q.wordTimings?.length &&
        (q.startFrame >= start ||
          (prev && !protectedRow(prev, c) && q.startFrame >= start - Math.ceil(x.fps * 0.1))) &&
        q.endFrame <= end &&
        q.endFrame > start + 3 &&
        !a.blocked &&
        (a.major || weight('subtitle') > 54)
      )
        add(
          'AdjustSubtitle',
          'subtitle',
          'words',
          '—',
          l.subtitle > 75 ? '#ffdf68' : '#79e8dd',
          'Normal',
          'caption',
          q.id,
          [track.id]
        )
    }
  const music = x.music,
    ch = music && channelFor(music)
  const mix = x.s.autoMix
  if (!music?.clips.length) warn('music')
  else if (
    ch &&
    !music.locked &&
    !music.automation?.length &&
    !mix?.config.roles.some((a) => a.id === music.id && a.protect) &&
    !mix?.protections.some(
      (q) =>
        q.id === music.id && q.startSample < (end / x.fps) * mix.hz && q.endSample > (start / x.fps) * mix.hz
    ) &&
    ch.mode === 'read' &&
    !ch.lanes.some((h) => h.path === 'fader') &&
    level > 0 &&
    l.music &&
    seconds >= 1 &&
    (a.major || a.dense || a.intensity > 65) &&
    music.clips.some((q) => q.enabled && q.startFrame < end && q.startFrame + q.durationFrames > start) &&
    x.narration.some((q) => q.enabled && q.startFrame < end && q.startFrame + q.durationFrames > start)
  ) {
    add(
      'AdjustAudio',
      'music',
      'clarity',
      String(ch.faderDb),
      String(-Math.max(1, Math.round((100 - l.music) * 0.07))),
      'Normal',
      'music',
      music.id
    )
  }
  if (
    weight('sfx') > 0 &&
    (a.first || t.accent) &&
    !x.effects.some((t) => t.clips.some((q) => q.startFrame < end && q.startFrame + q.durationFrames > start))
  ) {
    const fx = x.effects.find((t) => !t.locked && t.enabled !== false && !t.muted),
      m = x.assets.get(t.accent ?? '')
    const duration = m?.metadata.duration ?? 0
    if (
      fx &&
      m &&
      validAsset(x, m.id) &&
      m.type === 'audio' &&
      m.source.type === 'local' &&
      m.license.trim() &&
      duration >= 0.1 &&
      duration <= Math.min(seconds, 3) &&
      !x.s.autoMix?.config.enabled
    )
      add('InsertSFX', 'sfx', 'accent', '—', m.name, 'Creative', 'sfx', fx.id, [m.id])
    else if (weight('sfx') >= 22) add('InsertSFX', 'sfx', 'accent', '—', a.role, 'Creative')
  }
  if (a.blocked) add('RequestUserReview', 'graphics', 'verify', a.numbers.join(' '), '—', 'High')
  if (c.enabled.color && c.look && a.last)
    add('RequestUserReview', 'color', 'look', x.prod?.look || '—', c.look, 'Creative')
  if (!actions.length) add('Keep', 'duration', 'keep', '—', '—')
  return {
    id,
    index: i,
    start,
    end,
    chapter: r.chapter,
    locked,
    analysis: a,
    cameras,
    warnings: [...new Set(warnings)],
    actions,
    style: c.style,
    level,
    portrait,
    model: t.model,
    provider: t.provider
  }
}
// Inspector cache only. Compilation always regenerates trusted rows.
export type SceneCache = Map<string, { key: string; value: ReturnType<typeof scene> }>
export function plan(x: DirectorContext, input: Version, cache?: SceneCache) {
  const v = version.parse(input)
  if (
    x.p.id !== v.project ||
    x.s.id !== v.sequence ||
    x.revision !== v.revision ||
    v.id !== uid([x.revision, v.config])
  )
    throw Error('stale')
  const yes = new Set(v.approved),
    no = new Set(v.rejected),
    base = cache ? uid([x.revision, { ...v.config, tune: undefined }]) : '',
    scenes = x.rows.map((r) => {
      if (!cache) return scene(x, r, v, yes, no)
      const key = uid([base, v.config.tune[r.id], v.config.tune[x.rows[r.index - 1]?.id]?.lock])
      const old = cache.get(r.id)
      if (old?.key === key)
        return {
          ...old.value,
          actions: old.value.actions.map((a): Decision => ({
            ...a,
            created: v.created,
            status: yes.has(a.id) ? 'Approved' : no.has(a.id) ? 'Rejected' : 'Pending'
          }))
        }
      const value = scene(x, r, v, yes, no)
      cache.set(r.id, { key, value })
      return value
    }),
    actions = scenes.flatMap((s) => s.actions),
    ids = new Set(actions.map((a) => a.id))
  if (ids.size !== actions.length || actions.some((a) => yes.has(a.id) && no.has(a.id)))
    throw Error('conflict')
  const n = scenes.length,
    total = x.frames / x.fps,
    lengths = x.clips.map(({ c }) => c.durationFrames / x.fps)
  return {
    version: v,
    production: x.prod?.production,
    board: x.board,
    timeline: x.timeline,
    topic: x.topic,
    purpose: purpose(x, v.config),
    scenes,
    actions,
    seconds: total,
    mean: n ? total / n : 0,
    cutRate: total ? (Math.max(0, lengths.length - 1) * 60) / total : 0,
    averageShot: lengths.length ? lengths.reduce((a, b) => a + b, 0) / lengths.length : 0,
    opening: [...new Set([v.config.intro ?? 'Question', 'Cinematic', 'Minimal', 'Question'])]
      .slice(0, 3)
      .map((type, i) => ({
        type,
        subject: [x.rows[0]?.script, x.topic, x.rows[0]?.chapterName][i],
        seconds: v.config.opening
      })),
    cost: 0
  }
}
export type DirectorPlan = ReturnType<typeof plan>
export const validate = (x: DirectorContext, v: Version) => decision.array().parse(plan(x, v).actions)
