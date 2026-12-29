import { readFileSync, mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
const dest = 'qa-results/inventory/'
for (const folder of ['docs/qa', dest]) mkdirSync(folder, { recursive: true })
execFileSync(process.execPath, ['scripts/audit50.mjs', '--qa'], { stdio: 'inherit' })
const previous = JSON.parse(readFileSync('reports/feature-implementation-matrix.json', 'utf8')).matrix
const rows = previous.map((x) => ({
  ...x,
  sourceEvidence: 'docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록',
  manualTest: '50번 모듈 시험 기록 참조. 개별 수동 재검증 미확인',
  finalStatus: x.finalStatus === 'EXTERNAL_DEPENDENCY' ? 'BLOCKED' : x.finalStatus
}))
const groups = [
  [
    '진단 및 제작 검증',
    '설정 / 진단',
    'qa/service.ts',
    'phase50',
    'phase50',
    'PHASE_5_INTEGRATION_REPORT',
    '로컬 진단,편집 복원,장편 제작',
    '외부 종속성 재현'
  ],
  [
    'GPU와 재생 성능',
    '설정 / 하드웨어',
    'performance/monitor.ts',
    'performance51',
    'performance51',
    'PERFORMANCE_OPTIMIZATION_REPORT',
    '하드웨어 조사,미리보기 계측,인코더 시험',
    '다른 GPU와 드라이버'
  ],
  [
    '프록시 및 캐시',
    '미디어 / 프록시',
    'proxy/library.ts',
    'cache52',
    'proxy52',
    'PROXY_CACHE_TEST_REPORT',
    '프록시 생성,원본 연결,캐시 정리',
    '다른 저장장치'
  ],
  [
    '대규모 편집',
    '타임라인 / 시퀀스',
    'large/journal.ts',
    'large53',
    'large53',
    'LARGE_PROJECT_TEST_REPORT',
    '시퀀스,클립 인덱스,증분 기록',
    '3시간 전체 렌더'
  ],
  [
    '자동 저장 및 복구',
    '설정 / 자동 저장',
    'recovery/operations.ts',
    'recovery54',
    'recovery54',
    'RECOVERY_TEST_REPORT',
    '체크포인트,복구 사본,손상 검사',
    '실제 정전'
  ],
  [
    '영어와 한국어',
    '설정 / 언어',
    '../shared/i18n/model.ts',
    'locale55',
    'locale55',
    'I18N_TEST_REPORT',
    '언어 전환,지역 설정,콘텐츠 언어',
    '전체 동적 오류 문구'
  ],
  [
    'BARA CANVAS',
    'CANVAS 연결',
    'exchange/service.ts',
    'exchange56',
    'canvas56',
    'CANVAS_INTEGRATION_TEST_REPORT',
    '레이어 가져오기,연결 갱신,출력',
    '모든 네이티브 효과'
  ],
  [
    'BARA ENGINE',
    '3D Studio',
    'scene3d/service.ts',
    'scene57',
    'scene57',
    'ENGINE_INTEGRATION_TEST_REPORT',
    '장면 가져오기,카메라,렌더 캐시',
    '엔진 실시간 연동과 모든 물리 효과'
  ],
  [
    'Windows',
    '설치 프로그램 / 첫 실행',
    'desktop.ts',
    'windows58',
    'packaged58',
    'PACKAGING_TEST_REPORT',
    '설치 및 복구,첫 실행,제거와 사용자 파일 보존',
    '별도 PC,서명,재배포 승인'
  ]
]
for (const [
  i,
  [featureName, uiEntryPoint, service, unit, test, report, features, knownIssues]
] of groups.entries()) {
  const developmentPhase = i + 50
  const runtimeEntryPoint = ('src/main/' + service).replace('main/../', '')
  for (const [n, requirement] of features.split(',').entries()) {
    const evidence = ['docs/' + report + '.md']
    const implementationFiles = [runtimeEntryPoint]
    const unitTest = { file: 'tests/unit/' + unit + '.test.ts' }
    const e2eTest = { file: 'tests/e2e/' + test + '.spec.ts' }
    const available = [...evidence, ...implementationFiles, unitTest.file, e2eTest.file].every((x) =>
      existsSync(x)
    )
    const dataModel = [
      '로컬 보고서',
      '하드웨어 환경 설정',
      '프록시 인덱스',
      '프로젝트 및 저널',
      '복구 저장소',
      '프로필 및 프로젝트 언어',
      'canvasLinks',
      '장면 및 미디어',
      '사용자 프로필 및 HKCU'
    ][i]
    const support = [2, 3, 5, 6, 7].includes(i) ? '대표 작업만 확인' : 'NOT_APPLICABLE'
    rows.push({
      featureId: developmentPhase + '-0' + (n + 1),
      developmentPhase,
      featureName,
      requirement,
      implementationFiles,
      uiEntryPoint,
      runtimeEntryPoint,
      dependencies: service,
      dataModel,
      saveSupport: dataModel,
      restoreSupport: dataModel,
      previewSupport: support,
      exportSupport: support,
      unitTest,
      e2eTest,
      evidence,
      sourceEvidence: evidence[0],
      manualTest: '해당 단계 실행 기록 참조, 독립 수동 재현 미확인',
      knownIssues,
      finalStatus: available ? 'PARTIAL' : 'IMPLEMENTED_UNVERIFIED'
    })
  }
}
rows.push({
  featureId: '18-00',
  developmentPhase: 18,
  featureName: '18번 원문',
  requirement: '17번이 두 번 첨부됨',
  sourceEvidence: 'docs/PHASE_5_INTEGRATION_REPORT.md',
  finalStatus: 'REQUIREMENT_UNKNOWN',
  knownIssues: '원본 대조 불가'
})
for (const x of rows) {
  if (x.implementationFiles?.some((f) => !existsSync(f))) x.finalStatus = 'IMPLEMENTED_UNVERIFIED'
  x.issueId = x.finalStatus === 'VERIFIED' ? null : 'QA59-' + x.featureId
  x.remainingWork = x.knownIssues
}
const summary = {}
for (const r of rows) summary[r.finalStatus] = (summary[r.finalStatus] ?? 0) + 1
const name = 'docs/qa/FEATURE_TRACEABILITY_MATRIX'
writeFileSync(name + '.json', JSON.stringify({ summary, matrix: rows }, null, 2) + '\n')
const lines = [
  '# 단계 01–58 검증표',
  '',
  '기존 단계별 모듈 시험과 대표 작업 기준이다. 59번의 개별 재시험 결과는 별도 기록한다. 전체 세부 요구 개수는 미확정이다. [상세 필드](FEATURE_TRACEABILITY_MATRIX.json)',
  '',
  '|ID|작업|진입점|코드|상태|근거|',
  '|---|---|---|---|---|---|',
  ...rows.map((x) =>
    [x.featureId, x.requirement, x.uiEntryPoint, x.runtimeEntryPoint, x.finalStatus, x.sourceEvidence]
      .map((y) => String(y ?? '—').replaceAll('|', '/'))
      .join('|')
  )
]
writeFileSync(name + '.md', lines.join('\n') + '\n')
console.log(summary)
