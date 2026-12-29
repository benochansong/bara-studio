import { test } from 'vitest'
import { setup } from './ttsRun'
test('real samples', async () => {
  const x = setup('BARA_AI_NARRATION_DEMO')
  try {
    const { ko, en } = await x.init()
    await x.sample(ko, en)
  } finally {
    x.engine.close()
  }
}, 900000)
