import { readFileSync, writeFileSync } from 'node:fs'
const read = (name) =>
  JSON.parse(readFileSync('reports/' + name + '.json', 'utf8'))
const before = read('before'),
  after = read('after')
if (after.gpu !== before.gpu || after.version !== before.version)
  throw Error('환경 불일치')
const out = [
  '# 성능 비교',
  '',
  before.version + ' · ' + before.gpu,
  '',
  '화면 배율 1, 240Hz 기준, 표준 난이도, 5초 예열 후 20초 이상 3회. 평원은 6족 전진, 공업지대는 정지한 차체에 방류, 북부는 폭풍 상태 유지. 장면 진입은 측정에서 제외했다. 프레임 간격을 사용했으며 GPU 연산 시간은 측정하지 않았다. 각 칸은 3회 중앙값이다. 최대치는 3회 중 최댓값이다.',
  '',
  '| 장면 | 환경 | 변경 전 FPS / P95 ms | 변경 후 FPS / P95 ms | 목표 | 판정 |',
  '|---|---|---|---|---|---|',
]
const detail = [
  '',
  '| 장면 | 평균 간격 ms | P50 / P99 ms | 50ms 초과 | 호출 전 → 후 | 삼각형 전 → 후 | 제출 CPU ms 전 → 후 | 시뮬레이션 ms | 최대 입자 / 음원 |',
  '|---|---|---|---|---|---|---|---|---|',
]
for (const width of [1280, 1920])
  for (const [area, name] of Object.entries({
    salt: '평원',
    port: '방류',
    north: '폭풍',
  })) {
    const rows = (r) =>
      r.runs.filter((x) => x.area === area && x.width === width)
    const a = rows(before),
      b = rows(after)
    if (
      a.length !== 3 ||
      b.length !== 3 ||
      [...a, ...b].some((r) => r.ms < 20000 || r.buffer !== b[0].buffer)
    )
      throw Error('측정 누락')
    const med = (set, k) => set.map((x) => x[k]).sort((a, b) => a - b)[1]
    const pair = (k) => med(a, k) + ' → ' + med(b, k)
    const pass =
      med(b, 'fps') >= (width === 1280 ? 30 : 60) &&
      med(b, 'p95') <= (width === 1280 ? 40 : 22)
    out.push(
      [
        '',
        name,
        b[0].buffer + (width === 1280 ? ' 낮음' : ' 보통'),
        med(a, 'fps') + ' / ' + med(a, 'p95'),
        med(b, 'fps') + ' / ' + med(b, 'p95'),
        width === 1280 ? '30 / 40' : '60 / 22',
        pass ? '충족' : '미달',
        '',
      ].join('|'),
    )
    detail.push(
      [
        '',
        width + ' ' + name,
        (1000 / med(b, 'fps')).toFixed(2),
        med(b, 'p50') + ' / ' + med(b, 'p99'),
        med(b, 'slow'),
        pair('calls'),
        pair('tris'),
        pair('cpu'),
        med(b, 'sim'),
        Math.max(...b.map((r) => r.peak)) +
          ' / ' +
          Math.max(...b.map((r) => r.audio)),
        '',
      ].join('|'),
    )
  }
writeFileSync(
  'reports/PERFORMANCE.md',
  [
    ...out,
    ...detail,
    '',
    '원자료는 before.json과 after.json이다. load는 준비 시작부터 첫 화면 갱신까지의 경과 시간이다. 입자는 재사용 효과 풀과 평원 먼지를 집계했다. 북부 고정 바람 76개는 변경 전 계수에서 빠져 있고 변경 후에는 포함했다. 음원은 Web Audio 활성 소스이며 로컬 음성 합성은 제외했다. 장치 부하와 브라우저 동기화의 영향을 받으므로 수치 차이를 단일 원인의 효과로 해석하지 않는다.',
    '',
  ].join('\n'),
)
