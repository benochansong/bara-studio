import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests/e2e',
  workers: 1,
  timeout: process.env.BARA_SLOW_UI === '1' ? 240000 : 70000,
  expect: { timeout: process.env.BARA_SLOW_UI === '1' ? 20000 : 5000 },
  reporter: 'list'
})
