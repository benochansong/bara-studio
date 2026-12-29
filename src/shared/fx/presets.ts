import { makeFX as fx, bell } from './model'
import type { Effect } from '../mixer/schema'
export const chains = [
  'Natural Voice',
  'Clean Voice',
  'Warm Voice',
  'Deep Voice',
  'Bright Voice',
  'Soft Voice',
  'Clear Speech',
  'Vocal Presence',
  'Studio Voice',
  'Voice Clarity',
  'YouTube Narration',
  'YouTube Shorts',
  'Documentary Voice',
  'News Anchor',
  'Economic Report',
  'Educational Voice',
  'Podcast',
  'Interview',
  'Lecture',
  'Radio Broadcast',
  'Light Noise Cleanup',
  'Medium Noise Cleanup',
  'Heavy Noise Cleanup',
  'Fan Noise Reduction',
  'Air Conditioner Reduction',
  'Hum Reduction 50Hz',
  'Hum Reduction 60Hz',
  'Mouth Click Cleanup',
  'Plosive Reduction',
  'Sibilance Reduction',
  'Music Balanced',
  'Music Bright',
  'Music Warm',
  'Bass Boost',
  'Acoustic Music',
  'Cinematic Music',
  'Background Music',
  'Piano Clarity',
  'Ambient Music',
  'Gentle Master',
  'Small Room',
  'Large Hall',
  'Church',
  'Cathedral',
  'Cave',
  'Tunnel',
  'Factory',
  'Warehouse',
  'Stadium',
  'Space Echo',
  'Telephone',
  'Radio',
  'Walkie Talkie',
  'Megaphone',
  'Robot Voice',
  'Underwater',
  'Vintage Tape',
  'Dream Voice',
  'Cinematic Impact',
  'Digital Distortion'
]
export const compressorNames = [
  'Gentle Voice',
  'Natural Narration',
  'YouTube Voice',
  'Documentary Voice',
  'Podcast',
  'Broadcast Voice',
  'Interview',
  'Lecture',
  'Vocal Control',
  'Music Gentle',
  'Drum Punch',
  'Cinematic Dialogue',
  'Sound Effect Control',
  'Master Gentle',
  'Custom'
]
export const creativeNames = [
  'Telephone',
  'Radio',
  'Walkie Talkie',
  'Television',
  'Vintage Radio',
  'Megaphone',
  'Underwater',
  'Robot Voice',
  'Space Communication',
  'Intercom',
  'Cave Voice',
  'Tunnel Voice',
  'Stadium Announcement',
  'Distant Voice',
  'Ghost Voice',
  'Dream Sequence',
  'Machine Voice',
  'Digital Voice',
  'Alien Voice',
  'Cinematic Impact'
]
export const spaces = [
  'Small Room',
  'Medium Room',
  'Large Room',
  'Studio',
  'Classroom',
  'Office',
  'Hall',
  'Concert Hall',
  'Cathedral',
  'Church',
  'Warehouse',
  'Factory',
  'Tunnel',
  'Cave',
  'Large Arena'
]
export const modes = [
  'Natural Voice',
  'Clear Voice',
  'YouTube Narration',
  'Documentary Voice',
  'News Anchor',
  'Podcast Voice',
  'Lecture Voice',
  'Interview Voice',
  'Warm Voice',
  'Deep Voice',
  'Bright Voice',
  'Soft Voice',
  'Studio Voice',
  'Noisy Room Cleanup',
  'Custom Voice'
]
export const expanders = [
  'Gentle Voice Cleanup',
  'Room Noise Reduction',
  'Podcast Cleanup',
  'Interview Cleanup',
  'Natural Ambience'
]
export const voiceEQ = (mud = -2, presence = 2, air = 1): Effect => ({
  ...fx('parametric'),
  bands: [bell(250, mud, 1.2), bell(3200, presence), bell(10000, air, 0.707, 'highShelf')]
})
function comp(i: number) {
  const [threshold, ratio, attack, release, knee] = [
    [-16, 1.7, 22, 160, 9],
    [-18, 3, 15, 120, 6],
    [-17, 3.3, 12, 110, 5],
    [-19, 2.2, 20, 155, 8],
    [-20, 3, 10, 125, 8],
    [-22, 4, 6, 85, 4],
    [-19, 2, 16, 150, 10],
    [-21, 2.8, 9, 120, 6],
    [-15, 4, 8, 95, 3],
    [-13, 1.6, 26, 190, 9],
    [-12, 5, 32, 65, 3],
    [-21, 2.5, 24, 185, 6],
    [-10, 6, 3, 80, 2],
    [-9, 1.4, 30, 230, 12],
    [-12, 2, 15, 120, 0]
  ][i]
  return fx('compressor', { threshold, ratio, attack, release, knee })
}
function room(i: number) {
  const [size, decay, preDelay, damping] = [
    [12, 0.37, 5, 68],
    [26, 0.74, 8, 57],
    [52, 1.3, 16, 45],
    [18, 0.41, 12, 74],
    [31, 0.87, 14, 42],
    [19, 0.54, 7, 58],
    [61, 1.8, 24, 46],
    [75, 2.4, 33, 41],
    [92, 5.1, 62, 31],
    [78, 3.6, 47, 39],
    [83, 2.6, 38, 30],
    [64, 2, 28, 22],
    [71, 3.1, 54, 54],
    [88, 4.4, 71, 69],
    [100, 5.9, 90, 45]
  ][i]
  return fx('room', { size, decay, preDelay, damping })
}
const hi = (frequency: number) => fx('highPass', { frequency }),
  lo = (frequency: number) => fx('lowPass', { frequency })
