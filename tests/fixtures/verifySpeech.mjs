import { resolve, join } from 'node:path'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
const ff = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe'),
  fp = ff.replace('ffmpeg.exe', 'ffprobe.exe')
for (const id of process.argv.slice(2)) {
  const root = resolve('test-output', id),
    out = join(root, 'Exports'),
    report = {}
  for (const name of readdirSync(out).filter((x) => /\.(wav|mp4)$/.test(x))) {
    const file = join(out, name)
    const streams = JSON.parse(
      execFileSync(fp, ['-v', 'error', '-show_streams', '-of', 'json', file], { windowsHide: true })
    ).streams
    const a = streams.find((s) => s.codec_type === 'audio'),
      v = streams.find((s) => s.codec_type === 'video')
    assert.equal(+a.sample_rate, 48000)
    if (v) {
      assert.equal(v.codec_name, 'h264')
      assert.equal(a.codec_name, 'aac')
      assert.equal(a.channels, 2)
    }
    const options = [
      '-hide_banner',
      '-nostats',
      '-v',
      'info',
      '-xerror',
      '-i',
      file,
      '-map',
      '0:a',
      '-af',
      'ebur128=peak=true:framelog=verbose,astats=metadata=0:reset=0,silencedetect=n=-55dB:d=1',
      ...(v ? ['-map', '0:v'] : []),
      '-f',
      'null',
      '-'
    ]
    const { stderr, status } = await import('node:child_process').then(({ spawnSync }) =>
      spawnSync(ff, options, { windowsHide: true, encoding: 'utf8', maxBuffer: 3000000 })
    )
    assert.equal(status, 0, stderr.slice(-500))
    const num = (re) => Number(stderr.match(re)?.[1])
    const row = {
      codec: a.codec_name,
      hz: +a.sample_rate,
      channels: a.channels,
      bits: a.bits_per_sample,
      seconds: +a.duration,
      samples: num(/Number of samples: (\d+)/),
      peak: num(/Peak level dB: ([-.\d]+)/),
      rms: num(/RMS level dB: ([-.\d]+)/),
      tp: num(/Peak:\s+([-.\d]+) dBFS/),
      lufs: num(/I:\s+([-.\d]+) LUFS/),
      pauses: [...stderr.matchAll(/silence_duration: (\S+)/g)].map((m) => +m[1]),
      frames: v?.nb_frames,
      width: v?.width,
      height: v?.height
    }
    assert(
      row.peak < 0 && Number.isFinite(row.rms) && row.samples > 480 && Number.isFinite(row.lufs),
      JSON.stringify(row)
    )
    console.log(name, row.seconds, row.samples, row.peak, row.lufs, row.tp)
    report[name] = row
  }
  const file = join(root, id + '.barastudio')
  const seq = JSON.parse(readFileSync(file, 'utf8')).project.sequences[0]
  if (seq.transcript && !seq.sync) {
    const cues = seq.captions.tracks[0].cues
    const mapped = cues.map((c) => seq.transcript.segments.find((s) => s.id === c.metadata?.identifier))
    assert(mapped.every(Boolean))
    const drift = cues.map((c, i) => Math.abs(c.startFrame * 1600 - Math.round(mapped[i].start * 48000)))
    report.timeline = {
      count: cues.length,
      segments: seq.transcript.segments.length,
      maxCaptionDrift: Math.max(...drift)
    }
  } else if (seq.narration) {
    const t = seq.narration.placed.timing
    assert.equal(t.length, seq.captions.tracks[0].cues.length)
    const drift = t.map((x, i) => Math.abs(seq.captions.tracks[0].cues[i].startFrame * 1600 - x.start))
    report.timeline = {
      count: t.length,
      maxCaptionDrift: Math.max(...drift),
      last: t.at(-1).end,
      voiceRegions: seq.autoMix?.voiceRegions.length
    }
    if (report['Narration_Processed.wav'])
      assert.equal(t.at(-1).end, report['Narration_Processed.wav'].samples)
  }
  writeFileSync(join(root, 'Reports', 'Decoded.json'), JSON.stringify(report, null, 2))
}
