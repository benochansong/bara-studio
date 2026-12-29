import { test, expect } from 'vitest'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { decode, encode } from '../src/main/services/files'
import { applyRegion } from '../src/renderer/src/i18n/runtime'
import { languages, initialRegion, content, type Locale } from '../src/shared/i18n/model'
import { active, contentLength } from '../src/shared/project'
import { freshTrack, makeCue } from '../src/shared/subtitles/model'
import { serialize, parseFile } from '../src/shared/subtitles/formats'
import { formatter } from '../src/shared/i18n/format'
const read = async (folder: string, name: string) =>
  decode(await readFile(join('test-output', folder, name, name + '.barastudio'), 'utf8'))
for (const [id, name, language] of [
  ['A', 'Newssue_Economic_Test', 'ko-KR'],
  ['B', 'KidoSong_Multi_Sequence_Test', 'en-US'],
  ['C', 'BARA_BALANCED_GROWTH_QA', 'ko-KR'],
  ['D', 'BARA_TECH_DOCUMENTARY_QA', 'en-US']
] as const) {
  test(
    id + ' project • ' + name,
    async () => {
      const p = await read(id < 'C' ? 'Phase53' : 'Phase50', name)
      const s = active(p)
      const folder = join('test-output', 'Language55', id)
      await mkdir(folder, { recursive: true })
      if (id === 'D') {
        const en = freshTrack(s.id, 1, 'en')
        en.cues = [makeCue(en.id, 'What shapes the future of industry?', 0, 90)]
        const ko = s.captions!.tracks[0]
        ko.role = 'secondary'
        s.captions!.tracks.unshift(en)
        s.captions!.dual = 'secondaryAbove'
        p.metadata.description = 'Looking at the technology of tomorrow'
        p.scriptScenes = [{ id: crypto.randomUUID(), durationFrames: 90, script: en.cues[0].text }]
        for (const format of ['srt', 'vtt'] as const)
          for (const t of [ko, en]) {
            const text = serialize(t, format, p.settings.frameRate)
            await writeFile(join(folder, t.languageCode + '.' + format), text)
            const result = parseFile(text, format, t, p.settings.frameRate)
            expect(result.errors).toEqual([])
            expect(result.track.cues.map((c) => [c.text, c.startFrame, c.endFrame])).toEqual(
              t.cues.map((c) => [c.text, c.startFrame, c.endFrame])
            )
          }
      } else expect(content(p).subtitleLanguage).toBe(language)
      if (id === 'A') {
        const chart = active(await read('Data44', 'Data_BarChart')).tracks.find((t) => t.id === 'V3')!
          .clips[0]
        const layer = s.tracks.find((t) => t.kind === 'video' && !t.clips.length)!
        if (chart.type !== 'text') throw Error('Expected chart title')
        const graphic = chart.text.motionGraphic!
        const table = graphic.visualization!.data
        table.rows[0] = ['USD', '1250.50']
        table.rows[1] = ['KRW', '1250000']
        graphic.sequenceId = s.id
        graphic.projectId = p.id
        table.projectId = p.id
        chart.trackId = layer.id
        layer.clips.push(chart)
        p.scriptScenes = [
          { id: crypto.randomUUID(), durationFrames: 300, script: '표시 통화와 원본 수치를 확인합니다.' }
        ]
        expect(formatter(initialRegion).currency(Number(table.rows[0][1]), 'USD')).toBe('$1,250.50')
      }
      if (id === 'B') {
        expect(p.mediaAssets.every((a) => a.type === 'image')).toBe(true)
        p.metadata.description = 'A quiet illustrated collection for children'
        p.name = 'KidoSong • Seasons'
      }
      if (id === 'C') {
        expect(contentLength(s)).toBe(16860)
        expect(s.captions!.tracks[0].cues[0].text).toMatch(/[가-힣]/)
      }
      p.contentLanguages = languages(language, id === 'D' ? 'ko-KR' : null)
      const baseline = encode(p)
      const file = join(folder, id + '.barastudio')
      await writeFile(file, baseline)
      const first: Locale = id === 'C' ? 'en-US' : 'ko-KR'
      for (const lang of [first, first === 'ko-KR' ? 'en-US' : 'ko-KR', first] as const) {
        applyRegion({ ...initialRegion, applicationLanguage: lang })
        expect(encode(p) === baseline).toBe(true)
        const restored = decode(await readFile(file, 'utf8'))
        expect(content(restored)).toEqual(p.contentLanguages)
        expect(encode(restored) === baseline).toBe(true)
      }
    },
    90000
  )
}
