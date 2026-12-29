import { defineConfig } from '@playwright/test'
export default defineConfig({
  workers: 1,
  timeout: 2200000,
  outputDir: '../../.tools/soak-tests',
  reporter: 'list'
})
