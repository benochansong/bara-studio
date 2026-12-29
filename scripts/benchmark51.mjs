import { spawnSync } from 'node:child_process'
import { join, resolve, relative } from 'node:path'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs'
import os from 'node:os'
const root = resolve('test-output/Phase51'),
  bin = resolve('resources/ffmpeg/win32-x64')
mkdirSync(root, { recursive: true })
mkdirSync('reports', { recursive: true })
const out = mkdtempSync(join(root, 'Hardware-'))
const ff = join(bin, 'ffmpeg.exe'),
  fp = join(bin, 'ffprobe.exe')
const launch = (exe, args) => {
  const r = spawnSync(exe, args, {
    windowsHide: true,
    timeout: 120000,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 ** 2
  })
  if (r.status !== 0)
    throw Error((r.stderr || r.error?.message || 'failed').replaceAll(out, '<output>').slice(-600))
  return r.stdout
}
const query = (...args) => launch(ff, ['-hide_banner', ...args])
const data = {
  time: new Date().toISOString(),
  platform: os.platform(),
  osVersion: os.release(),
  cpu: os.cpus()[0].model,
  logical: os.cpus().length,
  ram: os.totalmem(),
  arch: os.arch(),
  free: os.freemem(),
  ffmpeg: relative('.', ff),
  installed: null
}
if (existsSync('.tools/hardware51.json')) {
  const inventory = JSON.parse(readFileSync('.tools/hardware51.json', 'utf8').replace(/^\uFEFF/, ''))
  if (
    inventory.cpu?.Name?.trim() === data.cpu.trim() &&
    Math.abs(Date.now() - statSync('.tools/hardware51.json').mtimeMs) < 60000
  )
    data.installed = inventory
}
const save = (file, v) => writeFileSync('reports/' + file + '.json', JSON.stringify(v, null, 2))
for (const item of ['version', 'buildconf', 'hwaccels', 'encoders', 'decoders', 'filters', 'pix_fmts'])
  data[item] = query('-' + item)
    .trim()
    .split(/\r?\n/)
const hw = ['amf', 'nvenc', 'qsv'].flatMap((n) => ['h264', 'hevc', 'av1'].map((v) => v + '_' + n))
const tests = [],
  verified = new Set()
