import { animated } from './motion'
import type { RenderPlan, RenderItem, RenderInput } from '../../shared/render'

import { geometry, evaluateTransform } from '../../shared/geometry'
import { dimensions, scale } from '../engine/codec'
import { restricted, Fault } from '../engine/runner'
import { outputIndex, timeAt, frameAt, sec, streamFor, type Sources, type Span } from './plan'
import type { Stream } from '../../shared/engine'
const fixed = (n: number) => String(+n.toFixed(9))
const even = (n: number) => Math.max(2, Math.ceil(n / 2) * 2)
export function picture(item: RenderItem, v: Stream, p: RenderPlan) {
  const t = evaluateTransform(item.clip.transform, item.start)
  const [width, height] = dimensions(v)
  const [num, den] = String(v.details.sample_aspect_ratio ?? '1:1')
    .split(':')
    .map(Number)
  const sar = num && den ? num / den : 1
  const rotated = Math.abs(v.rotation) % 180 === 90
  const g = geometry(
    t,
    { width: rotated ? width : Math.round(width * sar), height: rotated ? Math.round(height * sar) : height },
    p.settings
  )
  const w = Math.max(1, Math.round(g.width)),
    h = Math.max(1, Math.round(g.height))
  if (!width || !height || w * h > 67000000 || w > 16384 || h > 16384) throw new Fault('dimensions')
  const ops = ['format=rgba']
  if (t.left || t.right || t.top || t.bottom) {
    const x = Math.floor((width * t.left) / 100),
      y = Math.floor((height * t.top) / 100)
    const cw = Math.max(1, Math.round((width * (100 - t.left - t.right)) / 100)),
      ch = Math.max(1, Math.round((height * (100 - t.top - t.bottom)) / 100))
    ops.push('crop=' + cw + ':' + ch + ':' + x + ':' + y + ':exact=1')
  }
  ops.push('scale=' + w + ':' + h + ':flags=bicubic', 'setsar=1')
  if (g.sx < 0) ops.push('hflip')
  if (g.sy < 0) ops.push('vflip')
  if (t.rotation % 360) {
    const a = Math.abs(Math.sin(g.angle)),
      b = Math.abs(Math.cos(g.angle))
    const rw = even(w * b + h * a),
      rh = even(h * b + w * a)
    if (rw * rh > 80000000) throw new Fault('dimensions')
    ops.push('rotate=' + fixed(g.angle) + ':ow=' + rw + ':oh=' + rh + ':c=none')
  }
  if (t.opacity !== 100) ops.push('colorchannelmixer=aa=' + fixed(t.opacity / 100))
  return { ops, x: fixed(g.center.x) + '-w/2', y: fixed(g.center.y) + '-h/2' }
}
export function panFilter(amount: number) {
  const n = Math.max(-1, Math.min(1, amount / 100)),
    a = ((1 - Math.abs(n)) * Math.PI) / 2
  const same = fixed(Math.sin(a)),
    cross = fixed(Math.cos(a))
  return n > 0
    ? 'pan=stereo|c0=' + same + '*c0|c1=c1+' + cross + '*c0'
    : 'pan=stereo|c0=c0+' + cross + '*c1|c1=' + same + '*c1'
}
export function audioFades(
  a: { fadeIn?: number; fadeOut?: number },
  offset: number,
  total: number,
  hz: number
) {
  const first = Math.min(total, Math.round((a.fadeIn ?? 0) * hz)),
    last = Math.min(total, Math.round((a.fadeOut ?? 0) * hz))
  if (!first && !last) return []
  const ops = ['asetpts=(N+' + offset + ')/SR/TB']
  if (first) ops.push('afade=t=in:ss=0:ns=' + first)
  if (last) ops.push('afade=t=out:ss=' + (total - last) + ':ns=' + last)
  return ops
}
export function soundFilters(item: RenderItem, input: RenderInput, hz: number) {
  const c = item.clip,
    t = item.track,
    ops = ['aresample=' + hz, 'aformat=sample_fmts=fltp:channel_layouts=stereo']
  if (c.type !== 'audio') throw new Fault('invalid')
  let speed = c.playbackRate ?? 1
  if (speed !== 1) {
    if (c.preservePitch === false) ops.push('asetrate=' + Math.round(hz * speed), 'aresample=' + hz)
    else {
      while (speed > 2) {
        ops.push('atempo=2')
        speed /= 2
      }
      while (speed < 0.5) {
        ops.push('atempo=0.5')
        speed *= 2
      }
      ops.push('atempo=' + fixed(speed))
    }
  }
  if (!input.raw) {
    const db = (input.trackGain ? (t.volume ?? 0) : 0) + (input.clipGain ? c.audio.gainDb : 0)
    ops.push('volume=' + fixed(10 ** (Math.max(-120, Math.min(12, db)) / 20)))
    const pan = (t.pan ?? 0) + c.audio.pan
    if (pan) ops.push(panFilter(pan))
  }
  return ops
}
export function graph(
  input: RenderInput,
  p: RenderPlan,
  files: Sources,
  span: Span,
  retimed = new Map<RenderItem, string>(),
  mix?: string
) {
  const r = p.settings.frameRate,
    o = p.output,
    hz = o.sample
  const begin = p.range.start
  const at = (n: number, rate: number) => frameAt(n - begin, r, rate)
  const vf = (n: number) => outputIndex(p, n)
  const frames = vf(span.end) - vf(span.start),
    samples = at(span.end, hz) - at(span.start, hz)
  const v = !p.sound,
    a = o.audio !== 'none'
  const graph: string[] = [],
    args: string[] = [],
    audio = ['[silence]']
  let visual = 'base',
    streams = 0
  const motion = animated(span)
  if (motion) {
    args.push(
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgba',
      '-s',
      p.settings.width + 'x' + p.settings.height,
      '-r',
      o.fps,
      '-i',
      'pipe:0'
    )
    graph.push('[0:v]setpts=PTS-STARTPTS[base]')
    streams++
  } else if (v)
    graph.push(
      'color=c=0x' +
        p.settings.background.slice(1) +
        ':s=' +
        p.settings.width +
        'x' +
        p.settings.height +
        ':r=' +
        o.fps +
        ',format=rgba,trim=end_frame=' +
        frames +
        ',setpts=PTS-STARTPTS[base]'
    )
  if (a)
    graph.push(
      'anullsrc=r=' + hz + ':cl=stereo,atrim=end_sample=' + samples + ',aformat=sample_fmts=fltp[silence]'
    )
  if (a && mix) {
    args.push(...restricted, '-i', mix)
    audio.push('[' + streams++ + ':a:0]')
  }
  for (const item of span.items) {
    if (mix && item.clip.type === 'audio') continue
    if (motion && item.clip.type !== 'audio') continue
    const c = item.clip,
      file = files.get(c.assetId!)!,
      stream = streamFor(item, file)
    const isAudio = c.type === 'audio',
      start = Math.max(span.start, item.start),
      end = Math.min(span.end, item.end)
    const offset = isAudio ? at(start, hz) - at(span.start, hz) : vf(start) - vf(span.start)
    const count = isAudio ? at(end, hz) - at(start, hz) : vf(end) - vf(start)
    if (count <= 0) continue
    const still = c.type === 'image' || c.holdSeconds !== undefined
    const speed = c.playbackRate ?? 1
    const wav = retimed.get(item)
    const source = wav ? 0 : c.type === 'image' ? 0 : timeAt(c, start, r)
    const length = sec(end - start, r) * speed
    const id = streams++,
      label = '[' + id + ':' + (wav ? 0 : stream.index) + ']'
    args.push(...restricted, '-threads', '2')
    if (source > 0) args.push('-ss', fixed(source))
    if (c.type !== 'image') args.push('-t', fixed(still ? 1 : length + 0.12))
    args.push('-i', wav ?? file.path)
    if (isAudio) {
      const ops = [
        'atrim=duration=' + fixed(length),
        'asetpts=PTS-STARTPTS',
        ...soundFilters(item, input, hz),
        ...(input.raw || c.type !== 'audio'
          ? []
          : audioFades(
              c.audio,
              at(start, hz) - at(c.startFrame, hz),
              at(c.startFrame + c.durationFrames, hz) - at(c.startFrame, hz),
              hz
            )),
        'apad=whole_len=' + count,
        'atrim=end_sample=' + count,
        'asetpts=N/SR/TB'
      ]
      if (offset) ops.push('adelay=' + offset + 'S:all=1')
      graph.push(label + ops.join(',') + '[a' + id + ']')
      audio.push('[a' + id + ']')
    } else {
      const { ops, x, y } = picture(item, stream, p)
      const time = still
        ? [
            'trim=end_frame=1',
            'setpts=PTS-STARTPTS',
            ...ops,
            'loop=loop=-1:size=1:start=0',
            'settb=AVTB',
            'setpts=N/(' + o.fps + ')/TB'
          ]
        : [
            'trim=duration=' + fixed(length),
            'settb=AVTB',
            'setpts=(PTS-STARTPTS)/' + fixed(speed),
            'tpad=stop_mode=clone:stop_duration=1',
            'fps=' + o.fps + ':round=near',
            ...ops
          ]
      time.push('trim=end_frame=' + count, 'settb=expr=1/(' + o.fps + ')', 'setpts=N+' + offset)
      graph.push(label + time.join(',') + '[v' + id + ']')
      graph.push(
        '[' +
          visual +
          '][v' +
          id +
          ']overlay=x=' +
          x +
          ':y=' +
          y +
          ":format=rgb:repeatlast=0:eof_action=pass:enable='between(n," +
          offset +
          ',' +
          (offset + count - 1) +
          ")'[m" +
          id +
          ']'
      )
      visual = 'm' + id
    }
  }
  if (v) {
    const linear = 'if(lte(val,10),val/(255*12.92),pow((val/255+0.055)/1.055,2.4))'
    const rec =
      '0.5+255*if(lt(' + linear + ',0.018),4.5*(' + linear + '),1.099*pow(' + linear + ',0.45)-0.099)'
    const adjust =
      scale(o) + (p.managed ? ",format=rgba,lutrgb=r='" + rec + "':g='" + rec + "':b='" + rec + "'" : '')
    graph.push(
      '[' +
        visual +
        ']' +
        adjust +
        ',scale=iw:ih:out_color_matrix=bt709:out_range=tv,format=' +
        o.pixel +
        (p.managed ? ',setparams=range=limited:color_primaries=bt709:color_trc=bt709:colorspace=bt709' : '') +
        ',setsar=1,trim=end_frame=' +
        frames +
        ',settb=expr=1/(' +
        o.fps +
        '),setpts=N[video]'
    )
  }
  if (a)
    graph.push(
      audio.join('') +
        'amix=inputs=' +
        audio.length +
        ':normalize=0:duration=first:dropout_transition=0,atrim=end_sample=' +
        samples +
        ',asetpts=N/SR/TB' +
        (o.channels === 1 ? ',pan=mono|c0=0.5*c0+0.5*c1' : '') +
        '[audio]'
    )
  if (args.join(' ').length > 28000 || (v && frames < 1)) throw new Fault('complex')
  return { filter: graph.join(';\n'), args, frames, samples }
}
