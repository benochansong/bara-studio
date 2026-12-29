import { resolveConfig } from 'electron-vite'
import { build } from 'vite'
const { config } = await resolveConfig({ mode: 'production' }, 'build', 'production')
for (const key of process.argv[2] === 'renderer' ? ['renderer'] : ['main', 'preload']) {
  if (!config?.[key]) throw Error('Missing Vite target ' + key)
  await build(config[key])
}
