import { type Recipe, recipe, note } from './model'
import { generatedNames } from './labels'
export const sampleRate = 48000
const pi = Math.PI * 2,
  sin = (phase: number) => Math.sin(pi * phase)
export function random(seed: number) {
  let s = seed >>> 0
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296
}
// duration in seconds, sweep endpoints, noise mix, decay shape, staggered notes
const fx = [
  [0.085, 1250, 550, 0.12, 12, 1],
  [0.08, 2550, 680, 0.36, 16, 1],
  [0.14, 700, 280, 0.2, 7, 1],
  [0.135, 355, 890, 0.14, 10, 1],
  [0.24, 530, 1020, 0.02, 5, 2],
  [0.27, 950, 445, 0.03, 5, 2],
  [0.68, 890, 1340, 0, 4, 2],
  [0.76, 524, 1050, 0, 3, 3],
  [0.52, 226, 175, 0.13, 4, 2],
  [0.19, 345, 1640, 0.03, 11, 1],
  [0.36, 660, 3300, 0.88, 3, 1],
  [1.38, 430, 5500, 0.94, 3, 1],
  [1.1, 285, 1840, 0.74, 2, 1],
  [0.43, 760, 6400, 0.79, 5, 1],
  [1.27, 5800, 370, 0.87, 2, 1],
  [0.87, 180, 1730, 0.42, 2, 1],
  [0.96, 1250, 95, 0.48, 2, 1],
  [1.13, 270, 2930, 0.5, 4, 4],
  [1.72, 370, 1740, 0.99, 2, 1],
  [1.44, 480, 34, 0.25, 3, 1],
  [0.46, 125, 55, 0.12, 6, 1],
  [0.64, 310, 54, 0.4, 10, 1],
  [1.27, 148, 38, 0.05, 7, 1],
  [2.65, 87, 30, 0.21, 5, 1],
  [0.53, 166, 64, 0.65, 11, 1],
  [1.83, 1120, 845, 0.31, 6, 1],
  [0.78, 222, 70, 0.59, 7, 3],
  [2.84, 240, 40, 0.43, 9, 1],
  [0.61, 80, 32, 0.13, 9, 1],
  [0.31, 1850, 350, 0.66, 15, 1],
  [1.5, 196, 784, 0.05, 4, 4],
  [2.15, 293, 1172, 0.06, 3, 5],
  [0.21, 1250, 980, 0.045, 9, 1],
  [1.08, 522, 1568, 0.02, 5, 7],
  [0.105, 2100, 1290, 0.26, 13, 1],
  [1.12, 660, 1318, 0, 3, 3],
  [1.94, 392, 1568, 0, 2, 5],
  [1.35, 590, 1180, 0.02, 4, 4],
  [2.01, 220, 882, 0.15, 3, 3],
  [1.8, 988, 990, 0.025, 5, 1],
  [0.29, 880, 882, 0.01, 3, 1],
  [1.49, 270, 1070, 0.03, 2, 4],
  [1.82, 1440, 4100, 0.08, 2, 8],
  [1.16, 554, 2217, 0.08, 6, 12],
  [0.77, 330, 660, 0.07, 6, 3],
  [0.68, 233, 1150, 0.56, 6, 9],
  [1.14, 118, 558, 0.27, 6, 3],
  [2.36, 41, 166, 0.48, 3, 1],
  [2.62, 182, 31, 0.52, 5, 1],
  [0.96, 1100, 300, 0.28, 7, 6],
  [1.53, 70, 820, 0.37, 2, 1],
  [4.62, 44, 1900, 0.56, 2, 1],
  [2.45, 1830, 46, 0.39, 3, 1],
  [2.55, 89, 53, 0.08, 5, 4],
  [5.13, 58, 52, 0.12, 1, 1],
  [4.91, 66, 85, 0.2, 1, 1],
  [2.21, 117, 586, 0.26, 3, 3],
  [1.75, 440, 880, 0.04, 3, 2],
  [2.66, 86, 45, 0.04, 10, 4],
  [2.84, 523, 784, 0.01, 3, 3]
]
const beds = [
  [90, 1060],
  [68, 2400],
  [1490, 9800],
  [660, 11900],
  [30, 265],
  [56, 2500],
  [255, 6800],
  [110, 1800],
  [60, 1680],
  [95, 920],
  [50, 1920],
  [83, 1250],
  [42, 510],
  [60, 168],
  [38, 480],
  [78, 2540],
  [55, 810],
  [97, 2200],
  [33, 330],
  [222, 3690]
]
const bpm = [80, 100, 124, 112, 96, 72, 120, 66, 90, 132]
const progressions = [
  [0, 4, 5, 3],
  [0, 2, 3, 4],
  [5, 3, 0, 4],
  [0, 3, 1, 4],
  [0, 6, 3, 2]
]
export function settings(index: number): Recipe {
  const bed = index >= 60 && index < 80,
    song = index >= 80,
    j = index - 80
  const [duration, start, end, no, decay] =
    fx[index] ??
    (bed ? [14 + (index % 4) * 2, ...beds[index - 60], 0.78, 1] : [1920 / bpm[j], 110, 330, 0.1, 2])
  return recipe.parse({
    index,
    seed: 2307 + index * 83,
    duration,
    start,
    end,
    volume: bed ? 0.33 : song ? 0.61 : 0.68,
    attack: bed ? 0.07 : song ? 0.02 : 0.002,
    decay: duration / decay,
    sustain: bed ? 0.8 : song ? 1 : 0.025,
    release: bed ? 0.12 : song ? 0.07 : Math.min(duration / 3, 0.17),
    filter: Math.min(19000, bed ? end : song ? 13400 : Math.max(start, end) * 2.4 + no * 3500),
    resonance: 0.16 + (index % 5) * 0.08,
    width: 0.4 + (index % 6) * 0.08,
    density: 0.37 + (index % 6) * 0.09,
    intensity: 0.8,
    movement: 0.55,
    wave: 'Preset',
    tempo: bpm[j] ?? 120,
    minor: [0, 2, 6, 8].includes(j),
    drums: song ? [1, 2, 3, 2, 1, 0, 4, 0, 1, 4][j] : 1,
    bass: (index % 4) + 1,
    chords: index % 5,
    pad: 0.6,
    melody: 0.72,
    intro: song ? 2 : 0,
    outro: song ? 2 : 0,
    loop: bed
  })
}
export function generatedNote(r: Recipe) {
  const i = r.index,
    n = note(i < 60 ? 'Sound Effects' : i < 80 ? 'Ambience' : 'Music')
  n.title = generatedNames[i]
  n.category =
    i < 60
      ? ['Interface', 'Transitions', 'Impact', 'Ranking', 'Technology', 'Cinema'][Math.floor(i / 10)]
      : i < 80
        ? 'Generated Ambient'
        : 'Procedural music'
  n.tags = [n.title, 'Generated', ...(i < 60 ? ['SFX'] : [])]
  if (i >= 60 && i < 80)
    n.scene = [
      ['Forest', 'Wind'],
      ['Mountain', 'Wind'],
      ['Rain'],
      ['Rain', 'City Street'],
      ['Thunder'],
      ['Ocean'],
      ['River'],
      ['Home'],
      ['Office'],
      ['Air Conditioner'],
      ['Factory', 'Industrial Interior'],
      ['Machinery', 'Workshop', 'Construction Site'],
      ['Engine Room', 'Ship Interior', 'Vehicles'],
      ['Electrical Facility'],
      ['Underground'],
      ['Tunnel'],
      ['Dark Atmosphere'],
      ['Spaceship'],
      ['Cold Wind'],
      ['Science Laboratory']
    ][i - 60]
  if (i >= 80) {
    const j = i - 80
    n.genre = [
      ['Documentary', 'Cinematic'],
      ['Business', 'News'],
      ['Technology', 'Electronic'],
      ['Corporate', 'Pop'],
      ['Educational', 'Acoustic'],
      ['Piano', 'Classical'],
      ['Industrial', 'Electronic'],
      ['Ambient'],
      ['Suspense'],
      ['Epic', 'Cinematic']
    ][j]
    n.mood = [
      ['Calm', 'Documentary'],
      ['Professional', 'Informative'],
      ['Futuristic', 'Energetic'],
      ['Bright', 'Happy'],
      ['Hopeful', 'Informative'],
      ['Relaxing', 'Calm'],
      ['Industrial', 'Powerful'],
      ['Peaceful', 'Calm'],
      ['Tense', 'Suspenseful'],
      ['Epic', 'Energetic']
    ][j]
    n.instruments = ['Synthesizer', 'Instrumental', r.drums ? 'Drum' : 'No Drums', j === 5 ? 'Piano' : 'Pad']
    n.bpm = r.tempo
  }
  if (r.loop) n.loop = [0, r.duration]
  Object.assign(n.rights, {
    status: 'Generated Locally',
    creator: 'BARA STUDIO',
    source: 'Local synthesis · ' + r.seed
  })
  return n
}
function instrument(r: Recipe) {
  const j = r.index - 80,
    step = r.tempo / 60,
    scale = r.minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11],
    hz = (i: number) =>
      [130.813, 146.832, 110, 164.814, 123.471, 174.614, 98, 146.832, 110, 130.813][j] *
      2 ** (Math.floor(i / 7) + scale[i % 7] / 12)
  const rand = random(r.seed),
    notes = Array.from(
      { length: 32 },
      (_, i) => [0, 2, 4, 6, 7, 9][Math.floor(rand() * 6)] + (i % 5 === 0 ? 7 : 0)
    )
  let chord = -1,
    root = 0,
    third = 0,
    fifth = 0,
    mel = 0,
    prev = -1
  return (t: number, noise: number) => {
    const beat = t * step,
      bar = Math.floor(beat / 4),
      u = beat % 4,
      d = (u % 1) / step,
      e = (u % 0.5) / step
    const n = progressions[r.chords][bar % 4]
    if (chord !== bar) {
      chord = bar
      root = hz(n)
      third = hz(n + 2)
      fifth = hz(n + 4)
    }
    const idx = Math.floor(beat * 2)
    if (idx !== prev) {
      prev = idx
      mel = 2 * hz(n + notes[idx % 32])
    }
    const space = Math.min(1, u * 6, (4 - u) * 5)
    const pad =
      (sin(t * root) + sin(t * third) + sin(t * fifth) + 0.32 * sin(t * fifth * 1.003)) *
      0.069 *
      space *
      r.pad
    const line =
      (sin(e * mel) + 0.19 * sin(2.008 * e * mel) + 0.08 * sin(3.01 * e * mel)) *
      Math.exp(-e * (j === 5 ? 6 : 10)) *
      Math.min(e * 250, 1, (0.5 / step - e) * 250) *
      r.melody *
      0.25
    const bass =
      r.bass && ['', '1010', '1111', '1001', '1101'][r.bass][Math.floor(u)] === '1'
        ? sin(d * root * 0.5) * Math.min(1, d * 160, (1 / step - d) * 40) * Math.exp(-4 * d) * 0.24
        : 0
    let drum = 0
    if (r.drums) {
      if (['', '1000', '1010', '1101', '1111'][r.drums][Math.floor(u)] === '1')
        drum += 0.46 * sin(53 * d + 2.2 * (1 - Math.exp(-35 * d))) * Math.exp(-16 * d)
      if (r.drums > 1 && Math.floor(u) % 2) drum += 0.12 * noise * Math.exp(-19 * d)
      if (r.drums > 2) drum += 0.06 * noise * Math.exp(-70 * e)
    }
    const motion = r.loop
      ? 1
      : Math.max(0, Math.min(1, t / (r.intro || 0.01), (r.duration - t) / (r.outro || 0.01)))
    return pad + (idx % (3 + (j % 3)) === 1 ? 0 : line) + motion * (bass + drum)
  }
}
// Bounded processing slices keep cancellation and progress available in Main.
export function* synth(raw: Recipe) {
  const r = recipe.parse(raw),
    hz = sampleRate,
    len = Math.round(hz * r.duration),
    x = new Float32Array(len * 2),
    rand = random(r.seed),
    k = r.index
  const song = k >= 80 ? instrument(r) : undefined,
    bed = k >= 60 && k < 80,
    j = k - 60,
    whoosh = k >= 10 && k < 20,
    rise = k === 50 || k === 51 || k === 47 || k === 14
  const mix = fx[k]?.[3] ?? 0.2,
    hits = fx[k]?.[5] ?? 1
  let phase = 0,
    pink = 0,
    low = 0,
    slow = 0,
    side = 0,
    band = 0,
    prev = 0,
    lp = 0,
    drop = 0,
    pitch = 0,
    peak = 0
  const echo = new Float32Array(Math.round(hz * (0.063 + 0.014 * (k % 7))))
  for (let i = 0; i < len; i++) {
    const t = i / hz,
      u = i / len,
      z = rand() * 2 - 1,
      v = rand() * 2 - 1,
      beat = (u * hits) % 1
    const attack = Math.min(1, t / Math.max(r.attack, 0.001)),
      release = Math.min(1, (len - 1 - i) / hz / Math.max(0.002, r.release))
    const env =
      attack *
      release *
      (r.sustain + (1 - r.sustain) * Math.exp(-Math.max(0, t - r.attack) / Math.max(0.001, r.decay)))
    pink = 0.972 * pink + 0.14 * z
    const motion = sin(t * (0.072 + (k % 5) * 0.013) + k) * 0.6 + sin(t * 0.183) * 0.4
    let y = 0
    phase +=
      (r.start +
        (r.end - r.start) *
          (hits > 1 ? Math.floor(u * hits) / (hits - 1) : k >= 20 && k < 30 ? 1 - Math.exp(-17 * u) : u)) /
      hz
    const wave = r.wave
    if (wave !== 'Preset') {
      y =
        wave === 'White'
          ? z
          : wave === 'Pink'
            ? pink
            : wave === 'Square'
              ? Math.sign(sin(r.start * t))
              : wave === 'Saw'
                ? 2 * ((t * r.start) % 1) - 1
                : wave === 'Triangle'
                  ? 1 - 4 * Math.abs(((t * r.start) % 1) - 0.5)
                  : wave === 'FM'
                    ? sin(t * r.start + 0.3 * sin(r.end * t))
                    : wave === 'Sine'
                      ? sin(r.start * t)
                      : wave === 'Filtered'
                        ? pink * 0.7 + z * 0.3
                        : sin(phase)
    } else if (song) y = song(t, z)
    else if (bed) {
      const high = j === 2 || j === 3 || j === 6
      low += (z - low) * Math.min(0.92, ((pi * r.end) / hz) * (0.75 + 0.24 * motion))
      slow += (low - slow) * Math.min(0.8, (pi * r.start) / hz)
      if (rand() < ((high ? 160 : j === 4 ? 0.19 : 1.3) * r.density) / hz) {
        drop = rand()
        pitch = high ? 650 + rand() * 3800 : 27 + rand() * 140
      }
      drop *= high ? 0.997 : j === 4 ? 0.99996 : 0.9996
      const rumble =
        sin(t * r.start + 0.1 * motion) +
        0.46 * sin(t * r.start * 2.011) +
        0.21 * sin(3.1 * t * r.start + motion)
      const swell = 1 + motion * r.movement * 0.63
      y = (low - slow) * swell * (j === 4 ? 0.2 + drop : 1) + (high ? 0.086 : 0.42) * drop * sin(t * pitch)
      if (j >= 8) y += rumble * (j === 9 ? 0.064 : 0.21) * swell + sin(t * r.start * 1.017) * 0.065
      if (j === 5) y *= 0.67 + 0.33 * sin(t * 0.115 + 0.11 * motion)
    } else {
      const s = sin(phase + (k >= 40 && k < 50 ? 0.32 * sin(phase * 1.57) : 0.016 * sin(phase * 3)))
      const transient = hits === 1 ? 1 : Math.min(1, beat * 48, (1 - beat) * 14) * Math.exp(-beat * 2.8)
      const shape =
        whoosh || rise ? Math.sin(Math.PI * u) ** (rise ? 1.5 : 0.8) * (rise ? u * 4 : 1 + u * 2) : 1
      y =
        (s * (1 - mix) + (whoosh ? pink : z) * mix + (k === 25 || k === 27 ? 0.35 * sin(phase * 2.73) : 0)) *
        transient *
        shape
      if (hits > 1 || k === 39) y += echo[i % echo.length] * 0.22
      echo[i % echo.length] = y
    }
    const cutoff = Math.min(
      0.85,
      2 * Math.sin((Math.PI * Math.min(r.filter * (whoosh ? 0.18 + 0.8 * u : 1), 7500)) / hz)
    )
    lp += cutoff * band
    band += cutoff * (y - lp - (1.2 - 0.55 * r.resonance) * band)
    const center = (lp + 0.17 * band) * env * r.intensity
    side += 0.14 * (v - side)
    const width =
      r.width *
      (center * 0.19 * sin(t * 0.39 + k) * r.movement +
        (bed || whoosh ? side * 0.12 * env * r.intensity : 0) +
        (center - prev) * 0.34)
    prev = center
    x[2 * i] = center + width
    x[2 * i + 1] = center - width
    peak = Math.max(peak, Math.abs(x[2 * i]), Math.abs(x[2 * i + 1]))
    if (i % 24000 === 23999) yield i / len
  }
  if (!Number.isFinite(peak) || peak < 1e-8) throw Error('silence')
  const gain = Math.min(10, 0.94 / peak) * r.volume * Math.min(1, r.intensity / 0.8)
  for (let i = 0; i < x.length; i++) x[i] *= gain
  return x
}
export function waveFile(x: Float32Array) {
  const a = new ArrayBuffer(44 + x.length * 2),
    v = new DataView(a)
  function str(i: number, s: string) {
    for (let j = 0; j < s.length; j++) v.setUint8(i + j, s.charCodeAt(j))
  }
  str(0, 'RIFF')
  v.setUint32(4, 36 + x.length * 2, true)
  str(8, 'WAVEfmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 2, true)
  v.setUint32(24, sampleRate, true)
  v.setUint32(28, 4 * sampleRate, true)
  v.setUint16(32, 4, true)
  v.setUint16(34, 16, true)
  str(36, 'data')
  v.setUint32(40, x.length * 2, true)
  for (let i = 0; i < x.length; i++)
    v.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, x[i])) * 32767), true)
  return new Uint8Array(a)
}