data.options = {}
save('hardware-capabilities', data)
function attempt(encoder, resolution = '1920x1080', fps = '30', count = 12) {
  const file = join(out, encoder + '-' + tests.length + '.mp4')
  const r = { encoder, resolution, fps, count, success: false }
  try {
    const start = performance.now()
    query(
      '-nostdin',
      '-n',
      '-v',
      'error',
      '-f',
      'lavfi',
      '-i',
      'testsrc2=s=' + resolution + ':r=' + fps,
      '-f',
      'lavfi',
      '-i',
      'anullsrc=r=48000:cl=stereo',
      '-frames:v',
      String(count),
      '-t',
      String((count / Number(fps.split('/')[0])) * (Number(fps.split('/')[1]) || 1)),
      '-pix_fmt',
      'yuv420p',
      '-c:v',
      encoder,
      '-threads',
      '6',
      ...(encoder === 'libx264'
        ? ['-preset', 'veryfast']
        : encoder.endsWith('_amf')
          ? ['-quality', 'balanced']
          : []),
      '-c:a',
      'aac',
      file
    )
    r.encodeMs = performance.now() - start
    const p = JSON.parse(launch(fp, ['-v', 'error', '-count_frames', '-show_streams', '-of', 'json', file]))
    const v = p.streams.find((s) => s.codec_type === 'video'),
      a = p.streams.find((s) => s.codec_type === 'audio')
    r.file = relative('.', file).replaceAll('\\', '/')
    r.bytes = statSync(file).size
    r.frames = Number(v.nb_read_frames)
    r.pixel = v.pix_fmt
    r.rate = v.avg_frame_rate
    if (
      r.frames !== count ||
      v.width + 'x' + v.height !== resolution ||
      r.rate !== (fps.includes('/') ? fps : fps + '/1') ||
      a?.codec_name !== 'aac'
    )
      throw Error('invalid frames, rate, resolution or audio')
    r.success = true
    verified.add(encoder)
  } catch (e) {
    r.reason = e.message
  }
  tests.push(r)
  console.log(encoder, resolution, fps, r.success, r.reason?.slice(-100))
  save('gpu-compatibility', { tests })
  return r
}
for (const name of ['libx264', ...hw]) {
  if (!data.encoders.some((row) => row.includes(' ' + name + ' '))) {
    tests.push({ encoder: name, success: false, reason: 'absent' })
    continue
  }
  data.options[name] = query('-h', 'encoder=' + name)
    .split(/\r?\n/)
    .filter((l) =>
      /pixel formats|preset|quality|profile|usage|bitrate|level|rate control|qp_|-rc |global_quality/i.test(l)
    )
  attempt(name)
}
save('hardware-capabilities', data)
if (!verified.has('libx264')) throw Error('CPU reference failed')
for (const decoder of ['cuda', 'd3d11va', 'dxva2', 'qsv', 'd3d12va', 'vaapi']) {
  const r = { decoder, success: false }
  try {
    if (!data.hwaccels.includes(decoder)) throw Error('absent')
    const format = { cuda: 'cuda', d3d11va: 'd3d11', dxva2: 'dxva2_vld', qsv: 'qsv', d3d12va: 'd3d12' }[
      decoder
    ]
    const t = performance.now()
    const frames = query(
      '-v',
      'error',
      '-xerror',
      '-hwaccel',
      decoder,
      '-hwaccel_output_format',
      format || decoder,
      '-i',
      tests[0].file,
      '-an',
      '-vf',
      'hwdownload,format=nv12',
      '-f',
      'framemd5',
      '-'
    )
      .split('\n')
      .filter((l) => /^0,/.test(l))
    r.decodeMs = performance.now() - t
    if (frames.length !== 12) throw Error('wrong frames')
    r.success = true
  } catch (e) {
    r.reason = e.message
  }
  tests.push(r)
}
for (const e of ['h264_amf', 'h264_nvenc', 'h264_qsv'])
  if (verified.has(e)) {
    for (const res of ['1280x720', '2560x1440', '3840x2160', '1080x1920', '2160x3840']) attempt(e, res)
    if (e === 'h264_amf')
      for (const rate of ['24000/1001', '24', '25', '30000/1001', '50', '60000/1001', '60'])
        attempt(e, '1920x1080', rate)
  }
for (const encoder of ['libx264', 'h264_amf', 'h264_nvenc', 'h264_qsv'])
  if (verified.has(encoder)) {
    for (let i = 0; i < 3; i++) attempt(encoder, '1920x1080', '30', 90)
  }
const compare = [...new Set(tests.filter((t) => t.count === 90).map((t) => t.encoder))].map((encoder) => {
  const samples = tests.filter((t) => t.encoder === encoder && t.count === 90 && t.success)
  const values = samples.map((t) => t.encodeMs).sort((a, b) => a - b)
  return { encoder, ms: values.length === 3 ? values[1] : null, samples }
})
save('encoder-comparison', {
  method:
    '90 frames of testsrc2 and AAC. Includes process startup, source generation and mux. Defaults differ by encoder.',
  compare
})
save('gpu-compatibility', { tests })
writeFileSync(
  join(out, '검사.md'),
  '# 하드웨어 실행 결과\n\n' +
    data.cpu +
    '\n\n' +
    tests
      .map(
        (t) =>
          '- ' +
          (t.encoder || t.decoder) +
          ' ' +
          (t.resolution || '1920x1080') +
          ' ' +
          (t.fps || 30) +
          'fps · ' +
          (t.success ? '통과' : '실패 또는 미지원')
      )
      .join('\n') +
    '\n\n90프레임 중앙값(ms)\n\n' +
    compare.map((s) => '- ' + s.encoder + ' ' + s.ms).join('\n')
)
