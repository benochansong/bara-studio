import { test } from 'vitest'
import { renderNarration } from './renderNarration'
import { chapters } from './fixtures/narration'
for (const id of ['BARA_AI_NARRATION_DEMO', 'BARA_TTS_LONGFORM_TEST'])
  test(id + ' render', () => renderNarration(id, chapters), 7200000)
