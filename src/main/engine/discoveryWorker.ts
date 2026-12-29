import { parentPort, workerData } from 'node:worker_threads'
import { detect } from './binary'
import type { Detection } from './discover'

const port = parentPort
if (port) {
  const { dir, overrides } = workerData as Detection
  void detect(dir, overrides).then((caps) => port.postMessage(caps))
}
