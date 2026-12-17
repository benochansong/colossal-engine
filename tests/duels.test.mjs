import { test } from 'node:test'
import assert from 'node:assert/strict'
import { duel } from '../src/training.ts'
import { action, tick } from '../src/mission.ts'
import { resolveAttack, covered, strike } from '../src/combat.ts'
import { advanceEnemy, recover, releaseVeil } from '../src/behavior.ts'
import { fixedClock } from '../src/motion.ts'
import { C, distance } from '../src/config.ts'
import { manage } from '../src/power.ts'
function run(g, n, keys = '') {
  const set = new Set(keys.split(' '))
  for (let i = 0; i < n; i++) tick(g, set, C.step)
}
function start(id, kind = 'track') {
  const g = duel(id, kind, 1)
  run(g, 180, 'KeyW')
  assert.equal(g.time, 0)
  assert.equal(g.ready, 0)
  assert.equal(g.bus.grid.supply, 6)
  assert.equal(g.bus.grid.used, 6)
  return g
}
test('모의 교전 준비, 장비 잠금, 톱니 2초 예고와 4초 주기', () => {
  const g = start('saw')
  assert.equal(distance(g.p, g.enemy), 60)
  action(g, 'KeyG')
  action(g, 'KeyB')
  assert.equal(g.mode, 'drive')
  run(g, 119)
  assert.notEqual(g.ai.phase, 'warn')
  run(g, 1)
  assert.equal(g.ai.phase, 'warn')
  run(g, 119)
  assert.equal(g.processed.length, 0)
  run(g, 1)
  assert.equal(g.processed.length, 1)
  run(g, 240)
  assert.equal(g.bus.waves, 2)
  assert.equal(g.bus.warning, 2)
  run(g, 120)
  assert.equal(g.bus.reduced, 8)
  run(g, 120)
  assert.equal(g.processed.length, 3)
  assert.equal(g.bus.warning, 0)
  const h = start('saw')
  h.enemy = { x: h.p.x + 85, z: h.p.z }
  h.yaw = Math.PI / 3
  assert.ok(covered(h))
  strike(h, 1)
  assert.equal(h.hp, 96)
  h.yaw = (61 * Math.PI) / 180
  strike(h, 2)
  assert.equal(h.hp, 80)
  h.enemy.x += 0.01
  strike(h, 3)
  assert.equal(h.ai.miss, 1)
  assert.equal(h.hp, 80)
})
test('메아리의 고정 원, 복귀와 경계 및 중복 판정', () => {
  for (const delta of [9, 9.01, 0]) {
    const g = start('echo')
    run(g, 120)
    const mark = { ...g.ai.marked },
      enemy = { ...g.enemy }
    assert.deepEqual(mark, g.p)
    g.p.x += 12
    run(g, 239)
    assert.deepEqual(g.ai.marked, mark)
    assert.deepEqual(g.enemy, enemy)
    g.p.x = mark.x + delta
    run(g, 1)
    const hp = delta > 9 ? 100 : 88
    assert.equal(g.hp, hp)
    assert.equal(g.ai.marked, null)
    resolveAttack(g, 1)
    run(g, 1)
    assert.equal(g.hp, hp)
    assert.equal(g.processed.length, 1)
    assert.equal(g.bus.waves, 0)
    assert.ok(g.deck.every((p) => p.kind === 'core' || p.hp === 60))
  }
  const g = start('echo', 'leg')
  run(g, 120)
  run(g, 240, 'KeyW')
  assert.equal(g.ai.success, 1)
})
test('종지기 유지 구간 앞부분의 선회도 실패, 5m 장막과 기준점 갱신', () => {
  const g = start('bell')
  run(g, 324)
  run(g, 8, 'KeyD')
  run(g, 28, 'Space')
  assert.equal(g.hp, 88)
  assert.equal(g.ai.fail, 1)
  const anchor = { ...g.ai.veil },
    hp = g.armor
  run(g, 181, 'KeyD')
  assert.equal(g.armor, hp)
  assert.deepEqual(g.ai.veil, anchor)
  g.p.x += 4.99
  releaseVeil(g)
  assert.ok(g.ai.veil)
  g.p.x = anchor.x + 5
  releaseVeil(g)
  assert.equal(g.ai.veil, null)
  run(g, 239)
  assert.deepEqual(g.ai.veil, g.p)
  assert.notDeepEqual(g.ai.veil, anchor)
  assert.equal(g.ai.success, 1)
  assert.ok(g.armor < hp)
  assert.equal(g.bus.waves, 0)
})
test('종지기 8륜 최고 속도 제동과 80m 경계', () => {
  const g = start('bell', 'wheel')
  g.speed = 16
  g.p.z += 10
  run(g, 120, 'KeyW')
  assert.equal(g.ai.phase, 'warn')
  assert.equal(g.actual.toFixed(1), '16.0')
  run(g, 240, 'Space')
  assert.equal(g.ai.success, 1)
  for (const gap of [80, 80.01]) {
    const b = start('bell')
    run(b, 359)
    b.p = { x: b.enemy.x, z: b.enemy.z + gap }
    run(b, 1)
    assert.equal(b.ai.miss, Number(gap > 80))
  }
})
test('30/60/120fps 및 긴 프레임에서 정지 유지 구간 보존', () => {
  for (const fps of [10, 30, 60, 120]) {
    const g = start('bell')
    const step = fixedClock(() =>
      run(g, 1, g.time >= 5.4 && g.time < 5.58 ? 'KeyD' : 'Space'),
    )
    for (let i = 0; i < 6 * fps; i++) step.advance(1 / fps)
    assert.deepEqual([g.hp, g.ai.fail, g.processed.length], [88, 1, 1])
  }
})
test('판정 직전 정지, 격파 취소와 동시 패배 우선', () => {
  for (const n of [358, 359]) {
    const g = start('echo')
    run(g, n)
    action(g, 'Escape')
    const paused = structuredClone(g)
    run(g, 180)
    assert.deepEqual(g, paused)
    action(g, 'Escape')
    g.armor = 5
    g.hp = 12
    g.shots = [{ ...g.enemy }]
    run(g, 1)
    assert.equal(g.mode, n === 358 ? 'won' : 'lost')
    assert.equal(g.armor, 0)
    assert.equal(g.ai.marked, null)
    assert.equal(g.ai.phase, 'dead')
    const result = structuredClone(g)
    run(g, 300)
    assert.deepEqual(g, result)
  }
})
test('세 적 모두 장애물 너머 정지한 표적에 재접근', () => {
  for (const id of ['saw', 'echo', 'bell']) {
    const g = start(id)
    manage(g, 'switch', 'base-turret')
    g.p = { x: 240, z: 210 }
    for (let i = 0; i < 7200 && distance(g.p, g.enemy) > 80; i++) {
      const prev = { ...g.enemy }
      if (advanceEnemy(g, C.step)) recover(g)
      assert.ok(distance(prev, g.enemy) < 0.17)
    }
    assert.ok(distance(g.p, g.enemy) <= 80, id)
  }
})
