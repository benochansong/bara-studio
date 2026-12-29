import { configDefaults, defineConfig } from 'vitest/config'

// Avoid discovering tests in isolated Electron smoke-test copies.
export default defineConfig({
  test: { exclude: [...configDefaults.exclude, '.tools/**'] }
})
