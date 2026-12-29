import { Guidance } from '../../i18n/Guidance'
import { useT as useLocaleText } from '../../i18n'
import { ui55 } from '../../i18n/labels'
import type { ReactNode } from 'react'
import { useLabel, useEngine } from './state'
import { type Operation, type Job, type Probe, type Options } from '../../../../shared/engine'
import type { MediaAsset } from '../../../../shared/project'
import { assetUrl, fileSize } from '../../../../shared/media'
import './engine.css'
export const captions: Record<string, [string, string]> = {
  cameraDepth: [
    'Check the depth map in Camera Director or reset depth.',
    '카메라 감독에서 깊이맵을 확인하거나 깊이를 초기화하세요.'
  ],
  missingLut: ['Missing LUT. Relink it in Color.', 'LUT가 없습니다. 색상에서 재연결하세요.'],
  unsupportedColor: [
    'Unsupported HDR, Log or wide gamut conversion',
    '지원하지 않는 HDR, Log 또는 광색역입니다.'
  ],
  colorIcc: ['Embedded ICC detected. Check SDR conversion.', 'ICC 프로필이 있습니다. SDR 변환을 확인하세요.'],
  maskSource: [
    'Check mask geometry, coverage, review and interpolation. Tracked redaction requires sampling and no extra handles.',
    '마스크 범위와 검토 표시를 확인하세요. 추적 가림은 샘플 방식으로 설정하고 전환 여유 구간을 제거하세요.'
  ],
  captionContainer: [
    'Embedded captions require MP4, MOV or MKV',
    '자막 포함은 MP4, MOV, MKV에서 지원됩니다.'
  ],
  captionPlain: [
    'Text export omits animation and visual styling.',
    '텍스트 파일은 모션과 시각 효과를 제외합니다.'
  ],
  captionBroken: ['Damaged captions were isolated.', '손상된 자막을 분리했습니다.'],
  captionEmpty: ['Select a subtitle track with active cues.', '자막이 있는 출력 트랙을 선택하세요.'],
  keyframes: ['Legacy keyframe data is unsupported', '구버전 시험용 키프레임 데이터 미지원'],
  hdr: ['HDR input is unsupported', 'HDR 원본 미지원'],
  text: ['Invalid text', '텍스트 오류'],
  titleInvalid: ['Repair damaged title settings', '손상된 타이틀 설정을 복구하세요'],
  sampleData: ['Chart contains sample data', '차트에 가상 자료가 포함되어 있습니다'],
  chartSource: ['Review chart sources', '차트 출처를 확인하세요'],
  titleOverflow: ['Text exceeds its box', '텍스트가 상자를 벗어납니다'],
  missingFont: ['Load or replace the missing font', '누락된 폰트를 불러오거나 변경하세요'],
  titleImage: [
    'Reconnect a supported title image (PNG, JPEG, WebP or BMP)',
    '타이틀 이미지(PNG, JPEG, WebP, BMP)를 다시 연결하세요'
  ],
  blend: ['Use normal blending for titles and transitions.', '타이틀과 전환에는 일반 혼합을 사용하세요.'],
  mattePair: [
    'Place the matte above a single normal video or image covering the full span, without transitions.',
    '매트 바로 아래 트랙에 전 구간을 덮는 일반 혼합 영상 또는 이미지 하나를 전환 없이 배치하세요.'
  ],
  animated: ['Convert animated images to video first', '움직이는 이미지는 영상으로 먼저 변환하세요'],
  effect: ['Unsupported effect', '지원하지 않는 효과'],
  background: ['Background only', '배경만 출력됩니다'],
  pictureGap: ['No visible picture clip', '영상 또는 이미지가 없는 구간'],
  voiceGap: ['Missing or muted narration', '내레이션 누락 또는 음소거'],
  voiceShift: ['Narration moved from its timing map', '내레이션 위치가 동기화 시점과 다릅니다'],
  captionGap: ['Missing linked caption', '연결된 자막 누락'],
  captionCollision: ['Overlapping subtitles', '자막 겹침'],
  captionBounds: ['Caption outside safe area', '자막이 안전 영역을 벗어났습니다'],
  masterCeiling: [
    'Encoded true peak exceeds the mastering ceiling. Reduce gain.',
    '인코딩 후 트루 피크가 마스터링 상한을 넘었습니다. 게인을 낮추세요.'
  ],
  clipping: [
    'Mix reached 0 dBFS. Reduce gain before exporting again.',
    '믹스가 0 dBFS에 도달했습니다. 게인을 낮춘 후 다시 출력하세요.'
  ],
  silence: ['Silent track', '무음 트랙'],
  empty: ['Empty range', '빈 구간'],
  complex: ['Too many simultaneous inputs', '동시 합성 레이어 한도 초과'],
  offline: ['Relink missing media', '누락된 미디어를 다시 연결하세요'],
  masterMuted: ['Master is muted', '마스터 음소거 중'],
  storyboardMissing: [
    'Storyboard · missing or unapproved media (frames)',
    '스토리보드 · 미확보 또는 미승인 자료 (프레임)'
  ],
  staleAutoMix: [
    'Reanalyze Auto Mix or bypass it before export',
    '자동 믹스를 다시 분석하거나 끈 뒤 내보내세요'
  ],
  mixerInvalid: [
    'Check mixer routes, duplicates and delay length',
    '믹서 경로와 중복 연결, 지연 길이를 확인하세요'
  ],
  excessGain: [
    'High input or fader gain · check mix loudness',
    '입력 게인 또는 페이더가 높습니다. 믹스 음량을 확인하세요'
  ],
  solo: ['Solo is active', '솔로 적용 중'],
  prepare: ['Preparing', '준비 중'],
  compose: ['Compositing', '합성 중'],
  encode: ['Encoding', '인코딩 중'],
  validate: ['Validating', '검사 중'],
  conversion: ['Convert Video', '영상 변환'],
  remux: ['Remux', '컨테이너 변경'],
  audio: ['Extract / Convert Audio', '음원 추출 및 오디오 변환'],
  frame: ['Extract Frame', '프레임 추출'],
  sequence: ['Export Image Sequence', '이미지 시퀀스 출력'],
  thumbnail: ['Generate Thumbnail', '썸네일 생성'],
  preview: ['Create Preview Copy', '미리보기용 영상 생성'],
  proxy: ['Create Proxy', '프록시 생성'],
  probe: ['Analyze Media', '미디어 분석'],
  deep: ['Deep Analysis', '정밀 분석'],
  quick: ['Quick Check', '빠른 검사'],
  verify: ['Deep Integrity Check', '정밀 무결성 검사'],
  render: ['Export Timeline', '타임라인 출력'],
  filmstrip: ['Filmstrip', '필름스트립'],
  pending: ['Pending', '대기'],
  queued: ['Queued', '예약됨'],
  running: ['Running', '처리 중'],
  preparing: ['Preparing', '준비 중'],
  completed: ['Completed', '완료'],
  validating: ['Validating', '검증 중'],
  cancelled: ['Cancelled', '취소됨'],
  cancelling: ['Cancelling', '취소 중'],
  failed: ['Failed', '실패'],
  ready: ['Ready', '준비됨'],
  checking: ['Checking', '확인 중'],
  partial: ['Partial support', '부분 지원'],
  missing: [
    'FFmpeg or FFprobe missing. Browse for the tool in Media Engine.',
    'FFmpeg 또는 FFprobe를 찾을 수 없습니다. 미디어 엔진에서 실행 파일을 선택하세요.'
  ],
  unsupported: ['Use the Windows x64 build.', 'Windows x64 빌드를 사용하세요.'],
  error: ['Engine error', '엔진 오류'],
  invalid: ['Check binary or request settings.', '실행 파일과 설정을 확인하세요.'],
  absent: ['Not included', '빌드에 없음'],
  supported: ['Runtime tested', '실행 확인'],
  untested: ['Not tested', '미검증'],
  driver: ['Driver error', '드라이버 오류'],
  quality: ['Check quality mode and bitrate.', '품질 모드와 비트레이트를 확인하세요.'],
  dimensions: ['Use even dimensions.', '짝수 해상도를 선택하세요.'],
  access: ['Check file access or relink the media.', '파일 접근 권한을 확인하거나 다시 연결하세요.'],
  busy: ['Engine busy. Retry shortly.', '엔진 사용 중입니다. 잠시 후 다시 시도하세요.'],
  expired: ['Source changed. Create a new job.', '원본이 변경됐습니다. 새 작업을 만드세요.'],
  hardware: [
    'Hardware encoder unavailable. Select CPU.',
    '하드웨어 인코더를 사용할 수 없습니다. CPU를 선택하세요.'
  ],
  validation: [
    'Output validation failed. Check stream settings.',
    '출력 파일 검증에 실패했습니다. 스트림 설정을 확인하세요.'
  ],
  processing: [
    'Processing failed. Check codecs and source.',
    '처리에 실패했습니다. 코덱과 원본을 확인하세요.'
  ],
  noAudio: ['No matching audio stream.', '해당 오디오 스트림이 없습니다.'],
  noVideo: ['No matching video stream.', '해당 영상 스트림이 없습니다.'],
  range: ['Check start and end times.', '시작과 종료 시간을 확인하세요.'],
  collision: ['Choose another file name.', '다른 파일 이름을 선택하세요.'],
  original: ['Original files are protected. Rename the output.', '원본 보호를 위해 출력 이름을 바꾸세요.'],
  disk: ['Free up disk space.', '디스크 공간을 확보하세요.'],
  codec: ['Unsupported codec. Choose another encoder.', '지원되지 않는 코덱입니다. 인코더를 변경하세요.'],
  incompatible: [
    'Incompatible streams. Change format or stream policy.',
    '호환되지 않는 스트림입니다. 형식이나 처리 방식을 변경하세요.'
  ],
  probeFailed: ['Cannot analyze this file. Check the source.', '분석할 수 없습니다. 원본을 확인하세요.'],
  previewFailed: ['Preview decoding failed. Try WebM.', '미리보기를 재생할 수 없습니다. WebM을 사용하세요.'],
  folder: ['Choose an output folder.', '출력 폴더를 선택하세요.'],
  timeout: ['Timed out. Check the source.', '시간 초과입니다. 원본을 확인하세요.'],
  fallback: ['GPU failed. Retried on CPU.', 'GPU 처리 실패 후 CPU로 다시 시도했습니다.'],
  avDuration: ['Audio and video durations differ.', '영상과 음성 길이가 다릅니다.'],
  decode: ['Decode errors detected.', '디코딩 오류가 발견됐습니다.'],
  cleanup: ['Check temporary files.', '임시 파일을 확인하세요.'],
  timestamps: ['Irregular timestamps.', '비정상 타임스탬프가 있습니다.'],
  cpu: ['CPU Software', 'CPU 소프트웨어'],
  auto: ['Automatic', '자동'],
  nvenc: ['NVIDIA NVENC', 'NVIDIA NVENC'],
  amf: ['AMD AMF', 'AMD AMF'],
  qsv: ['Intel Quick Sync', 'Intel Quick Sync'],
  fit: ['Fit', '맞춤'],
  fill: ['Fill / crop', '채우기 및 자르기'],
  stretch: ['Stretch', '늘이기'],
  source: ['Original', '원본'],
  vfr: ['Preserve VFR', '가변 FPS 유지'],
  cq: ['Constant quality', '일정 품질'],
  bitrate: ['Target bitrate', '목표 비트레이트'],
  twoPass: ['Two-pass', '2패스'],
  lossless: ['Lossless codec mode', '무손실 코덱 모드'],
  none: ['No audio', '오디오 제외'],
  copy: ['Stream copy', '스트림 복사'],
  rename: ['Rename automatically', '자동 이름 변경'],
  stop: ['Stop on conflict', '충돌 시 중지'],
  replace: ['Confirm replacement', '확인 후 교체'],
  convert: ['Convert incompatible streams', '비호환 스트림 변환'],
  exclude: ['Exclude incompatible streams', '비호환 스트림 제외'],
  unknown: ['Unknown', '알 수 없음'],
  constant: ['Constant', '고정'],
  variable: ['Variable', '가변'],
  suspected: ['Suspected variable', '가변 의심']
}
export function useCaption() {
  const l = useLabel()
  return (key: string) =>
    key.startsWith('storyboardMissing|')
      ? l(...captions.storyboardMissing) + ' ' + key.split('|')[1]
      : captions[key]
        ? l(...captions[key])
        : key
}
export function Issue({ job }: { job?: Job }) {
  const msg = useCaption(),
    s = useEngine()
  const error = job?.error ?? s.issue,
    detail = job?.detail ?? s.detail
  if (!error && !job?.warnings.length) return null
  return (
    <div className="warn" role="alert">
      {[error, ...(job?.warnings ?? [])].filter(Boolean).map(msg).join(' · ')}
      {(error || detail) && <Guidance engine code={error || job?.warnings[0] || 'error'} detail={detail} />}
    </div>
  )
}
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="engField">
      <span>{label}</span>
      {children}
    </label>
  )
}
export function Pick<T extends string | number>({
  label,
  value,
  list,
  on,
  show,
  disable
}: {
  label: string
  value: T
  list: readonly T[]
  on: (v: T) => void
  show?: (v: T) => string
  disable?: (v: T) => boolean
}) {
  const t = useCaption()
  return (
    <Field label={label}>
      <select
        aria-label={label}
        value={value}
        onChange={(e) => on(list.find((v) => String(v) === e.target.value)!)}
      >
        {list.map((v) => (
          <option key={v} value={v} disabled={disable?.(v)}>
            {show ? show(v) : t(v === 'original' ? 'source' : String(v))}
          </option>
        ))}
      </select>
    </Field>
  )
}
export function Num({
  label,
  value,
  on,
  min = 0,
  max = 1000000,
  step = 1
}: {
  label: string
  value: number
  on: (n: number) => void
  min?: number
  max?: number
  step?: number
}) {
  return (
    <Field label={label}>
      <input
        aria-label={label}
        type="number"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => on(Number(e.target.value))}
      />
    </Field>
  )
}
export const internal = (kind: Operation) =>
  ['preview', 'proxy', 'verify', 'deep', 'probe', 'quick', 'filmstrip'].includes(kind)
