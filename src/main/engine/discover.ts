import type { Capabilities } from '../../shared/engine'
import { detect, type Overrides } from './binary'

export type Detection = { dir: string; overrides: Overrides }

// Starting a subprocess on Windows can block the calling thread for seconds.
// Keep the same trust checks and timeouts when running detection off the main loop.
export async function discover(dir: string, overrides: Overrides): Promise<Capabilities> {
  try {
    const create = (await import('./discoveryWorker?nodeWorker')).default
    return await new Promise<Capabilities>((resolve, reject) => {
      const worker = create({ workerData: { dir, overrides } satisfies Detection })
      worker.once('message', resolve)
      worker.once('error', reject)
      worker.once('exit', () => reject(new Error('Engine detection stopped before completing')))
    })
  } catch (error) {
    console.warn('Engine detection worker unavailable', error)
    return detect(dir, overrides)
  }
}
