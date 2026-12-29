import { test } from 'vitest'
import { industrial, shorts } from './fixtures/productionText'
import { produceVoice } from './productionVoice'
test(
  'production D',
  () => produceVoice('Full_Production_20M', industrial, [60, 210, 210, 210, 210, 210, 90], 1, 150),
  3600000
)
test('production E', () => produceVoice('AI_Shorts_60', shorts, [60], 1.08), 900000)
