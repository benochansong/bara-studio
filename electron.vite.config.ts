import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import { version } from './package.json'

const built = new Date().toISOString()
export default defineConfig({
  main: {},
  preload: {},
  renderer: {
    plugins: [
      react(),
      {
        name: 'studio-build-stamp',
        transformIndexHtml: () => [{ tag: 'meta', attrs: { name: 'studio-build', content: built } }]
      }
    ],
    define: { __VERSION__: JSON.stringify(version), __BUILT__: JSON.stringify(built) },
    server: { host: '127.0.0.1' }
  }
})
