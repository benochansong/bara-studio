import type { Effect } from '../../../shared/mixer/schema'
const notes: Record<Effect['type'], [string, string]> = {
  gain: ['Change the signal level.', '신호 크기를 바꿉니다.'],
  pan: ['Position the signal between speakers.', '소리의 좌우 위치를 바꿉니다.'],
  balance: ['Attenuate the opposite channel.', '반대편 채널의 음량을 줄입니다.'],
  invert: ['Reverse signal polarity.', '파형의 위아래를 뒤집습니다.'],
  width: ['Change the level of the stereo side signal.', '좌우 차이 성분의 크기를 바꿉니다.'],
  delay: ['Add one delayed copy.', '시간차가 있는 복사본을 섞습니다.'],
  parametric: [
    'Drag a node to tune frequency and gain. Scroll to change Q.',
    '점을 끌어 주파수와 게인을 바꾸고 휠로 폭을 조절합니다.'
  ],
  graphic10: ['Adjust ten octave bands.', '한 옥타브 간격으로 음색을 조절합니다.'],
  graphic31: ['Fine-tune third-octave bands.', '1/3 옥타브 간격으로 음색을 조절합니다.'],
  highPass: ['Reduce rumble below the cutoff.', '기준보다 낮은 진동과 잡음을 줄입니다.'],
  lowPass: ['Soften frequencies above the cutoff.', '기준보다 높은 날카로운 소리를 줄입니다.'],
  compressor: ['Reduce loud passages above the threshold.', '기준보다 큰 소리를 줄여 음량 차이를 좁힙니다.'],
  limiter: [
    'Limit peaks before export. Check the encoded file for overshoots.',
    '큰 피크를 제한합니다. 압축된 파일의 피크를 다시 확인하세요.'
  ],
  gate: [
    'Turn quiet gaps down. Set hold to keep word endings.',
    '말 사이 소음을 줄입니다. 어미가 잘리면 유지 시간을 늘리세요.'
  ],
  expander: [
    'Gradually lower sounds below the threshold.',
    '기준보다 작은 소리를 비율에 따라 부드럽게 줄입니다.'
  ],
  deEsser: [
    'Control sharp sibilants. Audition the detector first.',
    '검출 대역을 먼저 듣고 강한 치찰음을 줄입니다.'
  ],
  deHum: ['Cut a steady hum and its harmonics.', '일정한 전원 잡음과 배음을 줄입니다.'],
  deClick: ['Interpolate short isolated spikes.', '짧게 튀는 잡음을 주변 신호로 메웁니다.'],
  dePop: [
    'Reduce low-frequency bursts from the microphone.',
    '마이크에 바람이 닿을 때 생기는 저역 충격을 줄입니다.'
  ],
  reduce: [
    'Select a noise-only region to capture its spectrum.',
    '잡음만 있는 구간을 선택해 특성을 추출하세요.'
  ],
  bass: [
    'Shape lows and add harmonics. Check peak levels.',
    '저음과 배음을 강조합니다. 피크가 높아지는지 확인하세요.'
  ],
  clarity: [
    'Reduce muddiness and shape speech presence.',
    '탁한 저중역을 줄이고 발음이 들리는 대역을 조절합니다.'
  ],
  room: [
    'Simulate early reflections and a decaying room.',
    '초기 반사와 점차 사라지는 공간의 울림을 만듭니다.'
  ],
  convolution: [
    'Apply an impulse response from the media library.',
    '미디어 보관함의 임펄스 응답으로 울림을 만듭니다.'
  ],
  stereoDelay: ['Set independent left and right repeats.', '좌우 반복 간격을 각각 정합니다.'],
  pingPong: ['Alternate repeats between left and right.', '좌우에서 번갈아 메아리가 들립니다.'],
  slap: ['Add a short reflection to thicken a voice.', '짧은 반사음으로 목소리에 두께를 더합니다.'],
  multiTap: ['Mix in shorter echoes at intermediate times.', '반복 사이에 짧은 메아리를 더합니다.'],
  echo: ['Feed repeats back into the delay.', '되먹임으로 반복되는 메아리를 만듭니다.'],
  filtered: ['Darken each repeat with a low-pass filter.', '반복할 때마다 고역을 줄입니다.'],
  chorus: ['Blend a moving delay with the original.', '시간차가 바뀌는 복사본을 원음에 섞습니다.'],
  flanger: [
    'Sweep comb-filter notches with short delays.',
    '짧은 지연을 바꿔 빗살 모양으로 대역을 깎습니다.'
  ],
  phaser: ['Move phase cancellations through the spectrum.', '위상 차이로 상쇄되는 주파수를 움직입니다.'],
  tremolo: ['Modulate volume periodically.', '소리 크기를 주기적으로 바꿉니다.'],
  vibrato: ['Modulate pitch with a changing delay.', '지연을 바꿔 음 높이를 흔듭니다.'],
  autoPan: ['Move the signal from side to side.', '소리를 좌우로 움직입니다.'],
  rotary: ['Combine modulation and motion across speakers.', '회전하는 듯한 좌우 움직임과 변조를 더합니다.'],
  saturate: ['Round transients with soft saturation.', '포화로 소리의 날카로운 부분을 둥글게 만듭니다.'],
  tube: ['Add asymmetric saturation.', '비대칭 포화로 배음을 더합니다.'],
  tape: ['Color the signal with tape-style saturation.', '테이프 계열의 포화로 음색을 바꿉니다.'],
  softClip: ['Soften peaks around the threshold.', '임계값 부근을 부드럽게 깎습니다.'],
  hardClip: ['Cut peaks sharply at the threshold.', '임계값을 넘는 피크를 잘라냅니다.'],
  overdrive: ['Drive the signal for a gritty tone.', '입력을 밀어 거친 음색을 만듭니다.'],
  distortion: ['Reshape the waveform to create harmonics.', '파형을 변형해 배음을 만듭니다.'],
  crusher: [
    'Quantize the amplitude for a digital texture.',
    '진폭을 계단 모양으로 바꿔 디지털 질감을 만듭니다.'
  ],
  decimate: ['Hold samples for a lower-rate sound.', '표본을 반복해 낮은 표본율의 질감을 만듭니다.']
}
export const description = (k: Effect['type'], l: (en: string, ko: string) => string) => l(...notes[k])
export function recommendation(group: number, i: number, l: (en: string, ko: string) => string) {
  const slot =
    group === 1 || group === 2 ? 6 : group === 3 ? 4 : group === 4 ? 5 : group === 5 ? 0 : Math.floor(i / 10)
  return l(
    [
      'Speech',
      'Narration & broadcast',
      'Noisy recordings',
      'Music & mix',
      'Ambience & returns',
      'Voice & sound design',
      'Speech or music'
    ][slot],
    [
      '말소리',
      '내레이션과 방송',
      '잡음이 섞인 녹음',
      '음악과 믹스',
      '공간음과 리턴',
      '음성과 효과음',
      '음성과 음악'
    ][slot]
  )
}
