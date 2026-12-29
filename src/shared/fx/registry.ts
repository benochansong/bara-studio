export const advanced = [
  'parametric',
  'graphic10',
  'graphic31',
  'highPass',
  'lowPass',
  'compressor',
  'limiter',
  'gate',
  'expander',
  'deEsser',
  'deHum',
  'deClick',
  'dePop',
  'reduce',
  'bass',
  'clarity',
  'room',
  'convolution',
  'stereoDelay',
  'pingPong',
  'slap',
  'multiTap',
  'echo',
  'filtered',
  'chorus',
  'flanger',
  'phaser',
  'tremolo',
  'vibrato',
  'autoPan',
  'rotary',
  'saturate',
  'tube',
  'tape',
  'softClip',
  'hardClip',
  'overdrive',
  'distortion',
  'crusher',
  'decimate'
] as const
export type Kind = (typeof advanced)[number]
export const names =
  'Parametric EQ,Graphic EQ · 10,Graphic EQ · 31,High pass,Low pass,Compressor,Peak limiter,Noise gate,Expander,De-esser,De-hummer,De-click,De-pop,Spectral noise reduction,Bass enhancement,Voice clarity,Room reverb,Convolution reverb,Stereo delay,Ping pong,Slapback,Multi-tap,Echo,Filtered delay,Chorus,Flanger,Phaser,Tremolo,Vibrato,Auto pan,Rotary,Soft saturation,Tube style,Tape style,Soft clipping,Hard clipping,Overdrive,Distortion,Bit crusher,Rate reduction'.split(
    ','
  )
export const kor =
  '파라메트릭 EQ,그래픽 EQ · 10,그래픽 EQ · 31,고역 통과,저역 통과,컴프레서,피크 리미터,노이즈 게이트,익스팬더,치찰음 감소,험 제거,클릭음 완화,파열음 완화,스펙트럼 잡음 감소,저음 강화,음성 명료도,공간 잔향,임펄스 잔향,스테레오 딜레이,핑퐁 딜레이,슬랩백,멀티탭,에코,필터 딜레이,코러스,플랜저,페이저,트레몰로,비브라토,자동 팬,회전,부드러운 포화,진공관 계열,테이프 계열,소프트 클리핑,하드 클리핑,오버드라이브,디스토션,비트 분해,표본율 감소'.split(
    ','
  )
export const categories = [
  'Equalizer',
  'Dynamics',
  'Noise reduction',
  'Voice',
  'Reverb',
  'Delay & echo',
  'Modulation',
  'Distortion'
]
export const categoriesKo = [
  '이퀄라이저',
  '다이내믹',
  '잡음 감소',
  '음성',
  '리버브',
  '딜레이와 에코',
  '변조',
  '왜곡'
]
export const category = (k: string) =>
  [5, 9, 14, 16, 18, 24, 31, 40].findIndex((n) => advanced.indexOf(k as Kind) < n)
