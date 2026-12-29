import type { Board } from '../mixer/schema'
import { source, target, type Role, type DuckingConfig, type Relation } from './model'
export const names = [
  'YouTube Standard',
  'YouTube Narration',
  'YouTube Documentary',
  'YouTube Education',
  'YouTube Shorts',
  'Economic News',
  'Financial Report',
  'Technology Review',
  'Industrial Information',
  'Ranking Content',
  'Interview',
  'Podcast',
  'Lecture',
  'Single Speaker',
  'Multiple Speakers',
  'Cinematic Dialogue',
  'Cinematic Action',
  'Emotional Scene',
  'Suspense Scene',
  'Epic Trailer',
  'Game Commentary',
  'Animation',
  'Travel Video',
  'Nature Documentary',
  'Product Review',
  'Broadcast Voice',
  'Corporate Presentation',
  'Online Course',
  'Voice Over',
  'Premium Documentary'
]
const timing = [
  [11, 5, 4, 160, 300, 850, 120],
  [12, 6, 4, 200, 350, 900, 150],
  [10, 4, 3, 300, 450, 1200, 250],
  [16, 8, 5, 200, 500, 1000, 200],
  [8, 5, 3, 80, 150, 350, 80],
  [15, 8, 6, 150, 400, 800, 200],
  [14, 7, 6, 170, 430, 920, 180],
  [11, 6, 5, 110, 250, 740, 110],
  [13, 8, 6, 170, 380, 950, 160],
  [10, 5, 3, 150, 250, 650, 120],
  [14, 6, 5, 210, 520, 1200, 180],
  [17, 9, 7, 230, 610, 1500, 190],
  [18, 8, 7, 250, 750, 1400, 230],
  [13, 6, 5, 200, 360, 900, 160],
  [16, 7, 6, 150, 550, 1150, 200],
  [9, 3, 2, 330, 480, 1600, 260],
  [7, 4, 2, 100, 230, 480, 100],
  [9, 2, 2, 440, 620, 2000, 400],
  [7, 3, 1, 380, 750, 2200, 320],
  [6, 4, 2, 90, 180, 420, 90],
  [10, 6, 5, 90, 220, 510, 100],
  [9, 5, 3, 115, 260, 690, 130],
  [8, 3, 3, 260, 390, 1050, 210],
  [11, 2, 2, 350, 600, 1700, 250],
  [12, 6, 6, 145, 290, 700, 140],
  [15, 9, 7, 130, 480, 840, 160],
  [14, 7, 5, 240, 500, 1100, 200],
  [17, 8, 6, 200, 650, 1250, 190],
  [14, 6, 4, 190, 410, 1050, 170],
  [11, 4, 2, 360, 540, 1450, 300]
]
export function initialRoles(b: Board): Role[] {
  return b.channels
    .filter((c) => c.type !== 'master')
    .map((c) => {
      const kind: Role['kind'] =
        c.type !== 'track'
          ? 'off'
          : c.role === 'music'
            ? 'music'
            : c.role === 'ambience'
              ? 'ambient'
              : ['interview', 'dialogue'].includes(c.role)
                ? 'dialogue'
                : ['narration', 'voiceOver'].includes(c.role)
                  ? 'voice'
                  : c.role === 'custom'
                    ? 'off'
                    : 'effects'
      return {
        kind,
        id: c.id,
        priority: kind === 'ambient' ? 4 : kind === 'dialogue' || kind === 'voice' ? 1 : 3,
        protect: c.locked,
        level: true,
        trim: 0
      }
    })
}
export const productionName = 'Production Voice'
export function productionDuck(roles: Role[]): DuckingConfig {
  return {
    ...preset(roles),
    id: productionName,
    holdMs: 250,
    releaseMs: 600,
    preRollMs: 100,
    lookaheadMs: 100
  }
}
export function preset(roles: Role[], i = 1): DuckingConfig {
  const [music, ambient, effects, attackMs, holdMs, releaseMs, preRollMs] = timing[i],
    speech = (i >= 10 && i < 15) || i >= 25
  return {
    schemaVersion: 1,
    id: names[i],
    enabled: true,
    mode: 'offline',
    roles,
    overrides: [],
    links: [],
    detectionMode: 'adaptive',
    thresholdDb: speech ? -39 : -35,
    sensitivity: speech ? 60 : 50,
    noiseFloor: true,
    minimumSpeechMs: 120,
    minimumSilenceMs: 350,
    windowMs: 20,
    hopMs: 10,
    smoothingMs: 10,
    hysteresisDb: 4,
    ignoreClicks: true,
    merge: true,
    attackMs,
    holdMs,
    releaseMs,
    preRollMs,
    postRollMs: 200,
    lookaheadMs: 5,
    maximumReductionDb: Math.max(12, music),
    curveType: 'smooth',
    recoveryCurve: 'smooth',
    delayMs: 0,
    recovery: 100,
    shortPauseMs: 300,
    longPauseMs: 2000,
    sceneEnd: false,
    music,
    ambient,
    effects,
    ambientFloor: -60,
    ambientRelease: 0,
    wholeEffect: false,
    combine: 'maximum',
    sideThreshold: -30,
    ratio: 4,
    knee: 4,
    detector: 'rms',
    detectionFilter: 'off',
    frequency: 1000,
    q: 0.707,
    filterGain: 0,
    slope: 12,
    selective: 'full',
    low: 250,
    high: 4000,
    center: 1600,
    bandQ: 1,
    strength: speech ? 80 : 55,
    targetVoice: -20,
    boost: speech ? 10 : 6,
    cut: 10,
    levelSmooth: 60,
    segmentMs: 3000,
    preserve: 25,
    protectNoise: true,
    enhancement: 'Off',
    wet: [100, 100, 100, 0, 100, 0, 100],
    output: 0,
    match: true,
    target: i === 25 ? -23 : i >= 15 && i <= 19 ? -18 : speech ? -16 : -14,
    ceiling: -1,
    protectPeak: true,
    limit: false,
    automationPolicy: 'regenerate'
  }
}
export function relations(c: DuckingConfig) {
  const links: Relation[] = []
  for (const s of c.roles.filter(source))
    for (const t of c.roles.filter(target)) {
      if (s.priority >= t.priority) continue
      const a = t.kind === 'ambient' ? c.ambient : t.kind === 'effects' ? c.effects : c.music
      const depth =
        s.kind === 'important' ? Math.min(a, 3) : s.kind === 'dialogue' ? Math.round((a * 5) / 6) : a
      links.push(
        c.links.find((l) => l.source === s.id && l.target === t.id) ?? {
          source: s.id,
          target: t.id,
          depth,
          weight: 1
        }
      )
    }
  return links
}
