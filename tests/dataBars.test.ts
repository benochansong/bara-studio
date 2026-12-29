import { test, expect } from 'vitest'
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ff } from './fixtures/cameraPlate'
import { salaries, raceData } from './fixtures/data44'
for (const race of [true, false])
  test.runIf(process.env.BARA_DATA === '1')(
    'Decoded bar lengths • ' + (race ? '26 dates' : 'salary'),
    () => {
      const name = race ? 'Data_BarChartRace' : 'Data_BarChart',
        path = join('test-output/Data44', name),
        movie = join(path, 'Exports', name + '.mp4')
      const width = 1920,
        height = 1080,
        origin = width * (0.063 + 0.874 * 0.27),
        length = width * 0.874 * 0.51
      const checks = []
      for (let j = 0; j < (race ? 26 : 1); j++) {
        const frame = race ? Math.round((8999 * j) / 25) : 299
        const values = (
          race ? raceData.slice(j * 30, j * 30 + 30).map((r) => +r[2]) : salaries.map((r) => +r[1])
        )
          .sort((a, b) => b - a)
          .slice(0, 10)
        const rgb = execFileSync(
          ff,
          [
            '-v',
            'error',
            '-ss',
            String(frame / 30),
            '-i',
            movie,
            '-frames:v',
            '1',
            '-pix_fmt',
            'rgb24',
            '-f',
            'rawvideo',
            '-'
          ],
          { windowsHide: true, maxBuffer: 8 * 1024 * 1024 }
        )
        expect(rgb.length).toBe(width * height * 3)
        const errors = values.map((v, i) => {
          const y = Math.round(height * (0.265 + (0.54 * (i + 0.5)) / values.length))
          let edge = origin
          for (let x = Math.round(origin); x < origin + length; x++) {
            const n = 3 * (width * y + x),
              min = Math.min(rgb[n], rgb[n + 1], rgb[n + 2]),
              max = Math.max(rgb[n], rgb[n + 1], rgb[n + 2])
            if (max - min > 51 || min > 125) edge = x + 1
          }
          return Math.abs(edge - origin - (length * v) / values[0])
        })
        checks.push({ frame, values, errors })
      }
      const maxError = Math.max(...checks.flatMap((x) => x.errors))
      writeFileSync(
        join(path, 'Reports', 'Bar_Pixels.json'),
        JSON.stringify({ length, maxError, checks }, null, 2)
      )
      console.log(name, maxError)
      expect(maxError).toBeLessThan(4)
    },
    250000
  )
