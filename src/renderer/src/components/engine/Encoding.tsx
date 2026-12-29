import { ui55 } from '../../i18n/labels'
import {
  audioFormats,
  imageFormats,
  videoFormats,
  videoEncoders,
  audioEncoders,
  hw,
  sizes,
  rates,
  ratio,
  type Options
} from '../../../../shared/engine'
import { fileSize } from '../../../../shared/media'
import { useLabel, useNative } from './state'
import { Num, Pick, Field, useCaption } from './Common'
export const audioDefaults: Record<string, Options['audio']> = {
  mp3: 'libmp3lame',
  wav: 'pcm_s16le',
  flac: 'flac',
  opus: 'libopus',
  ogg: 'libvorbis',
  webm: 'libopus',
  avi: 'libmp3lame'
}
const names = {
  libx264: 'H.264',
  libx265: 'HEVC / H.265',
  libvpx: 'VP8',
  'libvpx-vp9': 'VP9',
  'libaom-av1': 'AV1 · AOM',
  libsvtav1: 'AV1 · SVT',
  mpeg4: 'MPEG-4',
  prores_ks: 'ProRes',
  dnxhd: 'DNxHD',
  dnxhr: 'DNxHR'
}
const compatible: Record<string, string[]> = {
  webm: ['libvpx', 'libvpx-vp9', 'libaom-av1', 'libsvtav1'],
  mp4: ['libx264', 'libx265', 'libaom-av1', 'libsvtav1', 'mpeg4'],
  mov: ['libx264', 'libx265', 'mpeg4', 'dnxhd', 'dnxhr', 'prores_ks'],
  avi: ['libx264', 'mpeg4']
}
export function Resolution({
  o,
  set,
  still = false,
  proxy = false
}: {
  o: Options
  set: (s: Partial<Options>) => void
  still?: boolean
  proxy?: boolean
}) {
  const l = useLabel()
  const dim = o.width + 'x' + o.height
  const list = proxy
    ? ['1920x1080', '1280x720', '960x540', '640x360']
    : Array.from(new Set([...(still ? ['160x90', '320x180'] : []), ...sizes]))
  return (
    <>
      {!proxy && (
        <Pick
          label={l(...ui55.engine.uiScaling)}
          value={o.fit}
          list={['original', 'fit', 'fill', 'stretch'] as const}
          on={(fit) => set({ fit })}
        />
      )}
      {o.fit !== 'original' && (
        <>
          <Pick
            label={l(...ui55.common.uiResolution)}
            value={list.includes(dim) ? dim : 'custom'}
            list={proxy ? list : [...list, 'custom']}
            on={(d) => {
              const [width, height] = d.split('x').map(Number)
              set({ width: width || 1280, height: height || 800 })
            }}
            show={(v) => (v === 'custom' ? l(...ui55.engine.uiCustom) : v.replace('x', ' × '))}
          />
          {!proxy && (
            <div className="engPair">
              <Num
                label={l(...ui55.common.uiWidth2)}
                value={o.width}
                min={2}
                max={8192}
                step={2}
                on={(width) => set({ width })}
              />
              <Num
                label={l(...ui55.engine.uiHeight)}
                value={o.height}
                min={2}
                max={8192}
                step={2}
                on={(height) => set({ height })}
              />
            </div>
          )}
        </>
      )}
    </>
  )
}
export function Encoding({
  o,
  set,
  sound = false,
  still = false,
  remux = false,
  render = false,
  proxy = false
}: {
  o: Options
  set: (s: Partial<Options>) => void
  sound?: boolean
  still?: boolean
  remux?: boolean
  render?: boolean
  proxy?: boolean
}) {
  const l = useLabel(),
    t = useCaption(),
    { caps: c } = useNative()
  const videos = videoEncoders.filter((v) => !compatible[o.format] || compatible[o.format].includes(v))
  const audioList = audioEncoders.filter((k) => {
    if (k === 'copy') return !render
    if (k === 'none') return !sound
    if (!c.encoders.includes(k)) return false
    if (sound) return o.format === 'wav' ? k.startsWith('pcm') : k === (audioDefaults[o.format] ?? 'aac')
    return o.format === 'webm'
      ? ['libopus', 'libvorbis'].includes(k)
      : o.format === 'mkv' ||
          (o.format === 'mov' && k.startsWith('pcm')) ||
          (o.format === 'avi' ? ['libmp3lame', 'pcm_s16le'] : ['aac', 'libmp3lame']).includes(k)
  })
  const codec =
    o.video === 'libx264' ? 'h264' : o.video === 'libx265' ? 'hevc' : o.video.includes('av1') ? 'av1' : ''
  const editing = ['dnxhd', 'dnxhr', 'prores_ks'].includes(o.video)
  const f = proxy ? (['mp4', 'webm'] as const) : still ? imageFormats : sound ? audioFormats : videoFormats
  const fps = [...(!render ? ['original', 'vfr'] : []), ...rates, 'custom']
  return (
    <>
      <Pick
        label={l(...ui55.engine.uiOutputFormat)}
        value={o.format}
        list={f}
        on={(format) =>
          set({
            format,
            audio: audioDefaults[format] ?? 'aac',
            video: format === 'webm' ? 'libvpx-vp9' : 'libx264',
            pixel: 'yuv420p',
            quality: 'auto'
          })
        }
      />
      {!sound && !still && (!remux || o.incompatible === 'convert') && (
        <Pick
          label={l(...ui55.engine.uiVideoCodec)}
          value={o.video}
          list={videos}
          disable={(v) => !c.encoders.includes(v === 'dnxhr' ? 'dnxhd' : v)}
          show={(v) => names[v]}
          on={(video) =>
            set({
              video,
              pixel: ['prores_ks', 'dnxhr', 'dnxhd'].includes(video) ? 'yuv422p10le' : 'yuv420p',
              quality: 'auto',
              device: 'cpu'
            })
          }
        />
      )}
      {!sound && !remux && <Resolution o={o} set={set} still={still} proxy={proxy} />}
      {still && ['jpg', 'webp'].includes(o.format) && (
        <Num label={l(...ui55.engine.uiCompression)} value={o.crf} on={(crf) => set({ crf })} max={51} />
      )}
      {!sound && !still && !remux && (
        <>
          <Pick
            label={l(...ui55.engine.uiFrameRate)}
            value={fps.includes(o.fps) ? o.fps : 'custom'}
            list={fps}
            on={(v) => set({ fps: v === 'custom' ? '48' : v })}
            show={(v) =>
              v === 'custom'
                ? l(...ui55.engine.uiCustom)
                : ratio(v)
                  ? String(+ratio(v).toFixed(3))
                  : t(v === 'original' ? 'source' : v)
            }
          />
          {!fps.includes(o.fps) && (
            <Field label="FPS">
              <input value={o.fps} onChange={(e) => set({ fps: e.target.value })} />
            </Field>
          )}
          <Pick
            label={l(...ui55.engine.uiVideoEncoder)}
            value={o.device}
            list={hw}
            disable={(d) =>
              !['auto', 'cpu'].includes(d) &&
              (c.runtime[codec + '_' + d] !== 'supported' ||
                o.pixel !== 'yuv420p' ||
                ['lossless', 'twoPass'].includes(o.quality))
            }
            on={(device) => set({ device })}
          />
          {!editing && (
            <>
              <Pick
                label={l(...ui55.engine.uiQualityMode)}
                value={o.quality}
                list={['auto', 'cq', 'bitrate', 'twoPass', 'lossless'] as const}
                disable={(q) =>
                  q === 'twoPass'
                    ? !['libx264', 'libvpx', 'libvpx-vp9'].includes(o.video)
                    : q === 'lossless'
                      ? !['libx264', 'libx265', 'libaom-av1', 'libvpx-vp9'].includes(o.video)
                      : false
                }
                on={(quality) =>
                  set({ quality, device: ['twoPass', 'lossless'].includes(quality) ? 'cpu' : o.device })
                }
              />
              {o.quality === 'cq' && (
                <>
                  <Pick
                    label={l(...ui55.common.uiQuality)}
                    value={o.crf}
                    list={Array.from(
                      new Set([...(render ? [28, 23, 20, 18, 16] : [32, 26, 21, 17, 12]), o.crf])
                    )}
                    show={(v) =>
                      [
                        l(...ui55.common.uiDraft),
                        l(...ui55.engine.uiStandard),
                        l(...ui55.engine.uiHigh),
                        l(...ui55.engine.uiVeryHigh),
                        l(...ui55.engine.uiMaximum)
                      ][(render ? [28, 23, 20, 18, 16] : [32, 26, 21, 17, 12]).indexOf(v)] ?? String(v)
                    }
                    on={(crf) => set({ crf })}
                  />
                  <Num label="CRF / QP" value={o.crf} max={51} on={(crf) => set({ crf })} />
                </>
              )}
              {['bitrate', 'twoPass'].includes(o.quality) && (
                <>
                  <Num label="Kbps" value={o.kb} on={(kb) => set({ kb })} />
                  <div className="engPair">
                    <Num label="Max Kbps" value={o.max} on={(max) => set({ max })} />
                    <Num label="VBV Kb" value={o.buffer} on={(buffer) => set({ buffer })} />
                  </div>
                </>
              )}
            </>
          )}
          <details>
            <summary>{l(...ui55.engine.uiAdvancedVideoSettings)}</summary>
            <Pick
              label={l(...ui55.engine.uiPixelFormat)}
              value={o.pixel}
              list={['yuv420p', 'yuv420p10le', 'yuv422p10le', 'yuv444p', 'yuva444p10le'] as const}
              on={(pixel) => set({ pixel })}
            />
            {o.video.startsWith('libx') && (
              <Pick
                label={l(...ui55.engine.uiEncoderPreset)}
                value={o.speed}
                list={['ultrafast', 'veryfast', 'fast', 'medium', 'slow'] as const}
                on={(speed) => set({ speed })}
              />
            )}
            <Num label={l(...ui55.engine.uiKeyframeInterval)} value={o.gop} on={(gop) => set({ gop })} />
            {['mp4', 'mov'].includes(o.format) && (
              <label>
                <input
                  type="checkbox"
                  checked={o.fastStart}
                  onChange={(e) => set({ fastStart: e.target.checked })}
                />{' '}
                Fast Start
              </label>
            )}
          </details>
        </>
      )}
      {!still && (!remux || o.incompatible === 'convert') && (
        <>
          <Pick
            label={l(...ui55.engine.uiAudioCodec)}
            value={o.audio}
            list={audioList}
            on={(audio) => set({ audio })}
          />
          {!['none', 'copy'].includes(o.audio) && !remux && (
            <>
              <Pick
                label={l(...ui55.engine.uiSampleRate)}
                value={o.sample}
                list={[8000, 16000, 22050, 32000, 44100, 48000, 96000] as const}
                disable={(n) =>
                  o.audio === 'libopus'
                    ? ![8000, 16000, 48000].includes(n)
                    : o.audio === 'libmp3lame' && n > 48000
                }
                on={(sample) => set({ sample })}
              />
              <Pick
                label={l(...ui55.common.uiChannels)}
                value={o.channels}
                list={[0, 1, 2, 6, 8] as const}
                disable={(v) => (render ? v === 0 || v > 2 : o.audio === 'libmp3lame' && v > 2)}
                show={(n) => ['Original', 'Mono', 'Stereo', '', '', '', '5.1', '', '7.1'][n]}
                on={(channels) => set({ channels })}
              />
              {!o.audio.startsWith('pcm') && o.audio !== 'flac' && (
                <>
                  <Pick
                    label="Audio Kbps"
                    value={o.ab}
                    list={[64, 96, 128, 160, 192, 256, 320] as const}
                    on={(ab) => set({ ab })}
                  />
                  {o.audio === 'aac' && (
                    <Num
                      label={l(...ui55.engine.uiCustomAACKbps)}
                      min={64}
                      max={320}
                      value={o.ab}
                      on={(ab) => set({ ab })}
                    />
                  )}
                </>
              )}
            </>
          )}
        </>
      )}
    </>
  )
}
export function estimate(o: Options, d: number) {
  return ['bitrate', 'twoPass'].includes(o.quality) && d > 0
    ? '≈ ' + fileSize(d * 125 * (o.kb + (o.audio === 'none' ? 0 : o.ab)))
    : '—'
}
