import type { Bridge } from '../../shared/bridge'
declare global {
  interface Window {
    studio?: Bridge
  }
  const __VERSION__: string
  const __BUILT__: string
}
