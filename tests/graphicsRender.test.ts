import { test, expect } from 'vitest'
import { copyFileSync, constants, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { decode, encode, rebase } from '../src/main/services/files'
import { active, contentLength, sequenceSettings } from '../src/shared/project'
import { analyze, bind, seed, batch, defaults } from '../src/shared/graphics/director'
import { compileGraphics } from '../src/shared/director/compiler'
import { brands, compose } from '../src/shared/graphics/catalog'
import { arrange } from '../src/shared/graphics/layout'
import type { MotionGraphicPlan } from '../src/shared/graphics/model'
import { example } from './examplePipeline'
const parent =
  process.env.BARA_FINAL43 === '1'
    ? 'test-output/Graphics43_Final'
    : process.env.BARA_COMPACT43 === '1'
      ? 'test-output/Graphics43_Compact'
      : process.env.BARA_REVIEW43 === '1'
        ? 'test-output/Graphics43_Reviewed'
        : 'test-output/Graphics43'
for (const name of [
  'Documentary',
  'Original',
  'LowerThird',
  'Callout',
  'KineticText',
  'InformationCard',
  'FullProduction',
  'Shorts',
  'Growth',
  'Career'
]) {
  test.runIf(process.env.BARA_GRAPHICS === '1')(
    name,
    async () => {
      const id = 'Graphics_' + name,
        root = resolve(parent, id),
        file = join(root, id + '.barastudio'),
        long = ['Growth', 'Career', 'Documentary'].includes(name),
        short = name === 'Shorts'
      const base = long ? (name === 'Career' ? 'Career_Safe' : name) : short ? 'Shorts' : 'Tracking'
      const frames = short ? 1800 : name === 'Growth' ? 16860 : name === 'Career' ? 27000 : long ? 36000 : 300
      if (!existsSync(file)) {
        const path = 'test-output/Camera42/Camera_' + base + '/Camera_' + base + '.barastudio'
        let p = decode(readFileSync(path, 'utf8'))
        mkdirSync(join(root, 'Media'), { recursive: true })
        for (const [i, m] of p.mediaAssets.entries()) {
          const dest = join(root, 'Media', i + '-' + basename(m.absolutePath))
          if (!existsSync(dest)) copyFileSync(m.absolutePath, dest, constants.COPYFILE_EXCL)
          m.absolutePath = dest
        }
        const start = performance.now(),
          before = process.memoryUsage().rss,
          a = analyze(p),
          plans: MotionGraphicPlan[] = []
        let peak = process.memoryUsage().rss
        function add(
          index: number,
          template: number,
          title: string,
          detail: string,
          at: number,
          len: number,
          style = 3
        ) {
          const r = a.rows[index],
            f = r.c.startFrame + at
          let d = compose(seed(a, r, f, f + len), 'g' + template, brands[style], title, detail)
          if (template > 20 && template <= 30 && r.c.camera?.direction?.target)
            d = bind(d, r, 'subject', r.c.camera.direction.target)
          if (template === 39) {
            d.entry = 48
            d.layers.find((l) => l.role === 'title')!.effect = 'Highlight Sweep'
          }
          const { doc, warnings } = arrange(a, r, d)
          plans.push({
            document: doc,
            confidence: 1,
            status: 'Approved',
            source: 'Manual',
            reason: 'test',
            warnings
          })
          peak = Math.max(peak, process.memoryUsage().rss)
        }
        if (name === 'Documentary') {
          expect(a.rows).toHaveLength(150)
          let count = 0
          const checkpoint = await batch(
            a,
            { ...defaults, density: 'High', style: brands[3] },
            new AbortController().signal,
            (n) => {
              count = n
              peak = Math.max(peak, process.memoryUsage().rss)
            }
          )
          expect(count).toBe(150)
          for (const q of checkpoint.values())
            if (q && q.source !== 'Review' && !q.warnings.length) plans.push({ ...q, status: 'Approved' })
          for (const r of a.rows) {
            if (plans.reduce((n, q) => n + q.document.layers.length, 0) >= 216) break
            if (plans.some((q) => q.document.clipId === r.c.id) || r.locked || r.c.durationFrames < 90)
              continue
            const title = (r.script.split(/[.!?。\n]/)[0] || '').trim()
            if (!title || title.length > 42 || /\d/.test(title)) continue
            add(r.index, [11, 16, 3, 33][r.index % 4], title, '', 3, Math.min(140, r.c.durationFrames - 4))
          }
          console.log(
            'suggestions',
            Array.from(checkpoint.values()).filter(Boolean).length,
            'approved',
            plans.length,
            'script',
            a.rows[0].script.slice(0, 75)
          )
          expect(plans.flatMap((q) => q.document.layers).length).toBeGreaterThanOrEqual(200)
        } else if (name === 'Growth' || name === 'Career') {
          const warm = name === 'Growth'
          const labels = warm
            ? [
                '작은 습관의 시작',
                '오늘의 한 걸음',
                '매일의 기록',
                '나를 돌아보는 시간',
                '나만의 속도',
                '균형잡힌 성장'
              ]
            : [
                '산업안전관리자',
                '관련 자격증',
                '주요 업무',
                '설명선 예시',
                '전과 후',
                '장점과 단점',
                '검토 항목',
                '자료 출처'
              ]
          for (const [j, title] of labels.entries()) {
            const r = a.rows[Math.floor((j * a.rows.length) / labels.length)]
            add(
              r.index,
              (warm ? [35, 79, 73, 33, 78, 40] : [9, 18, 15, 24, 44, 53, 67, 19])[j],
              title,
              warm
                ? ''
                : [
                    '산업현장의 안전을 관리하는 전문 직업',
                    '전기기능사',
                    '전기설비 점검 및 유지관리',
                    '시험용 도형',
                    '',
                    '장점 |단점',
                    '업무|자격 요건',
                    '제공된 개발 예시'
                  ][j],
              0,
              Math.min(145, r.c.durationFrames),
              warm ? 7 : 4
            )
          }
        } else {
          const addLower = () =>
            add(0, 9, '산업안전관리자', '산업현장의 안전을 관리하는 전문 직업', 6, 140, 4)
          const addCall = (at: number, len: number) => add(0, 24, '추적 대상', '시험용 이동 표적', at, len, 3)
          if (name === 'LowerThird') addLower()
          if (name === 'Callout') addCall(5, 290)
          if (name === 'KineticText')
            add(0, 39, '앞으로 더욱 중요해질 기술은 바로 인공지능입니다.', '', 9, 215, 3)
          if (name === 'InformationCard')
            add(0, 15, '전기설비 기술자', '전기설비 점검 및 유지관리', 8, 205, 3)
          if (name === 'FullProduction') {
            addLower()
            addCall(150, 142)
          }
          if (short) {
            for (let j = 0; j < 6; j++) {
              if (j % 3 === 0) addCall(300 * j + 10, 250)
              else if (j % 3 === 1)
                add(0, 16, '움직임 분석', '위치와 경로를 확인합니다', j * 300 + 10, 190, 11)
              else add(0, 39, '한눈에 보는 이동 경로', '', j * 300 + 10, 160, 11)
            }
          }
        }
        if (plans.length) p = compileGraphics(p, plans)
        const data = encode(rebase(p, file)),
          saved = decode(data)
        expect(contentLength(active(saved))).toBe(frames)
        const metrics = {
          frames,
          scenes: a.rows.length,
          graphics: plans.length,
          layers: plans.flatMap((q) => q.document.layers).length,
          warnings: plans.map((q) => q.warnings),
          before,
          peak: Math.max(peak, process.memoryUsage().rss),
          ms: performance.now() - start
        }
        console.log(name, JSON.stringify(metrics).slice(0, 700))
        writeFileSync(file, data, { flag: 'wx' })
        writeFileSync(join(root, 'metrics.json'), JSON.stringify(metrics))
      }
      const { width, height } = sequenceSettings(decode(readFileSync(file, 'utf8')))
      if (process.env.BARA_GRAPHICS_RENDER === '1')
        await example(
          id,
          () => {},
          [[id, { width, height, fps: '30', speed: 'veryfast', crf: long ? 20 : 17 }, frames]],
          false,
          undefined,
          parent
        )
    },
    7200000
  )
}
