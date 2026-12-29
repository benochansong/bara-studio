import type { Study } from './model'
export const directory = [
  ['KOSIS 국가통계포털', 'kosis.kr', 'Statistics', ''],
  ['공공데이터포털', 'www.data.go.kr', 'Statistics', ''],
  ['국가데이터처', 'mods.go.kr', 'Statistics', ''],
  ['고용노동부', 'www.moel.go.kr', 'Employment', ''],
  ['한국고용정보원', 'www.keis.or.kr', 'Employment', ''],
  ['고용24', 'www.work24.go.kr', 'Employment', ''],
  ['한국산업인력공단', 'www.hrdkorea.or.kr', 'Training', ''],
  ['Q-Net', 'www.q-net.or.kr', 'Certification', ''],
  ['한국산업안전보건공단', 'www.kosha.or.kr', 'Safety', ''],
  ['국가법령정보센터', 'www.law.go.kr', 'Law', ''],
  ['산업통상부', 'www.motir.go.kr', 'Industry', ''],
  ['국토교통부', 'www.molit.go.kr', 'Construction', ''],
  ['한국은행', 'www.bok.or.kr', 'Economy', ''],
  ['ECOS 경제통계시스템', 'ecos.bok.or.kr', 'Economy', ''],
  ['DART 전자공시시스템', 'dart.fss.or.kr', 'Filings', ''],
  ['한국거래소', 'www.krx.co.kr', 'Finance', ''],
  ['한국에너지공단', 'www.energy.or.kr', 'Energy', ''],
  ['한국전력공사', 'www.kepco.co.kr', 'Energy', ''],
  ['한국산업단지공단', 'www.kicox.or.kr', 'Industry', ''],
  ['과학기술정보통신부', 'www.msit.go.kr', 'Science', ''],
  ['World Bank', 'www.worldbank.org', 'Economy', 'data.worldbank.org/summary-terms-of-use'],
  ['IMF', 'www.imf.org', 'Economy', 'www.imf.org/en/about/copyright-and-terms'],
  ['OECD', 'www.oecd.org', 'Economy', 'www.oecd.org/en/about/terms-conditions.html'],
  ['United Nations', 'www.un.org', 'Statistics', 'www.un.org/en/about-us/terms-of-use/'],
  ['IEA', 'www.iea.org', 'Energy', 'www.iea.org/terms'],
  ['ILO', 'www.ilo.org', 'Employment', 'guide-supervision.ilo.org/copyright-and-permissions/'],
  ['Federal Reserve Board', 'www.federalreserve.gov', 'Finance', 'www.federalreserve.gov/disclaimer.htm'],
  ['FRED', 'fred.stlouisfed.org', 'Finance', 'fred.stlouisfed.org/docs/api/terms_of_use.html'],
  ['BLS', 'www.bls.gov', 'Employment', 'www.bls.gov/opub/copyright-information.htm'],
  ['SEC', 'www.sec.gov', 'Filings', 'www.sec.gov/about/developer-resources'],
  ['NASA', 'www.nasa.gov', 'Science', 'www.nasa.gov/nasa-brand-center/'],
  ['ESA', 'www.esa.int', 'Science', 'www.esa.int/terms-and-conditions'],
  ['ITU', 'www.itu.int', 'Science', 'www.itu.int/en/about/Pages/terms-of-use.aspx'],
  ['arXiv', 'arxiv.org', 'Science', 'info.arxiv.org/help/license/index.html'],
  ['Crossref', 'www.crossref.org', 'Science', 'www.crossref.org/documentation/principles-practices/'],
  ['PubMed', 'pubmed.ncbi.nlm.nih.gov', 'Science', 'pubmed.ncbi.nlm.nih.gov/help/'],
  ['NIST', 'www.nist.gov', 'Science', '']
].map(([name, host, category, terms], i) => ({
  name,
  host,
  category,
  region: i < 20 ? 'KR' : 'World',
  terms: terms ? 'https://' + terms : '',
  url: 'https://' + host + '/',
  checked: '2026-12-27'
}))
export function domain(url: string) {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '')
  } catch {
    return ''
  }
}
export function listed(url: string) {
  const h = domain(url)
  return directory.find((d) => h === domain(d.url) || h.endsWith('.' + domain(d.url)))
}
export function plan(s: Study) {
  const t = s.topic.trim()
  if (!t) throw Error('topic')
  const careers = /직업|기술직|기술 분야|자격|career/i.test(t)
  const en = /양자/.test(t) ? 'quantum computing industry' : careers ? 'skilled trades' : t
  const items = [
    t + ' ' + s.keywords,
    t + ' 공식 통계',
    t + ' 연구 보고서 filetype:pdf',
    en + ' data methodology',
    en + ' limitations',
    t + ' 반대 근거',
    t + ' ' + new Date().getFullYear()
  ]
  if (careers)
    items.push(
      '전기설비 주요 업무',
      '산업안전기사 응시 자격',
      '공조냉동기계기능사 교육과정',
      '에너지관리 취업 전망',
      '배관 용접 작업 안전 위험',
      '직업별 임금 통계 기준 연도',
      'HVAC technician employment',
      'industrial safety working conditions'
    )
  const qs = careers
    ? ['업무와 근무 환경은?', '응시 요건과 교육 과정은?', '임금 조사 대상과 기준 연도는?', '주요 위험은?']
    : ['무엇을 측정했는가?', '표본과 기준 시점은?', '반대 근거와 한계는?', '실제 성과와 계획의 차이는?']
  return [
    ...items.map((x) => x.trim()),
    ...(s.language === 'ko'
      ? qs
      : ['What was measured?', 'What was the reference period?', 'What are the limitations?']
    ).map((q) => t + ' ' + q)
  ]
    .map((x) => x.slice(0, 500))
    .join('\n')
}
export function urlKey(raw: string) {
  try {
    const u = new URL(raw)
    u.hash = ''
    for (const key of [...u.searchParams.keys()])
      if (/^(utm_|fbclid|gclid)/i.test(key)) u.searchParams.delete(key)
    u.searchParams.sort()
    return u.href.replace(/\/$/, '')
  } catch {
    return ''
  }
}
