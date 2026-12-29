import { manifest, type Scene, type V } from '../src/shared/scene3d/model'
import { digest } from '../src/main/exchange/safe'
export function example57() {
  const entities: unknown[] = [],
    animations: unknown[] = []
  const add = (
    id: string,
    type: string,
    position: V,
    scale: V,
    color: string,
    props: Record<string, unknown> = {}
  ) => entities.push({ id, type, name: id, position, scale, color, ...props })
  const gold = '#e48d35',
    iron = '#335576',
    ice = '#acc9d3',
    mint = '#32c4bc',
    dark = '#122537'
  const box = (id: string, pos: V, scale: V, c: string) => add(id, 'box', pos, scale, c)
  box('Foundation', [0, -0.27, 0], [34, 0.46, 26], '#142233')
  box('Base', [0, 0.16, 0], [10, 0.36, 4.4], iron)
  box('Rail', [0, 0.37, 0.2], [9.6, 0.12, 3.8], dark)
  for (const i of [-1, 1]) {
    box('Support ' + i, [4.3 * i, 2.23, -0.6], [0.3, 3.66, 1], iron)
    box('Strip ' + i, [4.3 * i, 2.23, -0.08], [0.06, 3.51, 0.02], mint)
  }
  box('Bridge', [0, 4, -0.6], [8.75, 0.32, 0.48], iron)
  for (let i = 0; i < 20; i++) box('Floor ' + i, [i - 10, -0.034, 0], [0.013, 0.008, 11], '#4a6370')
  for (let i = 0; i < 11; i++) box('Guide ' + i, [0, -0.034, i - 5], [19, 0.008, 0.01], '#4a6370')
  for (let i = -3; i <= 3; i++) {
    const x = i * 2.216
    if (Math.abs(i) === 3) continue
    const y = i === -2 || i === 2 ? 1.28 : 2.12
    if (Math.abs(i) === 2) continue
    box('Bracket ' + i, [x, 1.55, -0.6], [0.57, 2.52, 0.73], '#41617a')
    add('Rotor ' + i, 'gear', [x, y, 0.4], [2.36, 2.36, 0.42], i ? ice : gold, {
      metal: 0.38,
      rough: 0.32,
      rotationDeg: [0, 0, i ? 7.5 : 0]
    })
    animations.push({ target: 'Rotor ' + i, spin: [0, 0, i ? -28 : 28] })
    for (const [n, r, z, c] of [
      ['Bearing', 0.67, 0.78, iron],
      ['Axle', 0.48, 0.94, dark],
      ['Bolt', 0.29, 1.03, mint]
    ] as const) {
      add(n + i, 'cylinder', [x, y, z], [r, 0.29, r], c, { rotationDeg: [90, 0, 0] })
    }
  }
  for (const x of [-3.77, 3.77]) {
    for (let i = 0; i < 7; i++)
      add('Scale ' + x + ' ' + i, 'box', [x + 0.28, 0.52 + i * 0.44, 0.43], [0.15, 0.025, 0.045], mint)
    add('Buffer ' + x, 'cylinder', [x, 0.51, 0.4], [0.74, 0.19, 0.74], dark)
  }
  add('Ball', 'sphere', [-3.77, 3.4, 0.4], [0.52, 0.52, 0.52], gold, { metal: 0.25 })
  add('Gauge', 'cylinder', [3.77, 1.8, 0.4], [0.4, 2.31, 0.4], mint, { opacity: 0.62 })
  add('Title', 'text', [0, 2.12, 12], [0.9, 0.9, 0.9], '#fff0cc', { name: 'KINETIC', emission: '#502708' })
  add('End', 'text', [0, 2.12, 22], [0.66, 0.66, 0.66], '#e1ffff', { name: 'BARA STUDIO' })
  for (const z of [12, 22]) box('Rule ' + z, [0, 1.56, z], [4.1, 0.024, 0.035], mint)
  const samples: Scene['simulationCaches'][number]['samples'] = []
  let y = 3.4,
    vy = 0
  for (let i = 0; i <= 3600; i++) {
    samples.push({ frame: i, position: [-3.77, y, 0.4] })
    vy -= 9.81 / 60
    y += vy / 60
    if (y < 0.865) {
      y = 0.865
      vy = -vy * 0.84
    }
    if (i % 240 === 239) {
      y = 3.4
      vy = 0
    }
  }
  const cameras: unknown[] = [],
    shots: unknown[] = []
  const shoot = (
    start: number,
    end: number,
    name: string,
    subtitle: string,
    target: V,
    fov: number,
    positions: V[],
    transition = 0
  ) => {
    const id = 'c' + start
    cameras.push({
      id,
      name,
      path: 'spline',
      constant: true,
      keys: positions.map((position, i) => ({
        frame: Math.round(start + ((end - start - 1) * i) / (positions.length - 1)),
        position,
        target,
        fov,
        interpolation: 'linear'
      }))
    })
    shots.push({ id: 's' + start, cameraId: id, start, name, subtitle, transition })
  }
  shoot(0, 150, '01 · Kinetic', '운동의 전달   /   A STUDY IN MOTION', [0, 1.95, 12], 39, [
    [2, 2.75, 18],
    [0, 2.1, 16.9],
    [-0.25, 2.12, 16.55]
  ])
  shoot(
    150,
    450,
    '02 · Establish',
    '전체 구조   /   MECHANISM',
    [0, 1.58, 0.1],
    46,
    [
      [8, 11, 5],
      [3, 8, 8],
      [-4, 4.8, 8]
    ],
    12
  )
  shoot(
    450,
    750,
    '03 · Track',
    '회전축과 구동 기어   /   DRIVE TRAIN',
    [0, 2.12, 0.3],
    42,
    [
      [-4.7, 3.3, 5.4],
      [0, 2.7, 4.4],
      [4.2, 2.3, 4.8]
    ],
    14
  )
  shoot(
    750,
    1050,
    '04 · Motion',
    '낙하와 반발   /   교육용 가상 시뮬레이션',
    [-3, 2.06, 0.45],
    48,
    [
      [-5.7, 3.15, 4.5],
      [-3.6, 2.7, 4.3],
      [-2, 2.26, 4.75]
    ],
    9
  )
  shoot(
    1050,
    1350,
    '05 · Parts',
    '부품 알아보기   /   COMPONENTS',
    [0, 2, 0.3],
    43,
    [
      [3.4, 4.6, 7.5],
      [1, 3.2, 7.35],
      [-1.6, 2.45, 7.2]
    ],
    12
  )
  shoot(1350, 1450, '06 · Profile', '', [-1, 1.92, 0.3], 43, [
    [-6, 3, 3.4],
    [-5, 2, 3.4]
  ])
  shoot(
    1450,
    1550,
    '07 · Detail',
    '',
    [1, 2.3, 0.4],
    43,
    [
      [2, 0.8, 4],
      [2.8, 2.3, 3.2]
    ],
    8
  )
  shoot(1550, 1650, '08 · Wide', '', [0, 1.8, 0], 46, [
    [3.4, 3.5, 7],
    [6, 5, 8]
  ])
  shoot(
    1650,
    1800,
    '09 · Closing',
    '시네마틱 스튜디오   /   3D STUDIO',
    [0, 2, 22],
    40,
    [
      [0, 2, 26.3],
      [0, 2.2, 27],
      [0.6, 2.5, 28.8]
    ],
    10
  )
  const when = '2026-12-28T00:00:00.000Z'
  return manifest.parse({
    schemaVersion: 1,
    sceneId: 'kinetic',
    sceneName: 'Kinetic · 동력 전달',
    sourceApplication: 'BARA STUDIO',
    sourceApplicationVersion: '0.10',
    sourceProjectId: 'Studio-57',
    sourceRevision: '1',
    createdAt: when,
    modifiedAt: when,
    coordinateSystem: 'local',
    handedness: 'right',
    upAxis: 'Y',
    unitScale: 1,
    frameRateNumerator: 30,
    frameRateDenominator: 1,
    startFrame: 0,
    endFrame: 1800,
    resolution: { width: 1920, height: 1080 },
    colorSpace: 'sRGB',
    entities,
    cameras,
    shots,
    lights: [
      { type: 'ambient', position: [0, 0, 0], intensity: 1.1, color: '#eef6ff' },
      ...(
        [
          [4, 7, 3],
          [-4, 3, 4],
          [-2, 6, -4]
        ] as V[]
      ).map((position, i) => ({
        type: 'directional',
        position,
        color: ['#ffead4', '#98eeff', '#fff5e8'][i],
        intensity: [2.7, 1.7, 2.1][i]
      }))
    ],
    materials: [],
    textures: {},
    models: {},
    animations,
    simulationCaches: [
      {
        id: 'Drop',
        type: 'rigid',
        sourceRevision: '1',
        target: 'Ball',
        rate: { num: 60, den: 1 },
        complete: true,
        samples,
        checksum: digest(JSON.stringify(samples))
      }
    ],
    renderPasses: [],
    environment: { background: '#091120' },
    dependencies: [],
    checksums: {},
    annotations: [
      { target: 'Bolt0', from: 1050, to: 1350, label: '회전축  /  SHAFT' },
      { target: 'Rotor 1', from: 1140, to: 1350, label: '종동 기어  /  DRIVEN GEAR' },
      { target: 'Ball', from: 750, to: 1040, label: '낙하체  /  DROP' }
    ]
  })
}