export const centers = [
  20, 25, 31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000,
  2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500, 16000, 20000
]
export const ten = [31.5, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]
export const filters = [
  'bell',
  'highPass',
  'lowPass',
  'lowShelf',
  'highShelf',
  'notch',
  'bandPass',
  'allPass'
] as const
export const slopes = [6, 12, 18, 24, 36, 48] as const
export const fftSizes = [512, 1024, 2048, 4096, 8192, 16384, 32768] as const
export const windows = ['Hann', 'Hamming', 'Blackman', 'Blackman Harris', 'Rectangular']
export const waveforms = ['Sine', 'Triangle', 'Square', 'Saw', 'Smooth random']
export const divisions = ['ms', '1/1', '1/2', '1/4', '1/8', '1/16']
export type Def = {
  min: number
  max: number
  initial: number
  unit: string
  ko: string
  step: number
  options?: readonly string[]
  auto: boolean
}
const field = (
  ko: string,
  min: number,
  max: number,
  initial: number,
  unit = '',
  step = 0.1,
  auto = true
): Def => ({ ko, min, max, initial, unit, step, auto })
const list = (ko: string, options: readonly string[], initial = 0) => ({
  ...field(ko, 0, options.length - 1, initial, '', 1, false),
  options
})
const db = (ko: string, a: number, b: number, c: number) => field(ko, a, b, c, 'dB')
const ms = (ko: string, a: number, b: number, c: number) => field(ko, a, b, c, 'ms')
const pct = (ko: string, v: number) => field(ko, 0, 100, v, '%', 1)
const freq = (v: number) => field('주파수', 20, 20000, v, 'Hz', 1)
const q = field('공진 Q', 0.1, 30, 0.707, '', 0.01)
const cut = {
  frequency: freq(75),
  q,
  slope: list(
    '기울기',
    slopes.map((x) => x + ' dB/oct'),
    1
  )
}
const env = {
  threshold: db('임계값', -90, 0, -18),
  attack: ms('어택', 0.1, 500, 15),
  release: ms('릴리스', 10, 3000, 120)
}
const detector = { detection: list('검출', ['Peak', 'RMS']), link: list('좌우 연결', ['L / R', 'Stereo'], 1) }
const ratio = field('비율', 1, 30, 3, ':1')
const knee = db('니', 0, 30, 6)
const door = {
  ...env,
  ...detector,
  threshold: db('임계값', -90, 0, -45),
  attack: ms('어택', 0.1, 500, 5),
  release: ms('릴리스', 10, 3000, 200),
  range: db('감쇠 한도', 0, 100, 20),
  hold: ms('유지', 0, 3000, 100),
  hysteresis: db('히스테리시스', 0, 20, 3),
  sidechain: field('검출 고역 통과', 0, 5000, 70, 'Hz', 1)
}
const delay = {
  time: ms('왼쪽 지연', 1, 2000, 285),
  right: ms('오른쪽 지연', 1, 2000, 387),
  feedback: pct('피드백', 32),
  tone: freq(8000),
  spread: pct('좌우 분리', 100),
  bpm: field('템포', 30, 300, 120, 'BPM'),
  sync: list('박자', divisions),
  rhythm: list('리듬', ['Straight', 'Dotted', 'Triplet'])
}
const mod = {
  rate: field('속도', 0.01, 20, 0.45, 'Hz', 0.01),
  depth: pct('깊이', 55),
  phase: field('위상', 0, 360, 0, '°', 1),
  offset: field('좌우 차이', 0, 360, 90, '°', 1),
  wave: list('파형', waveforms)
}
const comb = { ...mod, feedback: pct('피드백', 20), time: ms('기준 지연', 0.5, 45, 12) }
const drive = { drive: db('드라이브', 0, 48, 10), tone: freq(9000), character: pct('특성', 50) }
const clip = { threshold: db('임계값', -48, 0, -6), drive: drive.drive, tone: drive.tone }
const div = (mode: '10' | '31') =>
  Object.fromEntries((mode === '10' ? ten : centers).map((f, i) => ['g' + i, db(f + ' Hz', -12, 12, 0)]))
