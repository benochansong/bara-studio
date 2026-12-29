import type { DirectorContext, Row } from './context'
import { speeds, tempos, type Settings, type Tune, type moods } from './model'
import { strength } from './presets'
export const holes = /\d[\d,.:]*\s*[%원만억배명위년]?|임금|연봉|최고|순위|salary|rank|million/i
export const keyWords = (x: string) => x.match(/[\p{L}\p{N}%-]{2,}/gu) ?? []
export function purpose(x: DirectorContext, c: Settings) {
  const t = x.topic + ' ' + c.style
  const inferred = /short/i.test(t)
    ? 'Shorts'
    : /비교|versus/i.test(t)
      ? 'Compare'
      : /뉴스|News/i.test(t)
        ? 'News'
        : /직업|Career/i.test(t)
          ? 'Career'
          : /성장|Development/i.test(t)
            ? 'Inspire'
            : /다큐|Documentary/i.test(t)
              ? 'Document'
              : /과학|Science/i.test(t)
                ? 'Explain'
                : /역사|history/i.test(t)
                  ? 'Historical Explanation'
                  : /기술|technology/i.test(t)
                    ? 'Technology Introduction'
                    : /경제|Economic/i.test(t)
                      ? 'Analyze'
                      : /Story/i.test(t)
                        ? 'Tell a story'
                        : 'Educate'
  return c.purpose === 'Auto' ? inferred : c.purpose
}
export const roles = [
  'Hook',
  'Opening',
  'Introduction',
  'Background',
  'Problem',
  'Explanation',
  'Development',
  'Example',
  'Comparison',
  'Conflict',
  'Turning Point',
  'Resolution',
  'Key Message',
  'Summary',
  'Conclusion',
  'Call To Action',
  'Outro'
] as const
function role(r: Row, n: number, first: boolean, open: boolean) {
  const t = r.script
  if (!r.index) return roles[0]
  if (/구독|댓글|subscribe|comment/i.test(t)) return roles[15]
  if (r.index === n - 1) return roles[16]
  if (/정리|요약|summary/i.test(t)) return roles[13]
  if (r.index > n * 0.93) return roles[14]
  if (open) return roles[1]
  if (/전환점|바뀌|turning/i.test(t)) return roles[10]
  if (/문제|고민|problem|어려/i.test(t)) return roles[4]
  if (/반면|차이|비교|compar/i.test(t)) return roles[8]
  if (/갈등|충돌|conflict/i.test(t)) return roles[9]
  if (/핵심|중요|기억|key|important/i.test(t)) return roles[12]
  if (/해결|방법|solution/i.test(t)) return roles[11]
  if (/사례|예를|example/i.test(t)) return roles[7]
  if (/배경|과거|역사|history/i.test(t)) return roles[3]
  return first ? roles[2] : (r.index % n) % 3 ? roles[5] : roles[6]
}
function tone(t: string, pos: number): (typeof moods)[number] {
  for (const [regex, m] of [
    [/위험|긴장|위기|risk/i, 'Tension'],
    [/불안|고민|문제|걱정|problem/i, 'Concern'],
    [/시작|희망|내일|hope/i, 'Hope'],
    [/놀라|반전|surprise/i, 'Surprise'],
    [/해결|안심|relief/i, 'Relief'],
    [/확신|성공|success/i, 'Confidence'],
    [/돌아|생각|기억|think/i, 'Reflection'],
    [/노력|도전|결심|try/i, 'Determination'],
    [/흥미|기대|exciting/i, 'Excitement'],
    [/미래|성장|future/i, 'Inspiration'],
    [/질문|왜|\?|why/i, 'Curiosity']
  ] as const)
    if (regex.test(t)) return m
  return pos === 0 ? 'Curiosity' : pos > 0.9 ? 'Calmness' : 'Neutral'
}
// Extract phrases verbatim. Avoid elevating conjugated verbs, particles or ordinals into cards.
const vocabulary =
  /산업용 로봇|미래 산업|반도체 산업|반도체|양자컴퓨팅|양자컴퓨터|인공지능|자기계발|직업|전기설비|산업안전|공조냉동|에너지관리|배관|용접|잡는 힘|힘 센서|위치와 힘|제어기|기준|돌기|로봇 팔|센서|사진|모터|카메라|금속 덮개|흠집|회로|장비 기록|학습 자료|스위치|실험실|물리학자|큐비트|전자|자석|추진 장치|배터리|에너지|마이크|부품|항공기|설계도|모빌리티|신호|전력|온도|종이컵|작업대|경로|집게|접촉|출발점과 도착점|관찰|도전|습관|아침|퇴근길|사무실|성장|변화|결심|마음|순간|실험|계산|격자|집중|데이터|시뮬레이션/g