function creative(i: number): Effect[] {
  switch (i) {
    case 0:
      return [hi(350), lo(3400), fx('tube', { drive: 4 }, 35)]
    case 1:
      return [hi(175), lo(5800), comp(5), fx('saturate', {}, 18)]
    case 2:
      return [hi(480), lo(2600), fx('crusher', { bits: 6 }), fx('hardClip')]
    case 3:
      return [hi(150), lo(7250), comp(6)]
    case 4:
      return [hi(250), lo(4400), fx('tape'), fx('vibrato', { depth: 14 })]
    case 5:
      return [hi(420), lo(4100), fx('overdrive', {}, 40), fx('slap')]
    case 6:
      return [lo(640), fx('chorus'), room(2)]
    case 7:
      return [fx('tremolo', { wave: 2, rate: 18 }), fx('flanger'), fx('crusher')]
    case 8:
      return [hi(530), fx('decimate'), fx('filtered'), fx('phaser')]
    case 9:
      return [hi(310), lo(2950), comp(12), fx('slap', { time: 38, right: 45 })]
    case 10:
      return [room(13), fx('echo', { time: 410 })]
    case 11:
      return [room(12), fx('multiTap')]
    case 12:
      return [hi(200), comp(5), room(14), fx('stereoDelay')]
    case 13:
      return [lo(1600), { ...room(6), wet: 64, outputGainDb: -8 }]
    case 14:
      return [fx('vibrato'), fx('autoPan'), room(8)]
    case 15:
      return [fx('chorus'), fx('pingPong'), room(7)]
    case 16:
      return [fx('tremolo', { rate: 15, wave: 3 }), fx('distortion', {}, 22)]
    case 17:
      return [fx('decimate', { sampleRate: 11025 }), fx('crusher'), fx('slap')]
    case 18:
      return [fx('rotary'), fx('vibrato', { depth: 97, rate: 9 }), fx('phaser')]
    default:
      return [fx('bass', { boost: 8 }), fx('saturate', {}, 25), room(10), fx('limiter')]
  }
}
export function voice(i: number): Effect[] {
  if (i === 2) return [hi(75), voiceEQ(), comp(1), fx('deEsser'), fx('limiter')]
  const [cut, mud, presence, air, compress] = [
    [65, -1, 1, 0.5, 0],
    [75, -2, 3, 1.5, 1],
    [],
    [62, -1, 1.3, 1, 3],
    [82, -2.5, 2, 1, 5],
    [72, -1.5, 1, 1, 4],
    [90, -2, 2.2, 0, 7],
    [80, -1, 1, 0, 6],
    [56, 1, 0.8, -0.5, 0],
    [50, 2, -0.5, -1, 8],
    [76, -1.5, 2.4, 3, 1],
    [64, 0, -1, -1, 0],
    [68, -1.3, 1.6, 1.4, 8],
    [100, -3, 1, 0, 6],
    [60, 0, 0, 0, 14]
  ][i]
  return [
    hi(cut),
    ...(i === 13 ? [fx('reduce'), fx('expander')] : []),
    voiceEQ(mud, presence, air),
    comp(compress),
    ...([1, 4, 5, 10, 12].includes(i) ? [fx('deEsser')] : []),
    fx('limiter')
  ]
}
function recipe(i: number): Effect[] {
  if (i === 1) return [hi(85), fx('reduce', { reduction: 5 }), fx('clarity'), comp(0)]
  if (i === 6 || i === 7 || i === 9)
    return [
      fx('clarity', { presence: i === 7 ? 4 : i === 6 ? 3 : 2, air: i === 6 ? 2 : 1 }),
      comp(i === 7 ? 8 : 0)
    ]
  if (i === 11) return [hi(95), fx('clarity'), comp(2), fx('limiter', { threshold: -4 })]
  if (i === 14 || i === 15 || i === 19)
    return [
      hi(i === 14 ? 84 : i === 15 ? 78 : 105),
      voiceEQ(-2, 1.75),
      comp(i === 14 ? 5 : i === 15 ? 7 : 4),
      fx('limiter')
    ]
  if (i < 20) return voice([0, 0, 8, 9, 10, 11, 1, 1, 12, 1, 2, 2, 3, 4, 4, 6, 5, 7, 6, 5][i])
  if (i < 25)
    return [
      ...(i >= 23 ? [hi(i === 23 ? 68 : 115)] : []),
      fx('reduce', {
        reduction: [5, 10, 16, 9, 12][i - 20],
        noise: i >= 23 ? -44 : -50,
        fft: i >= 23 ? 2 : 1
      })
    ]
  if (i < 27) return [fx('deHum', { frequency: i === 25 ? 50 : 60 })]
  if (i < 30) return [fx(i === 27 ? 'deClick' : i === 28 ? 'dePop' : 'deEsser')]
  if (i === 33) return [fx('bass'), fx('limiter')]
  if (i < 40) {
    const [g2, g5, g7, g9] = [
      [1, -1, 1, 0],
      [0, -1, 2, 3],
      [3, 1, 0, -1],
      [],
      [1, 0, 1, 2],
      [4, -2, 1, 1],
      [0, -2, -3, -1],
      [-1, 1, 2, 1],
      [2, -1, 0, 2],
      [0.5, 0, 0.5, 0.5]
    ][i - 30]
    return [
      fx('graphic10', { g2, g5, g7, g9 }),
      comp(i === 39 ? 13 : 9),
      ...(i === 38 ? [room(6)] : []),
      fx('limiter')
    ]
  }
  if (i < 49) return [room([0, 7, 9, 8, 13, 12, 11, 10, 14][i - 40])]
  if (i === 49) return [fx('echo'), room(6)]
  if (i === 56) return [fx('tape'), fx('vibrato', { depth: 12, rate: 0.7 })]
  if (i === 59) return [fx('crusher'), fx('distortion', {}, 25)]
  return creative([0, 1, 2, 5, 7, 6, 4, 15, 19][i - 50])
}
export const groups = [chains, compressorNames, expanders, spaces, creativeNames, modes]
export function preset(group: number, i: number) {
  const list =
    group === 0
      ? recipe(i)
      : group === 1
        ? [comp(i)]
        : group === 2
          ? [
              fx('expander', {
                threshold: [-52, -42, -45, -47, -55][i],
                range: [8, 17, 12, 10, 6][i],
                ratio: 1.25 + i * 0.15
              })
            ]
          : group === 3
            ? [room(i)]
            : group === 4
              ? creative(i)
              : voice(i)
  return list.map((f) => ({ ...f, presetId: groups[group][i] }))
}
