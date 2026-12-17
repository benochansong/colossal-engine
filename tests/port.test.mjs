import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fresh } from '../src/state.ts'
import { action, tick } from '../src/mission.ts'
import { C, kinds, wrecks } from '../src/config.ts'
import { enter, estimate, retryPort } from '../src/expedition.ts'
import { bridge, paths, lift, portHit } from '../src/port.ts'
import { drive, height } from '../src/motion.ts'
import { mount } from '../src/garage.ts'
import {
  install,
  askRecycle,
  recycle,
  slot,
  returning,
} from '../src/inventory.ts'
import { combat, release, safeSide } from '../src/combat.ts'
const key = (g, k) => action(g, 'Key' + k)
function salt(extra = false) {
  const g = {
    ...fresh(),
    mode: 'drive',
    side: 1,
    hp: 52,
    salvaged: true,
    scrap: 10,
    engaged: true,
    armor: 0,
    enemy: { x: 30, z: 220 },
  }
  key(g, 'E')
  if (extra) {
    g.p = { x: -26, z: wrecks[0].z }
    key(g, 'E')
    key(g, 'I')
    install(g, g.cargo.items[1].id)
    key(g, 'I')
  }
  g.p = { ...C.tower }
  tick(g, new Set(), C.step)
  assert.equal(g.mode, 'won')
  return g
}
function start(extra = false) {
  const g = salt(extra)
  assert.ok(enter(g, '결산'))
  return g
}
function arena() {
  const g = start()
  Object.assign(g.port, { route: 'canal', merged: true, closed: true })
  g.p = { x: 0, z: -240 }
  tick(g, new Set(), C.step)
  assert.equal(g.ai.phase, 'warn')
  return g
}
function loot(g) {
  g.armor = 0
  g.ai.phase = 'dead'
  g.p = { x: g.enemy.x, z: -270 }
  key(g, 'E')
  key(g, 'E')
  assert.equal(g.cargo.items.length, 2)
  assert.equal(slot(g).kind, 'boost')
  assert.ok(returning(g))
}
test('진입 검증, 준비 실패 복구와 입구 보급 1회, 수리와 원정 재시도', () => {
  for (const p of [
    { mode: 'lost' },
    { practice: true },
    { training: true },
    { cargo: fresh().cargo },
  ]) {
    assert.ok(!enter({ ...salt(), ...p }, ''))
  }
  const g = salt(true)
  g.deck[0].hp = 15
  g.bus.settings.off.push(g.deck[0].id)
  const before = structuredClone(g)
  assert.throws(() =>
    enter(g, '', () => {
      throw Error('prep')
    }),
  )
  assert.deepEqual(g, before)
  assert.ok(enter(g, '합계'))
  assert.ok(!enter(g, ''))
  assert.equal(g.hp, 52)
  assert.equal(slot(g).kind, 'damper')
  const checkpoint = structuredClone(g)
  key(g, 'I')
  const id = slot(g).id
  install(g, id, true)
  askRecycle(g, id)
  assert.ok(recycle(g, id))
  key(g, 'I')
  key(g, 'R')
  assert.equal(g.scrap, 30)
  g.bus.settings.off.length = 0
  g.deck[0].hp = 0
  g.mode = 'lost'
  assert.ok(retryPort(g))
  assert.deepEqual(g, checkpoint)
})
test('두 보급함, 재도전, 후진, 정차 시간과 진입 차단', () => {
  const g = start()
  for (const r of ['canal', 'bridge']) {
    const low = r === 'canal'
    assert.deepEqual([g.scrap, g.circuits, g.port.route], [25, 0, ''])
    g.p = low ? { x: 40, z: 100 } : bridge(0)
    g.yaw = low ? 0 : -Math.PI / 2
    const run = (k, n) => {
      for (let i = 0; i < n; i++) tick(g, new Set([k]), C.step)
    }
    run('KeyW', 60)
    run('KeyS', 120)
    run('Space', 100)
    assert.equal(g.port.route, r)
    assert.ok(g.port.elapsed > 4)
    key(g, 'I')
    const t = g.time
    run('KeyW', 60)
    assert.equal(g.time, t)
    key(g, 'I')
    run('KeyW', 300)
    assert.ok(g.port.closed)
    const p = paths[r]
    g.p = { x: p.x + (low ? -20 : 20), z: p.z }
    key(g, 'E')
    key(g, 'E')
    assert.deepEqual([g.scrap, g.circuits], low ? [30, 1] : [45, 0])
    assert.ok(portHit(g, paths[low ? 'bridge' : 'canal']))
    g.mode = 'lost'
    retryPort(g)
  }
})
test('예상 주행 시간, 실제 침수 전후진, 반복 장착, 상한과 수동 정비', () => {
  for (const [i, k] of kinds.entries()) {
    const g = arena()
    loot(g)
    key(g, 'I')
    install(g, slot(g).id, true)
    mount(g, k)
    for (const [r, t] of [
      ['bridge', [42, 33.75, 45.395][i]],
      ['canal', [23.385, 20.625, 24.706][i]],
    ])
      assert.ok(Math.abs(estimate(g, r) - t) < 0.01)
    const id = g.cargo.items[1].id
    for (const equipped of [false, true, false, true]) {
      if (equipped || slot(g)) assert.ok(install(g, id, !equipped))
      key(g, 'I')
      for (const reverse of [true, false]) {
        g.p = { x: 0, z: reverse ? -380 : -350 }
        mount(g, k)
        g.speed = reverse ? -10 : 20
        for (let j = 0; j < 100; j++)
          drive(g, new Set([reverse ? 'KeyS' : 'KeyW']), C.step)
        const v = equipped ? [10, 12, 8][i] : [6.5, 6.4, 6.8][i]
        const target = reverse ? -v * [5 / 10, 6 / 16, 4 / 8][i] : v
        assert.ok(
          Math.abs(g.actual - target) < 0.01,
          k + ' ' + target + ' ' + g.actual,
        )
        g.repair = 1
        drive(g, new Set([reverse ? 'KeyS' : 'KeyW']), C.step)
        assert.ok(Math.abs(g.actual - target / 2) < 0.01)
        g.repair = 0
      }
      mount(g, k)
      key(g, 'I')
    }
  }
})
test('고정 예고, 9m 경계, 1회 판정, 일시정지, 격파 우선', () => {
  for (const x of [9, 9.01]) {
    const g = arena()
    g.p.x = 22
    g.yaw = Math.PI
    combat(g, 2)
    assert.equal(g.port.band, 0)
    action(g, 'Escape')
    const w = g.wave
    tick(g, new Set(), 10)
    assert.equal(g.wave, w)
    action(g, 'Escape')
    g.p.x = x
    combat(g, 4)
    release(g, 1)
    assert.equal(g.hp, x === 9 ? 40 : 52)
    assert.equal(g.port.evaded, x === 9 ? 0 : 1)
    assert.equal(
      g.deck.filter((p) => p.kind !== 'core' && p.hp === 50).length,
      x === 9 ? 1 : 0,
    )
    assert.equal(g.bus.waves, 0)
  }
  const g = arena()
  g.armor = 5
  g.wave = C.step
  g.shots = [{ ...g.enemy }]
  tick(g, new Set(), C.step)
  assert.deepEqual(
    [g.armor, g.hp, g.ai.phase, g.shots.length],
    [0, 52, 'dead', 0],
  )
  for (const side of [-1, 1]) {
    g.port.band = side * 71
    assert.equal(safeSide(g), -side)
  }
})
test('부력판 보관·장착 승리, 미소유 차단과 재도전 초기화', () => {
  for (const state of ['missing', 'hold', 'wear']) {
    const g = arena()
    loot(g)
    if (state === 'wear') {
      key(g, 'I')
      install(g, g.cargo.items[1].id)
      key(g, 'I')
    }
    if (state === 'missing') g.cargo.items.pop()
    g.p = { x: 0, z: lift.z + 25 }
    tick(g, new Set(), C.step)
    assert.equal(g.mode === 'won', state !== 'missing')
    if (g.mode === 'won') {
      assert.ok(retryPort(g))
      assert.deepEqual(g, startWithRun(g))
    }
  }
  function startWithRun(g) {
    const h = start()
    h.cargo = structuredClone(g.cargo)
    assert.equal(h.cargo.items.length, 1)
    assert.equal(slot(h).kind, 'boost')
    return h
  }
})

test('광장과 수중 접지 높이, 고속 수로 경계 접선 주행', () => {
  assert.equal(height(-71, -240, 'port'), 0)
  assert.equal(height(40, 10, 'port'), 0)
  assert.equal(height(bridge(180).x, 10, 'port'), 6)
  const g = start()
  mount(g, 'wheel')
  g.yaw = Math.PI / 4
  g.speed = 19
  Object.assign(g.port, { closed: true, route: 'canal' })
  g.p = { x: 50, z: 77 }
  for (let n = 0; n < 180; n++) {
    drive(g, new Set(['KeyW']), C.step)
    assert.ok(!portHit(g, g.p) && g.p.x <= 51)
  }
  assert.ok(g.p.z < 50)
})
