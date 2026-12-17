import { test } from 'node:test'
import assert from 'node:assert/strict'
import { en } from '../src/en.ts'
import { ko } from '../src/ko.ts'
import { display, t } from '../src/i18n.ts'
import { validate } from '../src/validation.ts'
import { encodeSave, decodePoint } from '../src/wire.ts'
import { blank } from '../src/checkpoint.ts'
import { templates } from '../src/blueprints.ts'
import { readFileSync } from 'node:fs'
test('영어·한국어 키, 변수, 빈 값, 인라인 HTML과 접근성 문구', () => {
  const keys = Object.keys(en)
  assert.deepEqual(keys.sort(), Object.keys(ko).sort())
  const fields = (s) => s.match(/\{\w+\}/g)?.sort() || []
  for (const k of keys) {
    assert.ok(en[k].trim() && ko[k].trim(), k)
    assert.deepEqual(fields(en[k]), fields(ko[k]), k)
    assert.doesNotMatch(en[k], /[가-힣]|undefined/)
    if (!fields(ko[k]).length)
      assert.doesNotMatch(display(ko[k].replace(/<[^>]+>/g, '')), /[가-힣]/, k)
  }
  for (const [, value] of readFileSync('index.html', 'utf8').matchAll(
    /(?:>|aria-label=")([^<">]*[가-힣][^<">]*)/g,
  )) {
    assert.doesNotMatch(display(value), /[가-힣]/)
  }
  assert.equal(t('unknown-key'), en.unknown)
  assert.equal(display('좌현 방어 · 12 흡수'), 'Left shield blocked 12 damage.')
  assert.equal(
    display('신호기 2 점유 · 남은 잠금 1'),
    'Beacons secured: 2/3 · Locks remaining: 1',
  )
  assert.equal(
    display('E 회수함 · 고철 5 / 회로 1 회수'),
    'E Collect • Salvage crate • Scrap 5 + 1 circuit',
  )
  assert.equal(display('보조 구동기 장착'), 'Auxiliary Drive (equipped)')
  console.log(keys.length, 'localized keys')
})
test('이전 저장 언어 보완과 사용자 이름 유지', () => {
  const data = { ...blank(), schemaVersion: 1, revision: 1, savedAt: 0 }
  data.profile.plans.push({
    name: '톱니 <b> 방어막',
    layout: templates[0].layout,
  })
  data.profile.settings.music = 15
  for (const v of [null, 'ko-KR', 'en', 'ko', {}, undefined]) {
    data.profile.settings.language = v
    if (v === undefined) delete data.profile.settings.language
    const restored = validate(data)
    assert.equal(restored.profile.settings.language, v === 'ko' ? 'ko' : 'en')
    assert.equal(restored.profile.settings.music, 15)
    assert.deepEqual(restored.profile.plans, data.profile.plans)
  }
})
test('경로·장비·획득처·제작 부품 ID의 양방향 변환은 원본을 보존한다', () => {
  const point = {
    north: { route: '침수 지름길' },
    metrics: { crafted: ['측면 방어막', '정비 드론'] },
    cargo: {
      items: [
        { source: '톱니', state: '장착' },
        { source: '종지기', state: '분해' },
      ],
    },
  }
  const data = { run: { latest: point, entry: structuredClone(point) } }
  const { run } = encodeSave(data)
  assert.equal(run.latest.north.route, 'canal')
  assert.deepEqual(run.latest.metrics.crafted, ['shield', 'drone'])
  assert.deepEqual(run.latest.cargo.items, [
    { source: 'saw', state: 'equipped' },
    { source: 'west-bell', state: 'dismantled' },
  ])
  decodePoint(run.latest)
  assert.deepEqual(run.latest, point)
})
