import { test, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { launchFile } from '../../src/shared/desktop'
import { engineRoot } from '../../src/main/engine/binary'
test.each([
  '--a.barastudio',
  '../x.barastudio',
  'file:///p.barastudio',
  'C:/bad.mp4',
  'C:/a.exe:bad.barastudio',
  'C:/bad".barastudio',
  '//server/file.barastudio',
  'C:/a.barastudio.bat'
])('rejects %s', (v) => expect(launchFile([v])).toBeUndefined())
test('single Korean project argument and switches', () => {
  const path = 'D:/내 작업/영상 01.BARASTUDIO'
  expect(launchFile(['--safe-mode', '--', path])).toBe(path)
  expect(launchFile([path, path])).toBeUndefined()
})
test('packaged tools live outside the archive', () => {
  expect(engineRoot('root', true, 'win32', 'x64')).toBe(join('root', 'ffmpeg', 'win32-x64'))
  expect(engineRoot('root', false, 'win32', 'x64')).toBe(join('root', 'resources', 'ffmpeg', 'win32-x64'))
})
test('installer owns application files only', () => {
  const data = readFileSync('build/installer/studio.nsi', 'utf8')
  expect(data).not.toMatch(/RMDir\s+\/r\b|UserChoice|taskkill|WriteReg\w+ HKLM/i)
  expect(data).toContain('RequestExecutionLevel user')
  expect(data).toContain('OpenWithProgids')
  expect(data).toContain('MUI_LANGUAGE "Korean"')
  expect(data).toContain('MUI_LANGUAGE "English"')
})