export function termsFor(text: string) {
  const named = text.match(vocabulary) ?? []
  if (named.length) return named.sort((a, b) => b.length - a.length)
  return keyWords(text).filter(
    (w) =>
      /^[A-Za-z]{5,}$/.test(w) &&
      !/^(these|those|about|there|their|which|today|where|should|could|would|another|before|after|something|think|first|second|third|however|because)$/i.test(
        w
      )
  )
}
export function analyze(x: DirectorContext, r: Row, c: Settings, t: Tune) {
  const { index: i, script, start, seconds, refs, media, cues } = r,
    l = c.levels,
    first = x.rows[i - 1]?.chapter !== r.chapter,
    last = x.rows[i + 1]?.chapter !== r.chapter,
    open = start < x.fps * c.opening,
    roleName = role(r, x.rows.length, first, open),
    real = refs.filter((a) => a.real),
    sources = [...new Set(refs.flatMap((a) => a.sources))],
    verified = refs.length > 0 && refs.every((a) => a.verified && a.sources.length && !a.changed),
    numbers = script.match(/\d[\d,.]*\s*(?:%|원|배|명|위|년)?/g) ?? [],
    sensitive = holes.test(script),
    blocked = sensitive && !verified,
    audience = c.audience || x.prod?.audience || x.w?.settings.audience || 'General',
    slow = /beginner|처음|기초|초보/i.test(audience),
    expert = /expert|전문/i.test(audience),
    cps = Math.max(
      0,
      ...cues.map(
        ({ c }) => (c.text.replace(/\s/g, '').length * x.fps) / Math.max(1, c.endFrame - c.startFrame)
      )
    ),
    speed = script.replace(/\s/g, '').length / Math.max(0.1, seconds),
    terms = script.match(/\b[A-Z]{2,}\b|[가-힣]{7,}/g) ?? [],
    density = Math.min(
      100,
      Math.round(Math.max(cps, speed) * 4 + numbers.length * 9 + terms.length * 5 + r.overlays.length * 18)
    ),
    dense = density > Math.min(85, 35 + l.density * 0.54 + (expert ? 10 : slow ? -12 : 0)),
    importance =
      first || roleName === 'Key Message' || t.important
        ? 'Critical'
        : last || sensitive || r.scene?.star || r.scene?.priority === 'High'
          ? 'High'
          : !script
            ? 'Optional'
            : roleName === 'Example'
              ? 'Supporting'
              : 'Normal',
    major = ['Critical', 'High'].includes(importance),
    emotion = t.emotion ?? tone(script, i / x.rows.length),
    intensity =
      t.strength ??
      strength(l.emotion, (major ? 64 : emotion === 'Neutral' ? 28 : 46) + (emotion === 'Tension' ? 16 : 0)),
    focus = purpose(x, c),
    [lo, hi] = speeds[tempos.indexOf(c.tempo)] ?? [c.hold, c.hold],
    target =
      t.hold ??
      (c.tempo === 'Custom'
        ? c.hold
        : Math.round(
            10 *
              Math.max(
                1,
                (lo + (hi - lo) * (1 - l.speed / 100)) *
                  (slow ? 1.23 : expert ? 0.9 : 1) *
                  (dense ? 1.3 : open ? 0.8 : 1) *
                  (focus === 'Shorts' ? 0.8 : focus === 'Document' ? 1.1 : 1)
              )
          ) / 10),
    safeWords = [...(r.scene?.keywords ?? []), ...keyWords(script)].filter(
      (a) =>
        script.includes(a) &&
        a.length <= 16 &&
        !holes.test(a) &&
        !/(입니다|했습니다|있습니다|하세요|있는|하는|보입니다|합니다|이것|그리고|우리는|그대로|됩니다|경우|작은|먼저|전에|하는지|같은|하나|있는지|아니라|위에|여기|이제|번의|에서|으로|적인|때는|니다|해요)$/.test(
          a
        )
    ),
    keyword = blocked
      ? ''
      : numbers.length && verified
        ? numbers[0]
        : first && !holes.test(r.chapterName) && r.chapterName.length < 19 && r.scene
          ? r.chapterName
          : (termsFor(script).find((w) => !holes.test(w)) ??
            safeWords.find((w) => w.length > 2 && /^[A-Z]+$/.test(w)) ??
            ''),
    gap = real.length ? Math.max(0, r.end / x.fps - real[real.length - 1].end) : 0
  const visual =
      r.scene?.footage === 'Required'
        ? 'Real Footage'
        : sensitive && verified
          ? 'Chart'
          : blocked
            ? 'Document Reference'
            : /로봇|기술|과학|machine|robot/i.test(script)
              ? 'Technical Diagram'
              : /Story|Development/.test(c.style)
                ? 'Character Illustration'
                : roleName === 'Comparison'
                  ? 'Infographic'
                  : r.shots[0]?.visual || 'User Video',
    warm = ['Hope', 'Inspiration', 'Relief'].includes(emotion),
    tense = ['Tension', 'Concern'].includes(emotion)
  const direction = {
    visual,
    lighting: warm ? 'Warm light' : tense ? 'Low key' : 'Soft light',
    sound: warm ? 'Calm music' : tense ? 'Sparse texture' : l.music > 55 ? 'Atmospheric' : 'Voice first',
    evidence: script.slice(0, 200),
    secondary: t.emotion ? tone(script, i / x.rows.length) : null
  }
  return {
    direction,
    role: roleName,
    first,
    last,
    open,
    emotion,
    intensity,
    importance,
    major,
    sensitive,
    blocked,
    sources,
    verified,
    numbers,
    cps,
    density,
    dense,
    target,
    keyword,
    gap,
    terms,
    readable: cps <= (slow ? 10 : expert ? 19 : 15),
    audience,
    focus,
    cutRate: Math.round((media.length * 60) / Math.max(seconds, 0.1))
  }
}