export const deviceName = (v: string) => (v === 'libx264' ? 'H.264' : v === 'libx265' ? 'HEVC' : v)
export function Streams({ p, o, set }: { p?: Probe; o: PickStreams; set: (s: Partial<Options>) => void }) {
  const l = useLabel()
  return (
    <>
      {(['v', 'a'] as const).map((k) => {
        const list = p?.streams.filter((s) => s.type === (k === 'v' ? 'video' : 'audio') && !s.cover) ?? []
        if (!list.length) return null
        return (
          <Pick
            key={k}
            label={k === 'v' ? l(...ui55.engine.uiVideoStream) : l(...ui55.engine.uiAudioStream)}
            value={o[k]}
            list={[-1, ...list.map((x) => x.index)]}
            show={(v) => {
              const s = list.find((s) => s.index === v)
              return s
                ? '#' + s.index + '  ' + s.codec + ' ' + s.language + ' ' + s.title
                : l(...ui55.common.uiDefault)
            }}
            on={(v) => set({ [k]: v })}
          />
        )
      })}
    </>
  )
}
type PickStreams = { a: number; v: number }
export function SourceCard({ a, p }: { a: MediaAsset; p?: Probe }) {
  const uiText55 = useLocaleText()

  return (
    <>
      <div className="engImg">
        {a.thumbnailKey && a.type !== 'audio' && (
          <img alt={uiText55('aPreview')} src={assetUrl(a.id, a.thumbnailKey, 'thumb')} />
        )}
      </div>
      <strong>{a.name}</strong>
      <small>
        {fileSize(a.bytes)} · {p?.duration ?? a.metadata.duration ?? '—'} s
      </small>
      <small>
        {a.metadata.width} × {a.metadata.height} · {a.metadata.frameRate?.toFixed(3)} fps
      </small>
      {p?.streams.slice(0, 12).map((s) => (
        <small key={s.index}>
          #{s.index}　{s.codec}　{s.language}　
          {s.width ? s.width + '×' + s.height : s.sample ? s.sample + ' Hz' : ''}
        </small>
      ))}
    </>
  )
}