export const registry: Record<Kind, Record<string, Def>> = {
  parametric: {},
  graphic10: div('10'),
  graphic31: div('31'),
  highPass: cut,
  lowPass: { ...cut, frequency: freq(8500) },
  compressor: {
    ...env,
    threshold: db('임계값', -60, 0, -18),
    ratio,
    knee,
    makeup: db('보상 게인', 0, 24, 0),
    autoMakeup: list('자동 보상', ['Off', 'On']),
    ...detector
  },
  limiter: {
    ceiling: db('상한', -30, 0, -1),
    threshold: db('임계값', -36, 0, -1),
    release: env.release,
    lookahead: field('미리 읽기', 0, 25, 3, 'ms', 0.1, false),
    link: detector.link
  },
  gate: door,
  expander: { ...door, ratio: field('비율', 1, 12, 1.7, ':1'), knee },
  deEsser: {
    ...env,
    frequency: field('검출 주파수', 2000, 12000, 6500, 'Hz', 1),
    q: field('대역 Q', 0.1, 20, 1.6),
    range: db('감쇠 한도', 0, 24, 4),
    threshold: db('임계값', -80, 0, -28),
    attack: ms('어택', 0.1, 50, 1),
    band: list('감쇠 방식', ['Split', 'Wideband'])
  },
  deHum: {
    frequency: field('기본 주파수', 30, 400, 60, 'Hz', 0.1),
    harmonics: field('고조파 수', 1, 16, 4, '', 1, false),
    q: field('노치 Q', 1, 100, 25),
    reduction: db('감쇠', 0, 60, 36)
  },
  deClick: {
    threshold: db('임계값', -70, 0, -24),
    length: field('최대 클릭', 1, 96, 8, 'samples', 1, false),
    sensitivity: pct('민감도', 65),
    strength: pct('복원 강도', 90)
  },
  dePop: {
    frequency: freq(135),
    threshold: db('임계값', -60, 0, -24),
    range: db('감쇠 한도', 0, 36, 12),
    release: env.release
  },
  reduce: {
    reduction: db('감쇠', 0, 42, 10),
    sensitivity: field('민감도', 0.1, 8, 1.4),
    fft: list('FFT', fftSizes.slice(0, 5).map(String), 1),
    frequencySmooth: field('주파수 평활', 0, 10, 2, 'bins', 1, false),
    temporal: pct('시간 평활', 65),
    floor: db('하한', -90, 0, -36),
    noise: db('잡음 기준', -100, -10, -50),
    adaptive: list('추적', ['Stationary', 'Adaptive'], 1)
  },
  bass: {
    frequency: freq(120),
    boost: db('저음', -12, 18, 4),
    harmonics: pct('배음', 15),
    sub: field('초저역 제거', 20, 160, 30, 'Hz', 1)
  },
  clarity: {
    mud: db('탁함 감소', 0, 18, 2),
    presence: db('존재감', -12, 12, 2),
    air: db('공기감', -12, 12, 1),
    harsh: db('거친 소리 감소', 0, 18, 1),
    resonance: freq(5500)
  },
  room: {
    size: pct('공간 크기', 50),
    decay: field('감쇠 시간', 0.1, 7, 1.6, 's', 0.05),
    preDelay: ms('초기 지연', 0, 250, 18),
    damping: pct('감쇠', 42),
    diffusion: pct('확산', 72),
    early: pct('초기 반사', 35),
    low: freq(90),
    high: freq(10000),
    width: field('스테레오 폭', 0, 200, 100, '%', 1)
  },
  convolution: { normalize: list('정규화', ['Off', 'On'], 1) },
  stereoDelay: delay,
  pingPong: delay,
  slap: {
    ...delay,
    time: ms('왼쪽 지연', 1, 2000, 90),
    right: ms('오른쪽 지연', 1, 2000, 112),
    feedback: pct('피드백', 5)
  },
  multiTap: delay,
  echo: { ...delay, feedback: pct('피드백', 47) },
  filtered: { ...delay, tone: freq(2400) },
  chorus: comb,
  flanger: { ...comb, time: ms('기준 지연', 0.5, 45, 3), feedback: pct('피드백', 60) },
  phaser: { ...mod, feedback: pct('피드백', 45) },
  tremolo: { ...mod, rate: field('속도', 0.01, 20, 5, 'Hz', 0.01) },
  vibrato: { ...comb, rate: field('속도', 0.01, 20, 5.5, 'Hz', 0.01) },
  autoPan: { ...mod, offset: field('좌우 차이', 0, 360, 180, '°', 1) },
  rotary: comb,
  saturate: drive,
  tube: drive,
  tape: drive,
  softClip: clip,
  hardClip: clip,
  overdrive: drive,
  distortion: drive,
  crusher: { bits: field('비트', 2, 16, 7, 'bit', 1, false) },
  decimate: { sampleRate: field('표본율', 500, 48000, 8000, 'Hz', 1) }
}
export function isAdvanced(k: string): k is Kind {
  return Object.hasOwn(registry, k)
}
export function initial(k: Kind) {
  return Object.fromEntries(Object.entries(registry[k]).map(([key, d]) => [key, d.initial]))
}
