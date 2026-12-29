// Bounded, word-local reading hints. No morpheme analysis or cross-word assimilation.
// These hints are for review and must never replace the synthesis input.
const initials = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'
const finals = ' ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'
const clusters: Record<string, string> = {
  ㄳ: 'ㄱㅆ',
  ㄵ: 'ㄴㅈ',
  ㄶ: 'ㄴㅎ',
  ㄺ: 'ㄹㄱ',
  ㄻ: 'ㄹㅁ',
  ㄼ: 'ㄹㅂ',
  ㄽ: 'ㄹㅆ',
  ㄾ: 'ㄹㅌ',
  ㄿ: 'ㄹㅍ',
  ㅀ: 'ㄹㅎ',
  ㅄ: 'ㅂㅆ'
}
const aspirate: Record<string, string> = { ㄱ: 'ㅋ', ㄷ: 'ㅌ', ㅂ: 'ㅍ', ㅈ: 'ㅊ' }
const tense: Record<string, string> = { ㄱ: 'ㄲ', ㄷ: 'ㄸ', ㅂ: 'ㅃ', ㅅ: 'ㅆ', ㅈ: 'ㅉ' }
const nasal: Record<string, string> = { ㄱ: 'ㅇ', ㄷ: 'ㄴ', ㅂ: 'ㅁ' }
function terminal(c: string) {
  if ('ㄲㅋㄳㄺ'.includes(c)) return 'ㄱ'
  if ('ㅅㅆㅈㅊㅌㅎ'.includes(c)) return 'ㄷ'
  if ('ㅍㄿㅄ'.includes(c)) return 'ㅂ'
  if ('ㄵㄶ'.includes(c)) return 'ㄴ'
  if ('ㄼㄽㄾㅀ'.includes(c)) return 'ㄹ'
  if (c === 'ㄻ') return 'ㅁ'
  return c
}
function word(s: string) {
  const syllables = [...s].map((c) => {
    const n = c.charCodeAt(0) - 0xac00
    return { on: initials[Math.floor(n / 588)], medial: Math.floor(n / 28) % 21, tail: finals[n % 28] }
  })
  for (const [i, a] of syllables.entries()) {
    if (a.tail === ' ') continue
    const b = syllables[i + 1],
      pair = clusters[a.tail],
      last = pair?.[1] ?? a.tail,
      first = pair?.[0] ?? ' '
    if (!b) {
      a.tail = terminal(a.tail)
      continue
    }
    if (b.on === 'ㅇ' && last !== 'ㅇ') {
      a.tail = first
      if (last !== 'ㅎ') b.on = last
      if (b.medial === 20 && (last === 'ㄷ' || last === 'ㅌ')) b.on = last === 'ㄷ' ? 'ㅈ' : 'ㅊ'
      continue
    }
    if (last === 'ㅎ' && (aspirate[b.on] || b.on === 'ㅅ')) {
      a.tail = first
      b.on = aspirate[b.on] ?? 'ㅆ'
      continue
    }
    if (b.on === 'ㅎ' && aspirate[last]) {
      a.tail = first
      b.on = last === 'ㄷ' && b.medial === 20 ? 'ㅊ' : aspirate[last]
      continue
    }
    a.tail = a.tail === 'ㄺ' && b.on === 'ㄱ' ? 'ㄹ' : terminal(a.tail)
    if (a.tail === 'ㄴ' && b.on === 'ㄹ') a.tail = 'ㄹ'
    else if (a.tail === 'ㄹ' && b.on === 'ㄴ') b.on = 'ㄹ'
    else if (b.on === 'ㄹ' && 'ㄱㄷㅂㅁㅇ'.includes(a.tail)) b.on = 'ㄴ'
    if (nasal[a.tail] && (b.on === 'ㄴ' || b.on === 'ㅁ')) a.tail = nasal[a.tail]
    else if ((nasal[a.tail] || (last === 'ㄱ' && pair)) && tense[b.on]) b.on = tense[b.on]
  }
  return syllables
    .map((a) =>
      String.fromCharCode(0xac00 + 588 * initials.indexOf(a.on) + 28 * a.medial + finals.indexOf(a.tail))
    )
    .join('')
}
export const g2p = (text: string) => text.replace(/[가-힣]+/g, word)
