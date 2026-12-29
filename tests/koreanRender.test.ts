import { test } from 'vitest'
import { renderNarration } from './renderNarration'
import { chapters } from './fixtures/ko'
import { cards } from './fixtures/koCards'
test('Korean narration render', () => renderNarration('BARA_KOREAN_NARRATION_DEMO', chapters, cards), 7200000)
