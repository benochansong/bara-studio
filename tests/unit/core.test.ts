import { it, expect } from 'vitest'
import { active, newProject, contentLength, projectSchema, defaults } from '../../src/shared/project'
import { ticks, timecode } from '../../src/renderer/src/features/time'
import { recoverBounds } from '../../src/main/window/bounds'
import { translations } from '../../src/renderer/src/i18n'
it('creates eight empty tracks', () => {
  const s = active(newProject())
  expect(s.tracks.map((t) => t.id)).toEqual(['V4', 'V3', 'V2', 'V1', 'A1', 'A2', 'A3', 'A4'])
  expect(contentLength(s)).toBe(0)
})
it('rejects missing sequences', () =>
  expect(projectSchema.safeParse({ ...newProject(), sequences: [] }).success).toBe(false))
it('formats frame boundaries', () => expect(timecode(108031, defaults.frameRate)).toBe('01:00:01:01'))
it('bounds ruler marks by viewport', () =>
  expect(ticks(80000, 1100, 10, 99999999, defaults.frameRate).length).toBeLessThan(100))
it('recovers missing displays', () => {
  const display = { x: 0, y: 0, width: 1366, height: 728 }
  expect(recoverBounds({ x: -3000, y: 1 }, display, [display])).toMatchObject(display)
})
it('keeps locale keys paired', () =>
  expect(Object.keys(translations.en).sort()).toEqual(Object.keys(translations.ko).sort()))
