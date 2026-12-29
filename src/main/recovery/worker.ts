import { parentPort, workerData } from 'node:worker_threads'
import type { Internal } from '../../shared/recovery/model'
import { execute, failure } from './operations'
const port = parentPort
if (port)
  port.on('message', (ctx: Internal) => {
    void execute(workerData.home, ctx)
      .catch(failure)
      .then((result) => port.postMessage(result))
  })
